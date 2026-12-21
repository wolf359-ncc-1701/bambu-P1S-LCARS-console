package com.wolf359.lcarsrelay;

import java.awt.image.BufferedImage;
import java.io.*;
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
            Request request=new Request.Builder().url(root+"publish").header("Authorization","Bearer "+upload).build();
            CompletableFuture<Boolean> online=new CompletableFuture<>(), sent=new CompletableFuture<>();
            WebSocket socket=client.newWebSocket(request,new WebSocketListener(){
                @Override public void onOpen(WebSocket s,Response r) { online.complete(true); }
                @Override public void onMessage(WebSocket s,String text) {
                    if("watch".equals(text))sent.complete(s.send(ByteString.of(frame)));
                }
                @Override public void onFailure(WebSocket s,Throwable t,Response r){
                    online.completeExceptionally(t);sent.completeExceptionally(t);
                }
            });
            check(online.get(6,TimeUnit.SECONDS),"WSS not open");
            try(Response r=get("status",view,null)) {check(r.body().string().contains("\"publisher\":true"),"not online");}
            check(!sent.isDone(),"status woke up camera");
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
            System.out.println("PASS JVM OkHttp TLS + WSS, private roles, camera demand, real JPEG response, deduplication");
        } finally {
            client.dispatcher().cancelAll();
            client.connectionPool().evictAll();
            client.dispatcher().executorService().shutdownNow();
        }
    }
}
