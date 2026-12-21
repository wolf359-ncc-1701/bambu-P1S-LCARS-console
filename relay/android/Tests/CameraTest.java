package com.wolf359.lcarsrelay;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.*;
import java.security.cert.*;
import java.util.Arrays;
import java.util.List;

// Host JVM test. Never opens a printer connection. Supply a disposable public X.509 test certificate.
public final class CameraTest {
    private static final String ROOT = "https://demo.operator.workers.dev";
    private static final String KEY = "b".repeat(64);
    private static final byte[] JPEG = {(byte)255,(byte)216,1,2,3,(byte)255,(byte)217};

    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    @FunctionalInterface interface Action { void run() throws Exception; }
    private static void rejects(Class<? extends Exception> kind, Action f) throws Exception {
        try { f.run(); throw new AssertionError("expected " + kind.getName()); }
        catch(Exception e) { if (!kind.isInstance(e)) throw e; }
    }
    private static byte[] message(int size,byte[] data) {
        ByteBuffer b = ByteBuffer.allocate(16+data.length).order(ByteOrder.LITTLE_ENDIAN);
        b.putInt(size);
        b.position(16);
        b.put(data);
        return b.array();
    }
    private static DataInputStream fragments(byte[] bytes) {
        return new DataInputStream(new ByteArrayInputStream(bytes) {
            @Override public synchronized int read(byte[] b,int off,int len) {
                return super.read(b,off,Math.min(2,len));
            }
        });
    }
    public static void main(String[] args) throws Exception {
        for (String ip : List.of("10.0.0.42","172.16.0.1","172.31.254.4","192.168.11.2"))
            check(Camera.valid(ip,"1234Abcd",ROOT,KEY));
        for (String ip : List.of("127.0.0.1","169.254.1.2","172.32.0.1","8.8.8.8","localhost",
                "010.0.0.1","192.168.1.256","10.1.2.3:6000","::1","192.168.0.7/path","192.168..1"))
            check(!Camera.local(ip));
        for (String url : List.of("http://operator.test",ROOT+"/",ROOT+"?token=a",ROOT+":8888",
                "https://user@host.test","https://127.0.0.1","https://localhost"))
            check(!Camera.valid("10.0.0.1","1234Abcd",url,KEY));
        check(!Camera.valid("10.0.0.1","1234Abcd",ROOT,KEY+"c"));
        rejects(IllegalArgumentException.class,()->Camera.auth("1234"));
        byte[] auth=Camera.auth("1234Abcd");
        byte[] expected = new byte[80];
        expected[0]=0x40;
        expected[5]=0x30;
        for(int i=0;i<4;i++) expected[16+i]=(byte)"bblp".charAt(i);
        for(int i=0;i<8;i++) expected[48+i]=(byte)"1234Abcd".charAt(i);
        check(Arrays.equals(auth,expected));

        ByteArrayOutputStream multiple=new ByteArrayOutputStream();
        for(int pad : List.of(2,3,0,16)) multiple.write(message(JPEG.length+pad,Arrays.copyOf(JPEG,JPEG.length+pad)));
        DataInputStream input=fragments(multiple.toByteArray());
        for(int i=0;i<4;i++) check(Arrays.equals(Camera.read(input),JPEG));
        rejects(EOFException.class,()->Camera.read(input));
        for(int n : List.of(-1,0,4,Camera.MAX+1,Integer.MAX_VALUE))
            rejects(IOException.class,()->Camera.read(fragments(message(n,JPEG))));
        rejects(EOFException.class,()->Camera.read(fragments(message(9000,JPEG))));
        for(int pos : List.of(0,1,JPEG.length-1)) {
            byte[] bad=JPEG.clone();bad[pos]=0;
            rejects(IOException.class,()->Camera.read(fragments(message(bad.length,bad))));
        }
        try(InputStream in=Files.newInputStream(Path.of(args[0]))) {
            X509Certificate cert=(X509Certificate)CertificateFactory.getInstance("X.509").generateCertificate(in);
            X509Certificate[] chain={cert};
            Camera.Pinned probe=new Camera.Pinned("");
            rejects(CertificateException.class,()->probe.checkServerTrusted(chain,"RSA"));
            check(probe.observed.matches("[0-9A-F]{64}"));
            Camera.Pinned exact=new Camera.Pinned(probe.observed);
            exact.checkServerTrusted(chain,"RSA");
            rejects(CertificateException.class,()->exact.checkServerTrusted(new X509Certificate[0],"RSA"));
            rejects(CertificateException.class,()->exact.checkClientTrusted(chain,"RSA"));
            rejects(CertificateException.class,()->new Camera.Pinned("00".repeat(32)).checkServerTrusted(chain,"RSA"));
        }
        System.out.println("PASS private IPv4, HTTPS origin, role key, auth layout, fragmented frames, JPEG, bounds, certificate probe and pin");
    }
}
