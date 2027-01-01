package com.wolf359.lcarsrelay;

import android.app.*;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.ByteArrayOutputStream;
import android.os.*;
import android.net.ConnectivityManager;
import android.net.Network;
import java.io.FileDescriptor;
import java.io.PrintWriter;
import java.io.DataInputStream;
import java.io.IOException;
import java.util.concurrent.*;
import javax.net.ssl.SSLSocket;
import okhttp3.*;
import okio.ByteString;

public final class Uplink extends Service {
    private static final String CHANNEL = "camera";
    private static final long LEASE_MS = 12000;
    private static final String HEARTBEAT = "X-LCARS-Heartbeat";
    private final UplinkRecovery recovery = new UplinkRecovery();
    private final Runnable retry = this::connect;
    private ConnectivityManager cm;
    private Network lastNetwork;
    private int opens;
    private String lastLoss="none";
    static volatile String state = "未启动";
    static volatile boolean running;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService frames = Executors.newSingleThreadExecutor();
    private ControlLink controls;
    private TeamGate team;
    private TeamTunnel tunnel;
    private volatile long teamUntil;
    private final Object image = new Object();
    private byte[] latest;
    private volatile byte[] preview;
    private long previewAt;
    private long captured;
    private final ExecutorService closes = Executors.newSingleThreadExecutor();
    private OkHttpClient http = new OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false).pingInterval(15,TimeUnit.SECONDS)
        .connectTimeout(10,TimeUnit.SECONDS).readTimeout(15,TimeUnit.SECONDS).build();
    private volatile WebSocket socket;
    private volatile SSLSocket camera;
    private volatile long until;
    private volatile boolean stopped;
    private Settings settings;
    private boolean busy;
    private boolean streaming;

    @Override public IBinder onBind(Intent intent) { return null; }

    private Notification message(String status) {
        Intent intent = new Intent(this,Setup.class);
        PendingIntent open = PendingIntent.getActivity(this,1,intent,PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent off = PendingIntent.getService(this,2,new Intent(this,Uplink.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL)
            .setContentTitle("LCARS · G7 摄像头").setContentText(status)
            .setSmallIcon(R.drawable.relay).setOnlyAlertOnce(true).setOngoing(true)
            .setContentIntent(open).setVisibility(Notification.VISIBILITY_PRIVATE)
            .addAction(new Notification.Action.Builder(null,"停止",off).build()).build();
    }

    private void status(String text) {
        if (stopped || text.equals(state)) return;
        state = text;
        getSystemService(NotificationManager.class).notify(191,message(state));
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "stop".equals(intent.getAction())) { stopped=true; stopSelf(); return START_NOT_STICKY; }
        if (running) return START_STICKY;
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL, "摄像头转发状态", NotificationManager.IMPORTANCE_LOW));
        state = "正在连接 HTTPS 中继";
        startForeground(191, message(state));
        running = true;
        try {
            settings = Settings.read(this);
            if (settings == null) throw new IOException();
            // Only this WSS client may use Clash. TLS and hostname validation stay with
            // OkHttp. Printer TLS remains on the LAN, outside this client's proxy.
            if (settings.useProxy) {
                java.net.Proxy proxy = new java.net.Proxy(java.net.Proxy.Type.HTTP,
                        new java.net.InetSocketAddress("127.0.0.1",7897));
                http = http.newBuilder().proxy(proxy).build();
            }
            team = new TeamGate(this, this::snapshot);
            connect();
            try {
                cm=getSystemService(ConnectivityManager.class);
                cm.registerDefaultNetworkCallback(network,main);
            } catch (RuntimeException unavailable) {
                // Timer-based recovery remains enabled even on older OEM ROMs.
                cm=null;
            }
        } catch (Exception e) {
            state = "配置无效，请重新保存";
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private final ConnectivityManager.NetworkCallback network = new ConnectivityManager.NetworkCallback() {
        @Override public void onAvailable(Network n) {
            if (stopped || n.equals(lastNetwork)) return;
            lastNetwork=n;
            if (socket==null && recovery.accelerate(SystemClock.elapsedRealtime())) {
                main.removeCallbacks(retry);
                main.postDelayed(retry,1000);
                status("网络已恢复 · 正在重新连接中继");
            }
        }
        @Override public void onLost(Network n) {
            if (n.equals(lastNetwork)) lastNetwork=null;
        }
    };

    private void connect() {
        if (stopped || recovery.blocked() || socket!=null) return;
        main.removeCallbacks(retry);
        Request request = new Request.Builder().url(settings.origin + "/v1/publish")
                .header("Authorization","Bearer " + settings.token)
                .header(HEARTBEAT,"ping-v1")
                .header(TeamTunnel.CAPABILITY, TeamTunnel.VERSION)
                .header(ControlLink.CAPABILITY, ControlLink.CANCEL).build();
        final ControlLink link = new ControlLink();
        controls = link;
        final TeamTunnel gateway = new TeamTunnel(team::cloud);
        tunnel = gateway;
        socket = http.newWebSocket(request,new WebSocketListener() {
            @Override public void onOpen(WebSocket s, Response r) {
                link.negotiate(r.header(ControlLink.CAPABILITY));
                gateway.negotiate(r.header(TeamTunnel.CAPABILITY));
                main.post(() -> {
                    if (stopped || s != socket) return;
                    recovery.connected();
                    opens++;
                    if ("ping-v1".equals(r.header(HEARTBEAT))) {
                        lastPong = SystemClock.elapsedRealtime();
                        main.removeCallbacks(pulse);
                        main.post(pulse);
                    }
                    status("在线 · 等待查看");
                });
            }
            @Override public void onMessage(WebSocket s, String text) {
                if ("pong".equals(text)) {
                    main.post(() -> {
                        if (!stopped && s == socket) lastPong = SystemClock.elapsedRealtime();
                    });
                    return;
                }
                if (!"watch".equals(text)) return;
                main.post(() -> {
                    if (stopped || s != socket) return;
                    until = SystemClock.elapsedRealtime() + LEASE_MS;
                    main.removeCallbacks(expire);
                    main.postDelayed(expire, LEASE_MS);
                    if (!busy) startStream();
                });
            }
            @Override public void onMessage(WebSocket s, ByteString bytes) {
                // A stale or malformed transaction is not a camera transport failure.
                if (!gateway.handle(s,bytes)) link.handle(s, bytes);
            }
            @Override public void onClosed(WebSocket s,int code,String reason) { main.post(() -> lost(s,0)); }
            @Override public void onClosing(WebSocket s,int code,String reason) {
                s.close(1000, null);
                main.post(() -> lost(s,code == 1000 && "replaced".equals(reason) ? 409 : 0));
            }
            @Override public void onFailure(WebSocket s,Throwable e,Response response) {
                int code = response == null ? 0 : response.code();
                String reason = e instanceof javax.net.ssl.SSLException ? "TLS"
                        : e instanceof java.net.UnknownHostException ? "DNS"
                        : e instanceof java.net.SocketTimeoutException ? "超时"
                        : code > 0 ? "HTTP " + code : "网络";
                String after=response==null?null:response.header("Retry-After");
                main.post(() -> lost(s,code,reason,after));
            }
        });
    }

    private void lost(WebSocket s, int code) { lost(s,code,"断开"); }

    private void lost(WebSocket s, int code, String reason) { lost(s,code,reason,null); }

    private void lost(WebSocket s, int code, String reason, String retryAfter) {
        if (stopped || socket != s) return;
        socket = null;
        controls.close();
        controls = null;
        if (tunnel != null) tunnel.close();
        tunnel = null;
        until = 0;
        main.removeCallbacks(expire);
        main.removeCallbacks(pulse);
        if (!wanted()) closeCameraAsync();
        lastLoss=reason;
        int seconds=recovery.failed(code,TeamGate.file(this).isFile(),
                SystemClock.elapsedRealtime(), retryAfter);
        if (seconds<0) {
            String failure=code==409 ? "另一台上传端已连接" : "请检查 HTTPS 域名、发布密钥和访问策略";
            if (seconds==UplinkRecovery.DIRECT_ONLY) {
                // Owner WSS admission failed. No retries and no relay traffic.
                // A previously paired, independently authorized local team gate
                // remains subject to the same configuration and pause switch.
                status(failure + " · 公网已停，队内直连独立运行");
            } else {
                state=failure;
                stopSelf();
            }
            return;
        }
        status("连接中断 · " + (settings.useProxy ? "本地代理 " : "") + reason + " · " + seconds + " 秒后重试");
        main.removeCallbacks(retry);
        main.postDelayed(retry,seconds*1000L);
    }

    @Override protected void dump(FileDescriptor fd, PrintWriter out, String[] args) {
        // Only operational counters. Do not dump URLs, headers, identities or frames.
        long age=lastPong==0?-1:SystemClock.elapsedRealtime()-lastPong;
        out.println("LCARS uplink: running="+running+" cloudBlocked="+recovery.blocked()+
            " opens="+opens+" retries="+recovery.failures()+" lastPongAgeMs="+age+
            " lastLoss="+lastLoss+" teamConfigured="+TeamGate.file(this).isFile());
    }

    private long lastPong;
    private final Runnable pulse = new Runnable() {
        @Override public void run() {
            WebSocket s = socket;
            if (s == null || stopped) return;
            // Ping the Worker itself. A local proxy acknowledging TCP is insufficient.
            if (UplinkRecovery.stale(SystemClock.elapsedRealtime(),lastPong) || !s.send("ping")) {
                s.cancel();
                lost(s, 0, "中继无响应");
                return;
            }
            main.postDelayed(this, UplinkRecovery.PULSE_MS);
        }
    };

    private final Runnable expire = () -> {
        if (SystemClock.elapsedRealtime() < until) return;
        until = 0;
        idleCamera();
    };
    private final Runnable teamExpire = () -> {
        if (SystemClock.elapsedRealtime() < teamUntil) return;
        teamUntil = 0;
        idleCamera();
    };
    private void idleCamera() {
        if (wanted()) return;
        synchronized (image) { latest = preview = null; }
        closeCameraAsync();
        if (socket != null) status("在线 · 等待查看");
    }
    private boolean wanted() {
        long now = SystemClock.elapsedRealtime();
        return !stopped && (now < teamUntil || (socket != null && now < until));
    }
    // One shared low-bandwidth frame across viewers, produced only on demand.
    // Never block the camera reader or degrade the original Cloudflare stream.
    private synchronized byte[] preview(byte[] jpeg, long timestamp) {
        if (timestamp == previewAt && preview != null) return preview;
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = 2;
        Bitmap src = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, opts);
        if (src == null) return null;
        Bitmap scaled = null;
        try {
            int width = Math.min(480,src.getWidth());
            int height = Math.max(1,width * src.getHeight() / src.getWidth());
            scaled = Bitmap.createScaledBitmap(src,width,height,true);
            ByteArrayOutputStream bytes = new ByteArrayOutputStream(16000);
            if (!scaled.compress(Bitmap.CompressFormat.JPEG, 51, bytes)) return null;
            if (bytes.size() > 18000) {
                bytes.reset();
                if (!scaled.compress(Bitmap.CompressFormat.JPEG, 33, bytes)) return null;
            }
            preview = bytes.toByteArray();
            previewAt = timestamp;
            return preview;
        } finally {
            if (scaled != null && scaled != src) scaled.recycle();
            src.recycle();
        }
    }
    private byte[] snapshot(boolean full) throws InterruptedException {
        if (stopped) return null;
        main.post(() -> {
            if (stopped) return;
            teamUntil = SystemClock.elapsedRealtime() + LEASE_MS;
            main.removeCallbacks(teamExpire);
            main.postDelayed(teamExpire, LEASE_MS);
            if (!busy) startStream();
        });
        long deadline = SystemClock.elapsedRealtime() + 4800;
        byte[] frame = null;
        long timestamp = 0;
        synchronized (image) {
            while (!stopped) {
                long now = SystemClock.elapsedRealtime();
                if (latest != null && now - captured < 1500) {
                    frame = latest;
                    timestamp = captured;
                    break;
                }
                if (now >= deadline) return null;
                image.wait(deadline - now);
            }
        }
        if (full || frame == null || frame.length < 15000) return frame;
        return preview(frame, timestamp);
    }
    private void closeCamera() {
        SSLSocket local = camera;
        if (local != null) try { local.close(); } catch (IOException ignored) {}
    }

    private void closeCameraAsync() {
        SSLSocket local = camera;
        if (local == null) return;
        closes.execute(() -> {
            try { local.close(); } catch (IOException ignored) {}
        });
    }

    private void startStream() {
        busy = true;
        streaming = false;
        final Settings cfg = settings;
        status("收到请求 · 连接打印机");
        frames.execute(() -> {
            Camera.Pinned pin = new Camera.Pinned(cfg.pin);
            try (SSLSocket tls = Camera.connect(cfg.ip,pin)) {
                camera = tls;
                if (!wanted()) return;
                tls.getOutputStream().write(Camera.auth(cfg.code));
                tls.getOutputStream().flush();
                DataInputStream input = new DataInputStream(tls.getInputStream());
                long last = 0;
                while (wanted()) {
                    byte[] jpeg = Camera.read(input);
                    long time = SystemClock.elapsedRealtime();
                    if (!wanted()) break;
                    // A team request never opens a Cloudflare viewing lease or a
                    // second printer stream. All viewers share one fresh frame.
                    if (time < teamUntil) {
                        synchronized (image) {
                            latest = jpeg;
                            captured = time;
                            image.notifyAll();
                        }
                    }
                    WebSocket s = socket;
                    if (s != null && time < until && time - last >= 700 && s.queueSize() == 0) {
                        if (!s.send(ByteString.of(jpeg)) && time >= teamUntil) break;
                        last = time;
                    }
                    if (!streaming) {
                        streaming = true;
                        main.post(() -> { if (wanted()) status("正在转发 · 停止查看后自动释放"); });
                    }
                }
            } catch (Exception error) {
                if (wanted()) main.post(() -> {
                    if (!wanted()) return;
                    if (pin.observed != null && !cfg.pin.equals(pin.observed)) {
                        state = "打印机证书已变更 · 已停止，请重新核对";
                        stopSelf();
                    } else status("打印机无画面 · 检查 IP、访问码或相机占用");
                });
            } finally {
                camera = null;
                main.postDelayed(() -> {
                    busy = false;
                    if (wanted()) startStream();
                }, 2300);
            }
        });
    }

    @Override public void onDestroy() {
        stopped = true;
        running = false;
        if (cm!=null) {
            try {cm.unregisterNetworkCallback(network);} catch(RuntimeException ignored) {}
            cm=null;
        }
        main.removeCallbacksAndMessages(null);
        WebSocket s = socket;
        socket = null;
        if (s != null) s.cancel();
        if (tunnel != null) tunnel.close();
        if (team != null) team.close();
        synchronized (image) { latest = preview = null; image.notifyAll(); }
        frames.shutdownNow();
        if (controls != null) controls.close();
        closeCameraAsync();
        closes.shutdown();
        http.dispatcher().cancelAll();
        http.connectionPool().evictAll();
        http.dispatcher().executorService().shutdown();
        if (!state.contains("请") && !state.contains("另一台")) state = "已停止";
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
