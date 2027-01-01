package com.wolf359.lcarsteam;

import org.json.JSONObject;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import okhttp3.OkHttpClient;
import okhttp3.Request;

/** Failover is negotiated by authenticated state reads. There is no retry loop
 * for writes, no mirrored commands, and no cloud proxy for arbitrary destinations. */
final class Routes implements AutoCloseable {
    interface Channel { byte[] perform(String raw, String call) throws Exception; }
    private final Channel direct, backup;
    private final Runnable disconnect;
    private final long boot=System.nanoTime();
    private final ExecutorService probe=Executors.newSingleThreadExecutor();
    private final AtomicBoolean checking=new AtomicBoolean();
    private final long directWait, probeDelay;
    private volatile long refreshed;
    private volatile String revision;
    private static final long FRESH=TimeUnit.SECONDS.toNanos(16);
    private volatile boolean cloud, probeReady, disallowed;
    private volatile long retryAt, generation;
    private static final String STATUS="{\"call\":\"state\"}";
    private static final byte[] DOWN=encoded("{\"ok\":false,\"error\":\"unreachable\"}");
    private static final byte[] UNKNOWN=encoded("{\"ok\":false,\"error\":\"unconfirmed\"}");
    private static final byte[] INVALID=encoded("{\"ok\":false,\"error\":\"invalid\"}");
    private static final byte[] POLICY=encoded("{\"ok\":false,\"error\":\"policy\"}");
    private static byte[] encoded(String text) { return text.getBytes(StandardCharsets.UTF_8); }

    Routes(Channel primary, Channel reserve, Runnable cleanup) {
        this(primary,reserve,cleanup,2400,20000);
    }
    Routes(Channel primary, Channel reserve, Runnable cleanup, long firstMillis,long pollMillis) {
        direct=primary; backup=reserve; disconnect=cleanup;
        directWait=firstMillis; probeDelay=TimeUnit.MILLISECONDS.toNanos(pollMillis);
    }
    static Routes open(JSONObject config,String label,Channel primary) throws Exception {
        String origin=config.getString("origin"), token=config.getString("relay");
        byte[] key=Base64.getDecoder().decode(config.getString("key"));
        if(!origin.matches("https://lcars-camera-[a-f0-9]{12}\\.[a-z0-9][a-z0-9-]{0,62}\\.workers\\.dev")
           ||!token.matches("[a-f0-9]{64}")||key.length!=32||!label.matches("[a-f0-9]{10}"))
            throw new IOException("scope");
        OkHttpClient http=new OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
                .retryOnConnectionFailure(false).connectTimeout(4,TimeUnit.SECONDS)
                .readTimeout(12,TimeUnit.SECONDS).writeTimeout(6,TimeUnit.SECONDS).build();
        Request url=new Request.Builder().url(origin+"/v1/team")
                .header("Authorization","Bearer "+token).build();
        TeamSocket state=new TeamSocket(http,url,key), frame=new TeamSocket(http,url,key),
                   change=new TeamSocket(http,url,key);
        return new Routes(primary,(raw,call)->{
            boolean photo=call.equals("frame")||call.equals("still");
            TeamSocket sock=photo?frame:call.equals("state")?state:change;
            JSONObject payload=new JSONObject(raw).put("station",label);
            return sock.transact(encoded(payload.toString()),call.equals("still")?31500:photo?14000:10400);
        },()->{ state.close(); frame.close(); change.close(); });
    }

