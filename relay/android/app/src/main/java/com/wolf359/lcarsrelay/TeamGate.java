package com.wolf359.lcarsrelay;

import android.content.Context;
import android.os.SystemClock;
import android.util.AtomicFile;
import android.util.Base64;
import org.json.JSONObject;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.*;

/** Optional fixed-destination G7 companion. No wildcard listener, HTTP forwarder,
 * admin RPC, client-supplied address, raw printer command or LAN fallback. */
final class TeamGate implements AutoCloseable {
    static final int PORT = 8894;
    interface Frames { byte[] snapshot(boolean full) throws Exception; }
    private final Frames frames;
    private final File config;
    private final ScheduledThreadPoolExecutor clock = new ScheduledThreadPoolExecutor(1);
    private final ThreadPoolExecutor workers = new ThreadPoolExecutor(0, 8, 15, TimeUnit.SECONDS,
            new SynchronousQueue<>());
    private final Semaphore camera = new Semaphore(4);
    private final Semaphore reads = new Semaphore(2, true);
    private final TeamReads snapshots = new TeamReads();
    private final Semaphore edits = new Semaphore(1);
    private final Map<String, Long> limits = new HashMap<>();
    private volatile ServerSocket server;
    private volatile boolean stopped;

    static File file(Context ctx) { return new File(ctx.getNoBackupFilesDir(), "lcars-team.json"); }
    static void revoke(Context ctx) throws IOException {
        File f = file(ctx);
        if (f.exists() && !f.delete()) throw new IOException("Team configuration");
    }
    TeamGate(Context ctx, Frames source) {
        config = file(ctx);
        frames = source;
        clock.setRemoveOnCancelPolicy(true);
        clock.scheduleWithFixedDelay(this::refresh, 0, 4, TimeUnit.SECONDS);
    }
    private static boolean tail(InetAddress ip) {
        byte[] b = ip.getAddress();
        return b.length == 4 && b[0] == 100 && (b[1] & 192) == 64;
    }

    private static final class Access {
        final InetAddress address;
        final byte[] gate, local;
        Access(File file) throws Exception {
            if (!file.isFile() || file.length() > 1024) throw new IOException();
            JSONObject o = new JSONObject(new String(new AtomicFile(file).readFully(), StandardCharsets.UTF_8));
            String ip = o.getString("listen");
            if (!ip.matches("100\\.[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}")) throw new IOException();
            address = InetAddress.getByName(ip);
            gate = Base64.decode(o.getString("key"), Base64.NO_WRAP);
            local = Base64.decode(o.getString("local"), Base64.NO_WRAP);
            if (!tail(address) || !address.getHostAddress().equals(ip) ||
                    local.length != 32 || gate.length != 32 || MessageDigest.isEqual(gate, local))
                throw new IOException();
        }
        boolean current(File config) throws Exception {
            Access now = new Access(config);
            return address.equals(now.address) && MessageDigest.isEqual(gate, now.gate)
                    && MessageDigest.isEqual(local, now.local);
        }
    }

    private synchronized void refresh() {
        if (stopped) return;
        ServerSocket next = null;
        try {
            Access cfg = new Access(config);
            NetworkInterface nic = NetworkInterface.getByInetAddress(cfg.address);
            if (nic == null || !nic.isUp() || !nic.getName().startsWith("tun")) throw new IOException();
            if (server != null && !server.isClosed() && cfg.address.equals(server.getInetAddress())) return;
            closeSocket();
            next = new ServerSocket();
            next.setReuseAddress(true);
            next.bind(new InetSocketAddress(cfg.address, PORT), 8);
            server = next;
            final ServerSocket active = next;
            new Thread(() -> accept(active), "G7-team-in").start();
        } catch (Exception ignored) {
            if (next != null) try { next.close(); } catch (IOException ignoredClose) {}
            closeSocket();
        }
    }
    private void accept(ServerSocket current) {
        try {
            while (!stopped && current == server) {
                Socket s = current.accept();
                if (!tail(s.getInetAddress()) || !s.getLocalAddress().equals(current.getInetAddress())) {
                    release(s);
                    continue;
                }
                try { workers.execute(() -> serve(s)); }
                catch (RejectedExecutionException rejected) { release(s); }
            }
        } catch (IOException ignored) {
        } finally { try { current.close(); } catch (IOException ignored) {} }
    }

    private synchronized boolean allowed(String peer, String call) {
        long now = SystemClock.elapsedRealtime();
        limits.entrySet().removeIf(e -> e.getValue() < now);
        String id = peer + '/' + call;
        if (limits.size() >= 256 || limits.containsKey(id)) return false;
        limits.put(id, now + ("frame".equals(call) ? 300 : "state".equals(call) ? 450 : 350));
        return true;
    }
    private static void release(Socket s) { try { s.close(); } catch (IOException ignored) {} }
    private static byte[] error(String code) {
        return ("{\"ok\":false,\"error\":\"" + code + "\"}").getBytes(StandardCharsets.UTF_8);
    }
    private void serve(Socket s) {
        ScheduledFuture<?> ttl = null;
        try {
            ttl = clock.schedule(() -> release(s), 12, TimeUnit.SECONDS);
            s.setTcpNoDelay(true);
            s.setSoTimeout(3500);
            Access cfg = new Access(config);
            if (!s.getLocalAddress().equals(cfg.address)) return;
            DataOutputStream out = new DataOutputStream(s.getOutputStream());
            byte[] challenge = ChamberWire.random(ChamberWire.QUESTION_SIZE);
            long start = SystemClock.elapsedRealtime();
            out.write(challenge);
            out.flush();
            byte[] sealed = ChamberWire.read(new DataInputStream(s.getInputStream()), 1024);
            byte[] raw = ChamberWire.open(cfg.gate, challenge, sealed, null);
            if (stopped || !cfg.current(config) || SystemClock.elapsedRealtime() - start > 3500) return;
            JSONObject in = new JSONObject(new String(raw, StandardCharsets.UTF_8));
            String call = in.getString("call");
            byte[] data;
            try {
                data = allowed(s.getInetAddress().getHostAddress(), call) ? handle(cfg, call, in) : error("busy");
            } catch (Exception ignored) { data = error("send".equals(call) ? "unconfirmed" : "offline"); }
            if (stopped || !cfg.current(config)) return;
            ChamberWire.send(out, ChamberWire.seal(cfg.gate, challenge, data, sealed));
        } catch (Exception ignored) {
            // No plaintext oracle and no logging of request material.
        } finally { if (ttl != null) ttl.cancel(false); release(s); }
    }

