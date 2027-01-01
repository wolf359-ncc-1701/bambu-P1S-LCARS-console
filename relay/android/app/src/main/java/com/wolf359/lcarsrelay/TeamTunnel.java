package com.wolf359.lcarsrelay;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import okhttp3.WebSocket;
import okio.ByteString;

/** An independent, bounded channel inside the existing outbound TLS connection.
 * It cannot open a loopback socket or select the owner's control protocol. */
final class TeamTunnel implements AutoCloseable {
    static final String CAPABILITY = "X-LCARS-Team";
    static final String VERSION = "gate-v1";
    static final int HELLO = 17, DATA = 18, CANCEL = 19;
    private static final int HEADER = 17, LIMIT = 20;
    interface Responder {
        byte[] answer(byte[] question, byte[] sealed, long startNanos) throws Exception;
    }
    private static final class Session {
        final byte[] question = ChamberWire.random(16);
        final long start = System.nanoTime();
        boolean consumed;
        ScheduledFuture<?> expiry;
    }
    private final Responder gate;
    private final ThreadPoolExecutor pool = new ThreadPoolExecutor(4,4,12,TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(LIMIT));
    private final ScheduledThreadPoolExecutor timer = new ScheduledThreadPoolExecutor(1);
    private final Map<ByteString,Session> live = new HashMap<>();
    private boolean closed, enabled;

    TeamTunnel(Responder target) {
        gate = target;
        timer.setRemoveOnCancelPolicy(true);
        pool.allowCoreThreadTimeOut(true);
    }
    synchronized void negotiate(String capability) { enabled = VERSION.equals(capability); }
    private static boolean send(WebSocket socket, int command, ByteString id, byte[] data) {
        if (socket.queueSize() > 4*1024*1024 || data.length > ChamberWire.RESPONSE_MAX) return false;
        byte[] bytes = new byte[HEADER+data.length];
        bytes[0] = (byte)command;
        System.arraycopy(id.toByteArray(),0,bytes,1,16);
        System.arraycopy(data,0,bytes,HEADER,data.length);
        return socket.send(ByteString.of(bytes));
    }
    private synchronized void finish(WebSocket socket, ByteString id, Session s, byte[] data) {
        if (live.get(id) != s) return;
        live.remove(id);
        s.expiry.cancel(false);
        if (data == null || !send(socket,DATA,id,data)) send(socket,CANCEL,id,new byte[0]);
    }
    private synchronized boolean current(ByteString id, Session s) { return live.get(id) == s && !closed; }
    synchronized boolean handle(WebSocket socket, ByteString message) {
        if (message.size()==0) return false;
        int code = message.getByte(0) & 255;
        if (code != HELLO && code != DATA && code != CANCEL) return false;
        if (!enabled || closed || message.size()<HEADER) return true;
        ByteString id = message.substring(1,HEADER);
        Session s = live.get(id);
        if (code == HELLO) {
            if (s != null || message.size() != HEADER) return true;
            if (live.size()>=LIMIT) { send(socket,CANCEL,id,new byte[0]); return true; }
            Session start = new Session();
            live.put(id,start);
            start.expiry = timer.schedule(() -> finish(socket,id,start,null),14,TimeUnit.SECONDS);
            if (!send(socket,HELLO,id,start.question)) finish(socket,id,start,null);
            return true;
        }
        if (s == null) return true;
        if (code == CANCEL && message.size() == HEADER) {
            live.remove(id);
            s.expiry.cancel(false);
            return true;
        }
        if (code != DATA || s.consumed) return true;
        if (message.size()<HEADER+28 || message.size()>HEADER+1024 ||
                System.nanoTime()-s.start > TimeUnit.SECONDS.toNanos(5)) {
            finish(socket,id,s,null);
            return true;
        }
        s.consumed=true;
        try {
            pool.execute(() -> {
                byte[] result=null;
                try {
                    if (current(id,s)) result=gate.answer(s.question,message.substring(HEADER).toByteArray(),s.start);
                } catch (Exception ignored) { /* No request material in errors. */ }
                finally { finish(socket,id,s,result); }
            });
        } catch (java.util.concurrent.RejectedExecutionException busy) { finish(socket,id,s,null); }
        return true;
    }
    @Override public synchronized void close() {
        closed=true;
        live.clear();
        timer.shutdownNow();
        pool.shutdownNow();
    }
}
