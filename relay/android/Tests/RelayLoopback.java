package com.wolf359.lcarsrelay;

import java.awt.image.BufferedImage;
import java.io.*;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.*;
import java.nio.file.*;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.util.*;
import java.util.concurrent.*;
import javax.imageio.ImageIO;
import javax.net.ssl.*;
import okhttp3.*;
import okio.ByteString;

// Runs only on a development JVM. Both endpoints are on 127.0.0.1 with a test-only trust store.
public final class RelayLoopback {
    static OkHttpClient client;
    static String root;
    static String upload=System.getenv("FIXTURE_UPLOAD"), view=System.getenv("FIXTURE_VIEW");
    static Response get(String path,String role,String last) throws Exception {
        Request.Builder r=new Request.Builder().url(root+path);
        if(role!=null)r.header("Authorization","Bearer "+role);
        if(last!=null)r.header("X-Last-Frame",last);
        return client.newCall(r.build()).execute();
    }
    static void check(boolean flag,String why) {
        if(!flag)throw new AssertionError(why);
    }
    static ByteString control(int code,int id,int size) {
        byte[] data=new byte[17+size];
        data[0]=(byte)code;
        Arrays.fill(data,1,17,(byte)id);
        return ByteString.of(data);
    }
    static void chamber() throws Exception {
        try(ServerSocket g7=new ServerSocket(8891,4,java.net.InetAddress.getByName("127.0.0.1"))) {
            g7.setSoTimeout(4000);
            for(int id=1;id<=3;id++){
                BlockingQueue<ByteString> messages=new LinkedBlockingQueue<>();
                CompletableFuture<Integer> ended=new CompletableFuture<>();
                Request request=new Request.Builder().url(root+"control").header("Authorization","Bearer "+view).build();
                WebSocket viewer=client.newWebSocket(request,new WebSocketListener(){
                    @Override public void onMessage(WebSocket s,ByteString bytes){messages.add(bytes);}
                    @Override public void onClosing(WebSocket s,int code,String reason){
                        s.close(1000,null);
                        ended.complete(code);
                    }
                    @Override public void onFailure(WebSocket s,Throwable t,Response r){ended.completeExceptionally(t);}
                });
                try {
                    check(viewer.send(control(1,id,0)),"control begin");
                    try(Socket peer=g7.accept()){
                        peer.setSoTimeout(4000);
                        DataOutputStream out=new DataOutputStream(peer.getOutputStream());
                        out.write(new byte[16]);
                        check(control(1,id,16).equals(messages.poll(4,TimeUnit.SECONDS)),"missing challenge");
                        if(id==1) {
                            // A negotiated cancel must beat the three-second fallback.
                            peer.setSoTimeout(2000);
                            viewer.close(1001,"interrupted");
                            check(peer.getInputStream().read()==-1,"cancel not relayed");
                            continue;
                        }
                        check(viewer.send(control(2,id,28)),"sealed request");
                        DataInputStream in=new DataInputStream(peer.getInputStream());
                        check(in.readInt()==28,"wrong request size");
                        in.readFully(new byte[28]);
                        if(id==2) {
                            peer.shutdownOutput();
                            check(ended.get(3,TimeUnit.SECONDS)==1011,"failure not isolated");
                        } else {
                            out.writeInt(64);
                            out.write(new byte[64]);
                            check(control(2,id,64).equals(messages.poll(4,TimeUnit.SECONDS)),"sync after failure");
                            check(ended.get(3,TimeUnit.SECONDS)==1000,"completion");
                        }
                    }
                } finally { viewer.close(1000,null); }
            }
        }
    }
    public static void main(String[] args) throws Exception {
        root="https://127.0.0.1:"+Integer.parseInt(args[0])+"/v1/";
        KeyStore store=KeyStore.getInstance(KeyStore.getDefaultType());
        store.load(null,null);
        try(InputStream cert=Files.newInputStream(Path.of(args[1]))) {
            store.setCertificateEntry("test",CertificateFactory.getInstance("X.509").generateCertificate(cert));
        }
        TrustManagerFactory tmf=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        tmf.init(store);
        SSLContext ctx=SSLContext.getInstance("TLS");
        ctx.init(null,tmf.getTrustManagers(),null);
        client=new OkHttpClient.Builder().sslSocketFactory(ctx.getSocketFactory(),
            (X509TrustManager)tmf.getTrustManagers()[0]).followRedirects(false).followSslRedirects(false)
            .connectTimeout(4,TimeUnit.SECONDS).readTimeout(5,TimeUnit.SECONDS).proxy(java.net.Proxy.NO_PROXY).build();
        ControlLink link=new ControlLink();
        try {
            try(Response r=get("status",null,null)){check(r.code()==401,"unauthorized access "+r.code());}
            try(Response r=get("status",upload,null)){check(r.code()==401,"wrong role");}
            try(Response r=get("frame.jpg",view,null)){check(r.code()==503,"should be offline");}
            ByteArrayOutputStream jpg=new ByteArrayOutputStream();
            ImageIO.write(new BufferedImage(317,149,BufferedImage.TYPE_INT_RGB),"jpg",jpg);
            byte[] image=jpg.toByteArray();
            ByteBuffer framed=ByteBuffer.allocate(16+image.length).order(ByteOrder.LITTLE_ENDIAN);
            framed.putInt(image.length).position(16);
            framed.put(image);
            byte[] frame=Camera.read(new DataInputStream(new ByteArrayInputStream(framed.array())));
            Request request=new Request.Builder().url(root+"publish").header("Authorization","Bearer "+upload)
                .header(ControlLink.CAPABILITY,ControlLink.CANCEL).build();
            CompletableFuture<Boolean> online=new CompletableFuture<>(), sent=new CompletableFuture<>();
            WebSocket socket=client.newWebSocket(request,new WebSocketListener(){
                @Override public void onOpen(WebSocket s,Response r) {
                    String accepted=r.header(ControlLink.CAPABILITY);
                    link.negotiate(accepted);
                    online.complete(ControlLink.CANCEL.equals(accepted));
                }
                @Override public void onMessage(WebSocket s,ByteString bytes) { link.handle(s,bytes); }
                @Override public void onMessage(WebSocket s,String text) {
                    if("watch".equals(text))sent.complete(s.send(ByteString.of(frame)));
                }
                @Override public void onFailure(WebSocket s,Throwable t,Response r){
                    online.completeExceptionally(t);sent.completeExceptionally(t);
                }
            });
            check(online.get(6,TimeUnit.SECONDS),"WSS not open");
            try(Response r=get("status",view,null)) {check(r.body().string().contains("\"publisher\":true"),"not online");}
            chamber();
            check(!sent.isDone(),"status or control woke up camera");
            try(Response r=get("frame.jpg",view,null)) {check(r.code()==204,"first request must activate publisher");}
            check(sent.get(6,TimeUnit.SECONDS),"delivery failed");
            String id=null;
            for(int i=0;i<20;i++){
                try(Response r=get("frame.jpg",view,null)) {
                    if(r.code()==200) {
                        check("image/jpeg".equals(r.header("Content-Type")),"not JPEG");
                        id=UUID.fromString(r.header("X-Frame-Id")).toString();
                        check(Integer.parseInt(r.header("X-Frame-Age"))<=5000,"stale");
                        check(Arrays.equals(image,r.body().bytes()),"modified frame");
                        break;
                    }
                }
                Thread.sleep(100);
            }
            check(id!=null,"no frame");
            try(Response r=get("frame.jpg",view,id)){check(r.code()==204,"duplicate frame");}
            socket.close(1000,"done");
            System.out.println("PASS JVM OkHttp TLS + WSS, private roles, interrupted and failed chamber recovery, camera demand, real JPEG response, deduplication");
        } finally {
            link.close();
            client.dispatcher().cancelAll();
            client.connectionPool().evictAll();
            client.dispatcher().executorService().shutdownNow();
        }
    }
}
