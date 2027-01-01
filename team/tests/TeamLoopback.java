package com.wolf359.lcarsteam;

import com.wolf359.lcarsrelay.PublisherFixture;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.security.cert.CertificateFactory;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import javax.net.ssl.*;
import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import okhttp3.*;
import org.json.JSONObject;
import static com.wolf359.lcarsteam.RoutesTest.*;

/** Run via relay/worker/loopback.mjs with the final argument "team". */
public final class TeamLoopback {
    static OkHttpClient http;
    static String root;
    static Request endpoint(String role) {
        return new Request.Builder().url(root+"team")
            .header("Authorization","Bearer "+System.getenv(role)).build();
    }
    static void run(String[] args) throws Exception {
        root="https://127.0.0.1:"+Integer.parseInt(args[0])+"/v1/";
        KeyStore store=KeyStore.getInstance(KeyStore.getDefaultType());
        store.load(null,null);
        try(InputStream cert=Files.newInputStream(Path.of(args[1]))) {
            store.setCertificateEntry("fixture",CertificateFactory.getInstance("X.509").generateCertificate(cert));
        }
        TrustManagerFactory tmf=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        tmf.init(store);
        SSLContext ctx=SSLContext.getInstance("TLS");
        ctx.init(null,tmf.getTrustManagers(),null);
        http=new OkHttpClient.Builder().sslSocketFactory(ctx.getSocketFactory(),(X509TrustManager)tmf.getTrustManagers()[0])
            .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
            .connectTimeout(4,TimeUnit.SECONDS).readTimeout(6,TimeUnit.SECONDS).proxy(java.net.Proxy.NO_PROXY).build();
        byte[] key=ChamberWire.random(32);
        ByteArrayOutputStream blob=new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(384,216,BufferedImage.TYPE_INT_RGB),"jpeg",blob);
        byte[] jpeg=blob.toByteArray();
        Request address=endpoint("FIXTURE_TEAM");
        AtomicInteger writes=new AtomicInteger();
        try (PublisherFixture host=new PublisherFixture(http,root,key,req->{
            JSONObject q=new JSONObject(new String(req,StandardCharsets.UTF_8));
            require(q.getString("station").matches("[a-f0-9]{10}"),"bad station");
            return switch(q.getString("call")){
                case "frame","still" -> jpeg;
                case "state" -> UP;
                case "prepare" -> bytes("{\"ok\":true,\"confirm\":\"sample\"}");
                case "send" -> {writes.incrementAndGet();yield OK;}
                default -> throw new IllegalArgumentException();
            };
        }); TeamSocket state=new TeamSocket(http,address,key);
            TeamSocket images=new TeamSocket(http,address,key);
            TeamSocket edit=new TeamSocket(http,address,key)) {
            for(String role:List.of("FIXTURE_VIEW","FIXTURE_UPLOAD","FIXTURE_TEAM")){
                try (TeamSocket wrong=new TeamSocket(http,endpoint(role),ChamberWire.random(32))) {
                    try { wrong.transact(bytes(STATE),4000);throw new AssertionError("wrong identity");}
                    catch(Exception rejected){require(host.dispatched.get()==0,"unexpected dispatch");}
                }
            }
            Channel direct=new Channel();
            direct.state=fail("unreachable");
            Routes routes=new Routes(direct,(raw,kind)->{
                TeamSocket link=kind.equals("state")?state:kind.equals("frame")||kind.equals("still")?images:edit;
                String q=new JSONObject(raw).put("station","0ab1cd2370").toString();
                return link.transact(bytes(q),5500);
            },()->{state.close();images.close();edit.close();},1200,500);
            via(routes,"relay"); via(routes,"relay");
            require(Arrays.equals(jpeg,routes.request("{\"call\":\"frame\"}")),"preview");
            require(Arrays.equals(jpeg,routes.request("{\"call\":\"still\"}")),"still");
            require("sample".equals(reply(routes,PREPARE).getString("confirm")),"prepare");
            require(reply(routes,WRITE).getBoolean("ok")&&writes.get()==1,"send");
            require(!reply(routes,WRITE).getBoolean("ok")&&writes.get()==1,"not repeated");
            via(routes,"relay");
            require(host.dispatched.get()==7,"seven separate requests");
            int count=12;
            List<CompletableFuture<Void>> users=new ArrayList<>();
            for(int i=0;i<count;i++) {
                final String tag=String.format("%010x",i+1);
                users.add(CompletableFuture.runAsync(()->{
                    try(TeamSocket user=new TeamSocket(http,address,key)) {
                        String req=new JSONObject(STATE).put("station",tag).toString();
                        for(int j=0;j<3;j++)require(Arrays.equals(UP,user.transact(bytes(req),6000)),"multi station");
                    } catch(Exception e){throw new CompletionException(e);}
                }));
            }
            CompletableFuture.allOf(users.toArray(CompletableFuture[]::new)).get(12,TimeUnit.SECONDS);
            require(host.dispatched.get()==7+3*count && writes.get()==1,"no cross delivery");
            routes.close();
            via(routes,"relay");
            direct.state=UP;
            Thread.sleep(550);via(routes,"relay");Thread.sleep(80);via(routes,"tailscale");
            require(direct.writes.get()==0 && writes.get()==1,"no duplicate write on return");
            routes.close();
            System.out.println("PASS local TLS, G7 TeamTunnel, real Worker, encrypted state and JPEG, role separation, 12 simulated stations, one synthetic write, return to Tailscale");
        } finally {
            http.dispatcher().cancelAll();
            http.connectionPool().evictAll();
            http.dispatcher().executorService().shutdownNow();
        }
    }
    public static void main(String[] args) {
        try {run(args);System.exit(0);} catch(Throwable t){t.printStackTrace();System.exit(1);}
    }
}
