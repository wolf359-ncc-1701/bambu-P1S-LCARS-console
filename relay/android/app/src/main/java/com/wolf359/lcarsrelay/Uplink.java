package com.wolf359.lcarsrelay;

import android.app.*;
import android.content.Intent;
import android.os.*;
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
    private static final long PULSE_MS = 20000;
    static volatile String state = "未启动";
    static volatile boolean running;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService frames = Executors.newSingleThreadExecutor();
    private ControlLink controls;
    private final ExecutorService closes = Executors.newSingleThreadExecutor();
    private OkHttpClient http = new OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false).pingInterval(25,TimeUnit.SECONDS)
        .connectTimeout(10,TimeUnit.SECONDS).readTimeout(15,TimeUnit.SECONDS).build();
    private volatile WebSocket socket;
    private volatile SSLSocket camera;
    private volatile long until;
    private volatile boolean stopped;
    private int failures;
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
        if (intent != null && "stop".equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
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
            connect();
        } catch (Exception e) {
            state = "配置无效，请重新保存";
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private void connect() {
        if (stopped) return;
        Request request = new Request.Builder().url(settings.origin + "/v1/publish")
                .header("Authorization","Bearer " + settings.token)
                .header(HEARTBEAT,"ping-v1")
                .header(ControlLink.CAPABILITY, ControlLink.CANCEL).build();
        final ControlLink link = new ControlLink();
        controls = link;
        socket = http.newWebSocket(request,new WebSocketListener() {
            @Override public void onOpen(WebSocket s, Response r) {
                link.negotiate(r.header(ControlLink.CAPABILITY));
                main.post(() -> {
                    if (stopped || s != socket) return;
                    failures = 0;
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
                    if (!busy) startStream(s);
                });
            }
            @Override public void onMessage(WebSocket s, ByteString bytes) {
                // A stale or malformed transaction is not a camera transport failure.
                link.handle(s, bytes);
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
                main.post(() -> lost(s,code,reason));
            }
        });
    }

    private void lost(WebSocket s, int code) { lost(s,code,"断开"); }

    private void lost(WebSocket s, int code, String reason) {
        if (stopped || socket != s) return;
        socket = null;
        controls.close();
        controls = null;
        until = 0;
        main.removeCallbacks(expire);
        main.removeCallbacks(pulse);
        closeCameraAsync();
        if (code == 401 || code == 403 || code == 409 || (code >= 300 && code < 400)) {
            state = code == 409 ? "另一台上传端已连接" : "请检查 HTTPS 域名、发布密钥和访问策略";
            stopSelf();
            return;
        }
        int seconds = 1 << Math.min(6,++failures);
        status("连接中断 · " + (settings.useProxy ? "本地代理 " : "") + reason + " · " + seconds + " 秒后重试");
        main.postDelayed(this::connect,seconds*1000L);
    }

    private long lastPong;
    private final Runnable pulse = new Runnable() {
        @Override public void run() {
            WebSocket s = socket;
            if (s == null || stopped) return;
            // Ping the Worker itself. A local proxy acknowledging TCP is insufficient.
            if (SystemClock.elapsedRealtime() - lastPong > 55000 || !s.send("ping")) {
                s.cancel();
                lost(s, 0, "中继无响应");
                return;
            }
            main.postDelayed(this, PULSE_MS);
        }
    };

    private final Runnable expire = () -> {
        if (SystemClock.elapsedRealtime() < until) return;
        until = 0;
        closeCameraAsync();
        if (socket != null) status("在线 · 等待查看");
    };
    private boolean wanted(WebSocket s) {
        return !stopped && s == socket && SystemClock.elapsedRealtime() < until;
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

    private void startStream(WebSocket s) {
        busy = true;
        streaming = false;
        final Settings cfg = settings;
        status("收到请求 · 连接打印机");
        frames.execute(() -> {
            Camera.Pinned pin = new Camera.Pinned(cfg.pin);
            try (SSLSocket tls = Camera.connect(cfg.ip,pin)) {
                camera = tls;
                if (!wanted(s)) return;
                tls.getOutputStream().write(Camera.auth(cfg.code));
                tls.getOutputStream().flush();
                DataInputStream input = new DataInputStream(tls.getInputStream());
                long last = 0;
                while (wanted(s)) {
                    byte[] jpeg = Camera.read(input);
                    long time = SystemClock.elapsedRealtime();
                    if (!wanted(s)) break;
                    // Drop stale frames on congested links. Never queue a video recording.
                    if (time - last < 700 || s.queueSize() > 0) continue;
                    if (!s.send(ByteString.of(jpeg))) break;
                    last = time;
                    if (!streaming) {
                        streaming = true;
                        main.post(() -> { if (wanted(s)) status("正在转发 · 停止查看后自动释放"); });
                    }
                }
            } catch (Exception error) {
                if (wanted(s)) main.post(() -> {
                    if (!wanted(s)) return;
                    if (pin.observed != null && !cfg.pin.equals(pin.observed)) {
                        state = "打印机证书已变更 · 已停止，请重新核对";
                        stopSelf();
                    } else status("打印机无画面 · 检查 IP、访问码或相机占用");
                });
            } finally {
                camera = null;
                main.postDelayed(() -> {
                    busy = false;
                    WebSocket active = socket;
                    if (active != null && wanted(active)) startStream(active);
                }, 2300);
            }
        });
    }

    @Override public void onDestroy() {
        stopped = true;
        running = false;
        main.removeCallbacksAndMessages(null);
        WebSocket s = socket;
        socket = null;
        if (s != null) s.cancel();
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
