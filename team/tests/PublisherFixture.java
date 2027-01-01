package com.wolf359.lcarsrelay;

import okhttp3.*;
import okio.ByteString;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;

/** Test-only G7 endpoint. Only accepts synthetic closures, never opens a printer socket. */
public final class PublisherFixture implements AutoCloseable {
    private final TeamTunnel tunnel;
    private final WebSocket publisher;
    public final AtomicInteger dispatched=new AtomicInteger();
    public PublisherFixture(OkHttpClient client,String root,byte[] key,Function<byte[],byte[]> reply) throws Exception {
        if(!root.startsWith("https://127.0.0.1:"))throw new IllegalArgumentException();
        tunnel=new TeamTunnel((challenge,sealed,issued)->{
            byte[] request=ChamberWire.open(key,challenge,sealed,null);
            dispatched.incrementAndGet();
            return ChamberWire.seal(key,challenge,reply.apply(request),sealed);
        });
        Request pub=new Request.Builder().url(root+"publish")
            .header("Authorization","Bearer "+System.getenv("FIXTURE_UPLOAD"))
            .header(TeamTunnel.CAPABILITY,TeamTunnel.VERSION).build();
        CompletableFuture<Boolean> active=new CompletableFuture<>();
        publisher=client.newWebSocket(pub,new WebSocketListener(){
            @Override public void onOpen(WebSocket s,Response r){
                String cap=r.header(TeamTunnel.CAPABILITY);
                tunnel.negotiate(cap);
                active.complete(TeamTunnel.VERSION.equals(cap));
            }
            @Override public void onMessage(WebSocket s,ByteString b) {tunnel.handle(s,b);}
            @Override public void onFailure(WebSocket s,Throwable e,Response r){active.completeExceptionally(e);}
        });
        if(!active.get(5,TimeUnit.SECONDS))throw new AssertionError("missing capability");
    }
    public void close() { publisher.cancel(); tunnel.close(); }
}
