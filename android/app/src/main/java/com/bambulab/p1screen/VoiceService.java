package com.bambulab.p1screen;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AudioEffect;
import android.media.audiofx.NoiseSuppressor;
import android.os.Binder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import java.util.Arrays;

/** Bound only to the visible console and its own idle standby. No network, file or WebView audio. */
public final class VoiceService extends Service {
  static final String PREFS = "lcars_voice";
  private static final String CHANNEL = "lcars_microphone";
  private static final String STOP = "com.bambulab.p1screen.STOP_LISTENING";
  private static final int NOTIFICATION = 5755;
  // Leaving and re-entering the Activity can recreate the service while the
  // previous worker is still loading or releasing a native model. Never load
  // two copies or open a second mic. The main thread never takes this lock.
  private static final Object CAPTURE = new Object();
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Link link = new Link();
  private Listener listener;
  private Thread thread;
  private volatile long ignoreUntil;
  private volatile int generation;
  private volatile String previous;
  private volatile long previousUntil;
  private volatile boolean transcribing;
  private volatile int wakeSensitivity = VoiceWake.DEFAULT;
  private static final class Window {
    final String mode;
    Window(String mode) { this.mode = mode; }
  }
  private volatile Window window = new Window("wake");

  interface Listener {
    void event(String key);
    void unresolved(String text);
    void caption(String text, int level);
  }

  // Invalidate queued audio callbacks too, even if the service binding survives.
  void listenFor(String mode) { window = new Window(mode); }

  void accepted(String id) {
    previous = id;
    previousUntil = SystemClock.elapsedRealtime() + 30000;
  }

  boolean hasSpeech() { return transcribing; }
  void setWakeSensitivity(int value) { wakeSensitivity = value; }
  final class Link extends Binder {
    VoiceService get() { return VoiceService.this; }
  }

  @Override public IBinder onBind(Intent intent) { return link; }