    private static JSONObject json(byte[] raw) throws Exception {
        if (raw==null || raw.length>16384) throw new IOException();
        return new JSONObject(new String(raw,StandardCharsets.UTF_8));
    }
    private static byte[] invoke(Channel ch,String raw,String kind) {
        try { return ch.perform(raw,kind); }
        catch(Exception ignored) { return "send".equals(kind) ? UNKNOWN : DOWN; }
    }
    private static boolean valid(JSONObject reply) {
        return reply.optBoolean("ok") && reply.optInt("version")==1 && reply.optJSONObject("chamber")!=null &&
               reply.optString("revision").matches("[a-f0-9]{32}");
    }
    private static boolean denied(JSONObject reply) {
        return reply.optString("error").matches("auth|approval|policy|provision|abi");
    }
    private static boolean transport(JSONObject reply) {
        return reply.optString("error").matches("unreachable|joining|peer|network|timeout");
    }
    private synchronized void revoke(long stamp) {
        if (stamp!=generation) return;
        disallowed=true; cloud=false; probeReady=false; revision=null;
        disconnect.run();
    }
    // At most one native read may be in flight. A slow dial cannot block
    // fallback for its full TCP timeout. Late replies can only request a new
    // read; they never overwrite newer state or dispatch an action.
    private byte[] primary(long stamp, boolean background) {
        if (background && System.nanoTime()<retryAt || !checking.compareAndSet(false,true)) return DOWN;
        if (background) retryAt=System.nanoTime()+probeDelay;
        CompletableFuture<byte[]> result=new CompletableFuture<>();
        probe.execute(()->{
            byte[] reply=DOWN;
            try {
                if (stamp!=generation) return;
                reply=invoke(direct,STATUS,"state");
                JSONObject v=json(reply);
                if (denied(v)) revoke(stamp);
                else if(valid(v) && (background || result.isCancelled()) && stamp==generation) probeReady=true;
            } catch(Exception ignored) { reply=INVALID; }
            finally { checking.set(false); result.complete(reply); }
        });
        if(background) return DOWN;
        try { return result.get(directWait,TimeUnit.MILLISECONDS); }
        catch (Exception e) { result.cancel(false); return DOWN; }
    }
    private synchronized byte[] mark(JSONObject v,boolean viaRelay,long stamp) throws Exception {
        if (generation!=stamp) return DOWN;
        if (viaRelay && disallowed) return POLICY;
        if (valid(v)) {
            if (viaRelay && !cloud) retryAt=System.nanoTime()+probeDelay;
            if (!viaRelay) disallowed=false;
            cloud=viaRelay;
            v.put("via",viaRelay?"relay":"tailscale");
            refreshed=System.nanoTime();
            revision=v.getString("revision");
        } else revision=null;
        return encoded(v.toString());
    }
    private byte[] state(long stamp) throws Exception {
        if (cloud && !probeReady && !disallowed) {
            primary(stamp,true);
            JSONObject v=json(invoke(backup,STATUS,"state"));
            if (!transport(v)) return mark(v,true,stamp);
            if (stamp!=generation || disallowed) return DOWN;
            return mark(json(primary(stamp,false)),false,stamp);
        }
        probeReady=false;
        JSONObject p=json(primary(stamp,false));
        if(!transport(p) || disallowed) return mark(p,false,stamp);
        if(stamp!=generation) return DOWN;
        if ("joining".equals(p.optString("error")) && System.nanoTime()-boot<TimeUnit.SECONDS.toNanos(2))
            return encoded(p.toString());
        return mark(json(invoke(backup,STATUS,"state")),true,stamp);
    }
    byte[] request(String raw) {
        final long stamp=generation;
        try {
            if(raw==null||raw.length()>768) return INVALID;
            JSONObject message=json(encoded(raw));
            String kind=message.optString("call");
            if (kind.equals("state")) return state(stamp);
            if(!kind.matches("frame|still|prepare|send")) return INVALID;
            final boolean useRelay;
            synchronized(this) {
                if (disallowed || generation!=stamp) return POLICY;
                if (revision==null || System.nanoTime()-refreshed>=FRESH) return DOWN;
                if (kind.equals("prepare") || kind.equals("send")) {
                    if (!revision.equals(message.optString("revision")))
                        return encoded("{\"ok\":false,\"error\":\"stale\"}");
                    if (kind.equals("send")) revision=null;
                }
                useRelay=cloud;
            }
            return invoke(useRelay?backup:direct,raw,kind);
        } catch(Exception e) { return DOWN; }
    }
    @Override public synchronized void close() {
        generation++; probeReady=false; revision=null;
        disconnect.run();
    }
}
