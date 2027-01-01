package com.bambulab.p1screen;

import fi.iki.elonen.NanoHTTPD;
import java.io.*;
import java.net.InetAddress;
import java.lang.reflect.Proxy;
import java.security.KeyStore;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.*;

/*
 * Test-only scheduler gate. javac resolves the unqualified Thread in the source
 * under test to this subclass. The class under test still uses its own lambda,
 * TLS setup, reader, writer, onClose, onException and cleanup code unchanged.
 * Do not put this class in the application.
 */
final class Thread extends java.lang.Thread {
  static volatile Thread latest;
  static boolean defer;
  final CountDownLatch permit = new CountDownLatch(defer ? 1 : 0);
  volatile Throwable failure;
  Thread(Runnable task, String name) {
    super(task, name);
    if (!name.equals("tls-reader")) throw new AssertionError(name);
    setUncaughtExceptionHandler((t, err) -> failure=err);
    latest=this;
  }
  @Override public void run() {
    try {
      if (!permit.await(10, TimeUnit.SECONDS)) throw new AssertionError("reader gate");
    } catch (InterruptedException e) { throw new AssertionError(e); }
    super.run();
  }
}

public class BridgeReplay {
  static final byte[] MESSAGE={31,47,89,113};
  static final byte[] CLOSE={(byte)0x88,(byte)0x82,0,0,0,0,3,(byte)0xe8};
  static final byte[] DATA={(byte)0x82,(byte)0x84,0,0,0,0,31,47,89,113};
  enum Scenario { EARLY_CLOSE, EARLY_EOF, ROUND_TRIP }

  static void require(boolean ok, String why) {
    if (!ok) throw new AssertionError(why);
  }
  static SSLContext context() throws Exception {
    char[] pass=System.getenv("REPLAY_TEST_PASS").toCharArray();
    KeyStore store=KeyStore.getInstance("PKCS12");
    try (InputStream in=new FileInputStream("loopback.p12")) { store.load(in,pass); }
    KeyManagerFactory km=KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
    km.init(store,pass);
    SSLContext ctx=SSLContext.getInstance("TLSv1.2");
    ctx.init(km.getKeyManagers(),null,null);
    return ctx;
  }

  static void run(SSLServerSocket listener, Scenario scenario) throws Exception {
    Thread.latest=null;
    boolean normal=scenario==Scenario.ROUND_TRIP;
    Thread.defer=!normal;
    CountDownLatch echo=new CountDownLatch(1);
    FutureTask<Void> serve=new FutureTask<>(() -> {
      try (SSLSocket peer=(SSLSocket)listener.accept()) {
        peer.setSoTimeout(5000);
        peer.startHandshake();
        if(normal) {
          byte[] got=peer.getInputStream().readNBytes(MESSAGE.length);
          require(Arrays.equals(got,MESSAGE),"WS to TLS bytes");
          peer.getOutputStream().write(got);
          peer.getOutputStream().flush();
        }
        require(peer.getInputStream().read()==-1,"unexpected extra bytes");
      }
      return null;
    });
    java.lang.Thread server=new java.lang.Thread(serve,"test-only-loopback");
    server.setDaemon(true);
    server.start();

    // Run the actual NanoWSD frame parser and close path with in-memory client frames.
    InputStream request=normal
      ? new SequenceInputStream(new ByteArrayInputStream(DATA),new InputStream() {
          final InputStream ending=new ByteArrayInputStream(CLOSE);
          @Override public int read() throws IOException {
            try { require(echo.await(5,TimeUnit.SECONDS),"missing WS reply"); }
            catch (InterruptedException e) { throw new IOException(e); }
            return ending.read();
          }
        })
      : new ByteArrayInputStream(scenario==Scenario.EARLY_CLOSE ? CLOSE : new byte[0]);
    ByteArrayOutputStream reply=new ByteArrayOutputStream() {
      private void checkReply() {
        if(count<6 || buf[count-6]!=(byte)0x82 || buf[count-5]!=4) return;
        for(int i=0;i<4;i++) if(buf[count-4+i]!=MESSAGE[i])return;
        echo.countDown();
      }
      @Override public synchronized void write(int v) { super.write(v);checkReply(); }
      @Override public synchronized void write(byte[] b,int off,int len){super.write(b,off,len);checkReply();}
    };
    NanoHTTPD.IHTTPSession session=(NanoHTTPD.IHTTPSession)Proxy.newProxyInstance(
      BridgeReplay.class.getClassLoader(),new Class<?>[]{NanoHTTPD.IHTTPSession.class},(o,m,a) -> switch(m.getName()){
        case "getUri" -> "/tls";
        case "getInputStream" -> request;
        case "getParms" -> Map.of("url","tls://127.0.0.1:"+listener.getLocalPort());
        case "getHeaders" -> Map.of();
        case "getMethod" -> NanoHTTPD.Method.GET;
        default -> throw new AssertionError(m.getName());
      });
    WsTlsBridge bridge=new WsTlsBridge(session);
    Object response=bridge.getHandshakeResponse();
    var send=response.getClass().getDeclaredMethod("send",OutputStream.class);
    send.setAccessible(true);
    send.invoke(response,reply);
    Thread reader=Thread.latest;
    require(reader!=null,"TLS reader never started");
    var field=WsTlsBridge.class.getDeclaredField("tlsSocket");
    field.setAccessible(true);
    require(field.get(bridge)==null,"test must observe cleanup before releasing delayed reader");
    reader.permit.countDown();
    reader.join(5000);
    require(!reader.isAlive(),"stuck reader");
    serve.get(6,TimeUnit.SECONDS);
    if (normal) require(echo.getCount()==0,"missing TLS to WS bytes");
    if (reader.failure!=null) throw new AssertionError("uncaught reader exception", reader.failure);
  }

  public static void main(String[] args) throws Exception {
    int n=Integer.parseInt(args[0]);
    try (SSLServerSocket s=(SSLServerSocket)context().getServerSocketFactory()
        .createServerSocket(0,8,InetAddress.getByName("127.0.0.1"))) {
      s.setSoTimeout(6000);
      for (Scenario scenario: Scenario.values()) {
        for (int i=0;i<n;i++) run(s,scenario);
        System.out.printf(Locale.ROOT,"%s: %d/%d passed%n",scenario,n,n);
      }
    }
  }
}
