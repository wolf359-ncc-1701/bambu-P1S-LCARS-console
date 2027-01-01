package com.wolf359.lcarsteam;

import java.io.IOException;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import okhttp3.*;
import okio.ByteString;

/** A single bounded conversation with the G7 team gate. Each transaction has
 * its own request id, fresh G7 challenge and authenticated reply. */
final class TeamSocket implements AutoCloseable {
    private static final int HELLO=17, DATA=18, HEADER=17;
    private final OkHttpClient client;
    private final Request target;
    private final byte[] key;
    private volatile Connection holder;
    private final Object serial = new Object();

    TeamSocket(OkHttpClient http, Request url, byte[] secret) {
        client=http;
        target=url;
        key=secret.clone();
    }
    private static final class Connection extends WebSocketListener {
        final ArrayBlockingQueue<ByteString> messages=new ArrayBlockingQueue<>(3);
        final WebSocket socket;
        final long created=System.nanoTime();
        volatile long last=created;
        volatile boolean closed;
        Connection(OkHttpClient client, Request request) { socket=client.newWebSocket(request,this); }

        private void lost() {
            closed=true;
            messages.offer(ByteString.EMPTY);
        }
        @Override public void onFailure(WebSocket ws,Throwable t,Response r) { lost(); }
        @Override public void onClosing(WebSocket ws,int code,String reason) { lost(); ws.close(1000,null); }
        @Override public void onClosed(WebSocket ws,int code,String reason) { lost(); }
        @Override public void onMessage(WebSocket ws,String text) { lost(); ws.cancel(); }
        @Override public void onMessage(WebSocket ws,ByteString b) {
            if (b.size()<HEADER||b.size()>HEADER+ChamberWire.RESPONSE_MAX||!messages.offer(b)) {
                lost(); ws.cancel();
            }
        }
        boolean usable() {
            long now=System.nanoTime();
            return !closed && now-created<TimeUnit.SECONDS.toNanos(260) && now-last<TimeUnit.SECONDS.toNanos(32);
        }
        void send(int op,byte[] id,byte[] body) throws IOException {
            byte[] bytes=new byte[HEADER+body.length];
            bytes[0]=(byte)op;
            System.arraycopy(id,0,bytes,1,16);
            System.arraycopy(body,0,bytes,HEADER,body.length);
            if (closed||!socket.send(ByteString.of(bytes))) throw new IOException();
        }
        byte[] receive(int op,byte[] id,long deadline) throws Exception {
            long remaining=deadline-System.nanoTime();
            if (remaining<=0) throw new IOException();
            ByteString reply=messages.poll(remaining,TimeUnit.NANOSECONDS);
            if (reply==null||reply.size()<HEADER||reply.getByte(0)!=op||
                    !MessageDigest.isEqual(id,reply.substring(1,HEADER).toByteArray())) throw new IOException();
            return reply.substring(HEADER).toByteArray();
        }
        void stop() { lost(); socket.cancel(); }
    }
    private synchronized Connection acquire() {
        if (holder==null||!holder.usable()) {
            if (holder!=null) holder.stop();
            holder=new Connection(client,target);
        }
        return holder;
    }
    byte[] transact(byte[] raw, int timeoutMS) throws Exception {
        final long start=System.nanoTime();
        synchronized(serial) {
            if (raw.length<2||raw.length>768||System.nanoTime()-start>TimeUnit.MILLISECONDS.toNanos(500))
                throw new IOException();
            Connection link=acquire();
            try {
                byte[] id=ChamberWire.random(16);
                link.send(HELLO,id,new byte[0]);
                byte[] challenge=link.receive(HELLO,id,start+TimeUnit.MILLISECONDS.toNanos(4900));
                if (challenge.length!=16 || holder!=link) throw new IOException();
                byte[] sealed=ChamberWire.seal(key,challenge,raw,null);
                link.send(DATA,id,sealed);
                byte[] ans=link.receive(DATA,id,start+TimeUnit.MILLISECONDS.toNanos(timeoutMS));
                byte[] value=ChamberWire.open(key,challenge,ans,sealed);
                link.last=System.nanoTime();
                return value;
            } catch(Exception e) {
                link.stop();
                throw e;
            }
        }
    }
    @Override public synchronized void close() {
        Connection link=holder;
        holder=null;
        if(link!=null) link.stop();
    }
}