  @SuppressWarnings("deprecation")
  private Notification notification() {
    NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(new NotificationChannel(CHANNEL, "LCARS · Computer",
          NotificationManager.IMPORTANCE_LOW));
    }
    Intent stop = new Intent(this, VoiceService.class).setAction(STOP);
    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
    if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
    PendingIntent pending = PendingIntent.getService(this, 0, stop, flags);
    boolean zh = java.util.Locale.getDefault().getLanguage().equals("zh");
    Notification.Builder b = Build.VERSION.SDK_INT >= 26
        ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
    return b.setContentTitle("LCARS · Computer")
        .setContentText(zh ? "正在本机聆听唤醒词 · 点击关闭麦克风" : "Offline wake word active · tap to stop")
        .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
        .setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentIntent(pending)
        .addAction(android.R.drawable.ic_media_pause, zh ? "关闭麦克风" : "Stop listening", pending)
        .build();
  }

  @Override public int onStartCommand(Intent intent, int flags, int id) {
    if (intent != null && STOP.equals(intent.getAction())) {
      getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("enabled", false).apply();
      Listener current = listener;
      stopListening();
      if (current != null) current.event("off");
      stopSelf();
    }
    return START_NOT_STICKY;
  }

  void listen(Listener events) {
    if (thread != null) return;
    if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.RECORD_AUDIO)
        != PackageManager.PERMISSION_GRANTED) {
      events.event("denied");
      return;
    }
    listener = events;
    startForeground(NOTIFICATION, notification());
    final int token = ++generation;
    thread = new Thread(() -> {
      synchronized (CAPTURE) {
        if (generation == token) capture(token);
      }
    }, "LCARS-Computer");
    thread.start();
  }

  void suppressFor(long ms) {
    // Drop the assistant's own reply, especially "Accessing library computer data".
    ignoreUntil = SystemClock.elapsedRealtime() + ms;
  }

  private void emit(int token, String key) {
    main.post(() -> {
      if (generation == token && listener != null) listener.event(key);
    });
  }

  private static AudioEffect effect(int session, boolean echo) {
    AudioEffect fx = null;
    try {
      if (echo && AcousticEchoCanceler.isAvailable()) fx = AcousticEchoCanceler.create(session);
      if (!echo && NoiseSuppressor.isAvailable()) fx = NoiseSuppressor.create(session);
      if (fx != null) fx.setEnabled(true);
      return fx;
    } catch (RuntimeException unavailable) {
      if (fx != null) fx.release();
      return null;
    }
  }

  @SuppressLint("MissingPermission") // checked in listen(), rechecked by AudioRecord
  private void capture(int token) {
    int mono = AudioFormat.CHANNEL_IN_MONO;
    int pcm = AudioFormat.ENCODING_PCM_16BIT;
    short[] raw = new short[VoiceTurn.FRAME];
    float[] samples = new float[raw.length];
    AudioRecord mic = null;
    AudioEffect echo = null, noise = null;
    final Window[] active = {window}; // capture thread only
    try (VoiceDetector detector = new VoiceDetector(getAssets(), (text, level) -> {
      Window owner = active[0];
      main.post(() -> {
        if (generation == token && window == owner && listener != null) listener.caption(text, level);
      });
    })) {
      if (generation != token) return;
      transcribing = detector.hasSpeech();
      int bytes = AudioRecord.getMinBufferSize(VoiceTurn.RATE, mono, pcm);
      if (bytes <= 0) throw new IllegalStateException("format");
      mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, VoiceTurn.RATE,
          mono, pcm, Math.max(bytes * 2, 32000));
      if (mic.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("mic");
      echo = effect(mic.getAudioSessionId(), true);
      noise = effect(mic.getAudioSessionId(), false);
      if (generation != token) return;
      mic.startRecording();
      if (mic.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) throw new IllegalStateException("busy");
      emit(token, "ready");
      int filled = 0;
      while (generation == token) {
        int n = mic.read(raw, filled, raw.length - filled);
        if (n <= 0) throw new IllegalStateException("audio read");
        filled += n;
        if (filled < raw.length) continue;
        filled = 0;
        if (generation != token || SystemClock.elapsedRealtime() < ignoreUntil) continue;
        Window owner = window;
        if (owner != active[0]) {
          active[0] = owner;
          if ("wake".equals(owner.mode) || !detector.hasSpeech()) detector.reset();
          else {
            detector.beginAnswer("confirming".equals(owner.mode));
            main.post(() -> {
              if (generation == token && window == owner && listener != null) listener.event(owner.mode);
            });
          }
        }
        for (int i = 0; i < raw.length; i++) samples[i] = raw[i] / 32768f;
        detector.setWakeSensitivity(wakeSensitivity);
        String key = detector.accept(samples, SystemClock.elapsedRealtime() < previousUntil ? previous : null);
        if (key != null) {
          if (!key.equals("computer") && !key.startsWith("choice")) suppressFor(400);
          String request = detector.takeProposal();
          main.post(() -> {
            if (generation != token || window != owner || listener == null) return;
            if (request != null) listener.unresolved(request);
            else listener.event(key);
          });
        }
      }
    } catch (SecurityException revoked) {
      emit(token, "denied");
    } catch (RuntimeException | LinkageError failure) {
      emit(token, "error");
    } finally {
      if (noise != null) noise.release();
      if (echo != null) echo.release();
      if (mic != null) {
        try { mic.stop(); } catch (IllegalStateException ignored) {}
        mic.release();
      }
      Arrays.fill(raw, (short) 0);
      Arrays.fill(samples, 0);
    }
  }

  @SuppressWarnings("deprecation")
  void stopListening() {
    generation++;
    listenFor("wake");
    ignoreUntil = 0;
    previous = null;
    previousUntil = 0;
    transcribing = false;
    if (thread != null) thread.interrupt();
    thread = null;
    listener = null;
    stopForeground(true);
  }
  @Override public boolean onUnbind(Intent intent) {
    stopListening();
    return false;
  }
  @Override public void onDestroy() {
    stopListening();
    super.onDestroy();
  }
}