    // Same narrow broker and pause switch for both paths. WSS works when the
    // Android VPN is unavailable. Never bind another listener to the LAN.
    byte[] cloud(byte[] challenge, byte[] sealed, long issued) throws Exception {
        if (stopped || sealed.length > 1024) throw new IOException();
        Access cfg = new Access(config);
        byte[] raw = ChamberWire.open(cfg.gate, challenge, sealed, null);
        JSONObject in = new JSONObject(new String(raw, StandardCharsets.UTF_8));
        String who = in.getString("station");
        String call = in.getString("call");
        if (!who.matches("[a-f0-9]{10}") || !call.matches("state|prepare|send|frame|still") ||
            System.nanoTime()-issued > TimeUnit.SECONDS.toNanos(5) || !cfg.current(config)) throw new IOException();
        byte[] answer;
        try {
            answer = allowed("team-"+who,call) ? handle(cfg,call,in) : error("busy");
        } catch (Exception ignored) { answer=error("send".equals(call) ? "unconfirmed" : "offline"); }
        if (stopped || !cfg.current(config)) throw new IOException();
        return ChamberWire.seal(cfg.gate,challenge,answer,sealed);
    }

    private byte[] handle(Access cfg, String call, JSONObject in) throws Exception {
        if ("frame".equals(call) || "still".equals(call)) {
            if (!camera.tryAcquire()) return error("busy");
            try {
                // The fixed, pinned printer is also the one the live console still owns.
                if (!authorized(cfg)) return error("offline");
                byte[] jpeg = frames.snapshot("still".equals(call));
                return jpeg != null && jpeg.length < ChamberWire.RESPONSE_MAX - 64 ? jpeg : error("camera");
            } finally { camera.release(); }
        }
        boolean read = "state".equals(call);
        if (!read && !"prepare".equals(call) && !"send".equals(call)) return error("invalid");
        JSONObject safe = new JSONObject().put("op", "team").put("call", call);
        if (!read) {
            for (String k : new String[] {"cmd","revision","confirm","value"}) {
                if (!in.has(k)) continue;
                Object field = in.get(k);
                if ("value".equals(k) ? !(field instanceof Integer) :
                    !(field instanceof String) || !((String)field).matches("[a-zA-Z0-9]{1,48}")) return error("invalid");
                safe.put(k, field);
            }
        }
        if (read) return state(cfg);
        if (!edits.tryAcquire()) return error("busy");
        try {
            if (stopped || !cfg.current(config)) return error("offline");
            snapshots.invalidate();
            return local(cfg.local, safe);
        } finally {
            snapshots.invalidate();
            edits.release();
        }
    }
    private byte[] state(Access cfg) throws Exception {
        return snapshots.get(cfg.local, () -> {
            if (!reads.tryAcquire()) return error("busy");
            try {
                if (stopped || !cfg.current(config)) return error("offline");
                byte[] result=local(cfg.local, new JSONObject().put("op","team").put("call","state"));
                if (new JSONObject(new String(result,StandardCharsets.UTF_8)).optBoolean("ok"))
                    scopedAt=SystemClock.elapsedRealtime();
                return result;
            } finally { reads.release(); }
        });
    }
    private volatile long scopedAt = -10000;
    private synchronized boolean authorized(Access cfg) throws Exception {
        if (SystemClock.elapsedRealtime() - scopedAt < 2000) return true;
        return new JSONObject(new String(state(cfg), StandardCharsets.UTF_8)).optBoolean("ok");
    }
    private static byte[] local(byte[] secret, JSONObject request) throws Exception {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress("127.0.0.1", ChamberWire.PORT), 600);
            socket.setSoTimeout(3800);
            socket.setTcpNoDelay(true);
            DataInputStream input = new DataInputStream(socket.getInputStream());
            byte[] question = new byte[ChamberWire.QUESTION_SIZE];
            input.readFully(question);
            byte[] sealed = ChamberWire.seal(secret, question, request.toString().getBytes(StandardCharsets.UTF_8), null);
            ChamberWire.send(new DataOutputStream(socket.getOutputStream()), sealed);
            return ChamberWire.open(secret, question, ChamberWire.read(input, 16384), sealed);
        }
    }
    private void closeSocket() {
        ServerSocket old = server;
        server = null;
        if (old != null) try { old.close(); } catch (IOException ignored) {}
    }
    @Override public synchronized void close() {
        stopped = true;
        snapshots.invalidate();
        closeSocket();
        workers.shutdownNow();
        clock.shutdown();
    }
}
