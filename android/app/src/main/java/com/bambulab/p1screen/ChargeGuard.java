package com.bambulab.p1screen;

import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.os.BatteryManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/** Native, activity-scoped charge window. All process I/O stays off both UI threads. */
final class ChargeGuard {
  private final Context context;
  private final SharedPreferences prefs;
  private final HandlerThread thread = new HandlerThread("ChargeGuard");
  private final Handler worker;
  private volatile boolean enabled;
  private volatile boolean closed;
  private boolean reminders;
  private int low, high;
  private long revision;
  private volatile String state = "off";
  private volatile String driver;
  private volatile long pausedSince, lastReply;
  private Process session;
  private BufferedReader replies;
  private boolean paused;
  private final Runnable check = this::tick;

  ChargeGuard(Context context) {
    this.context = context.getApplicationContext();
    prefs = context.getSharedPreferences("charge_guard", Context.MODE_PRIVATE);
    thread.start();
    worker = new Handler(thread.getLooper());
    low = prefs.getInt("low", 40);
    high = prefs.getInt("high", 80);
    if (!ChargePolicy.validRange(low, high)) {
      low = 40;
      high = 80;
      prefs.edit().putBoolean("enabled", false).putBoolean("held", false).apply();
    }
    reminders = prefs.getBoolean("reminders", false);
    if (reminders) state = "denied";
    else if (prefs.getBoolean("enabled", false)) configure(true, low, high);
  }

  synchronized void configure(boolean on, int min, int max) {
    if (closed || !ChargePolicy.validRange(min, max)) return;
    low = min;
    high = max;
    prefs.edit().putInt("low", low).putInt("high", high).apply();
    // Editing alert thresholds must never trigger a new Magisk prompt.
    if (on && reminders) return;
    reminders = false;
    if (on && !enabled) state = "checking";
    enabled = on;
    if (!on) {
      state = "stopping";
      prefs.edit().putBoolean("enabled", false).putBoolean("held", false)
          .putBoolean("reminders", false).apply();
    }
    revision++;
    worker.removeCallbacks(check);
    worker.post(check);
  }

  synchronized void retry() {
    if (closed || !reminders) return;
    reminders = false;
    configure(true, low, high);
  }

  synchronized void describe(JSONObject json, boolean stopped, Integer currentMa) throws JSONException {
    String status = state;
    long now = SystemClock.elapsedRealtime();
    if (("paused".equals(status) || "ready".equals(status)) && now - lastReply >= 75000) {
      status = "unconfirmed";
    } else if ("paused".equals(status)) {
      status = ChargePolicy.pauseState(stopped, currentMa, now - pausedSince);
    }
    json.put("guard", status).put("guardOn", enabled || reminders).put("guardDriver", driver)
        .put("low", low).put("high", high);
    for (String event : new String[]{"pause", "allow"}) {
      long at = prefs.getLong(event + "At", 0);
      if (at > 0) json.put(event + "At", at).put(event + "Level", prefs.getInt(event + "Level", -1));
    }
  }

  private String script() throws IOException {
    try (BufferedReader r = new BufferedReader(new InputStreamReader(
        context.getResources().openRawResource(R.raw.charge_guard), StandardCharsets.UTF_8))) {
      StringBuilder text = new StringBuilder();
      String line;
      while ((line = r.readLine()) != null) text.append(line).append('\n');
      return text.toString();
    }
  }

  private String reply(int timeoutMs) throws IOException {
    long until = SystemClock.elapsedRealtime() + timeoutMs;
    StringBuilder line = new StringBuilder();
    while (SystemClock.elapsedRealtime() < until && line.length() < 32) {
      if (replies.ready()) {
        int c = replies.read();
        if (c < 0) throw new IOException("closed");
        if (c == '\n') return line.toString().trim();
        line.append((char) c);
        continue;
      }
      if (timeoutMs > 4000 && (!enabled || closed)) throw new IOException("cancelled");
      try {
        session.exitValue();
        if (!replies.ready()) throw new IOException("closed");
      } catch (IllegalThreadStateException alive) {
        SystemClock.sleep(80);
      }
    }
    throw new IOException("invalid or late reply");
  }

  private String send(String command) throws IOException {
    session.getOutputStream().write((command + "\n").getBytes(StandardCharsets.US_ASCII));
    session.getOutputStream().flush();
    return reply(4000);
  }

  private void disconnect() {
    if (session == null) return;
    // EOF lets the helper restore its switch before exiting. Don't kill it mid-release.
    try { session.getOutputStream().close(); } catch (IOException ignored) {}
    try { if (replies != null) replies.close(); } catch (IOException ignored) {}
    session = null;
    replies = null;
    paused = false;
    driver = null;
  }

  private synchronized void fail(String reason) {
    disconnect();
    if (closed || !enabled) return;
    reminders = "denied".equals(reason);
    state = reason;
    enabled = false;
    prefs.edit().putBoolean("enabled", false).putBoolean("held", false)
        .putBoolean("reminders", reminders).apply();
  }

  private void tick() {
    if (closed) return;
    if (!enabled) {
      stop();
      return;
    }
    boolean authorized = session != null;
    try {
      if (session == null) {
        session = new ProcessBuilder("su", "-c", script()).start();
        replies = new BufferedReader(new InputStreamReader(session.getInputStream(), StandardCharsets.US_ASCII));
        if (!"root".equals(reply(30000))) { fail("denied"); return; }
        authorized = true;
        String result = reply(4000);
        if (!"ready:lge".equals(result) && !"ready:battery".equals(result)
            && !"ready:charger".equals(result)) {
          fail("busy".equals(result) || "unsupported".equals(result) ? result : "failed");
          return;
        }
        driver = result.substring("ready:".length());
      }
      Intent i = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
      int level = i == null ? -1 : i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
      int scale = i == null ? 0 : i.getIntExtra(BatteryManager.EXTRA_SCALE, 0);
      int percent = ChargePolicy.percent(level, scale);
      if (percent < 0) { fail("failed"); return; }
      boolean plugged = i.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0;
      final long currentRevision;
      final boolean hold;
      synchronized (this) {
        if (!enabled || closed) return; // stop() is already queued
        currentRevision = revision;
        // After a normal restart the old helper has released the input. Remember which
        // side of the hysteresis band we were on, but only reacquire on external power.
        boolean wasHeld = paused || (plugged && prefs.getBoolean("held", false));
        hold = ChargePolicy.shouldPause(percent, plugged, wasHeld, low, high);
      }
      String result = send(hold ? "pause" : "allow");
      if (!(hold ? "paused" : "ready").equals(result)) {
        fail("busy".equals(result) ? "busy" : "failed");
        return;
      }
      lastReply = SystemClock.elapsedRealtime();
      boolean changed = hold != paused;
      if (hold && changed) pausedSince = lastReply;
      paused = hold;
      synchronized (this) {
        if (enabled && !closed && revision == currentRevision) {
          state = result;
          if (changed || !prefs.getBoolean("enabled", false) || hold != prefs.getBoolean("held", false)
              || prefs.getBoolean("reminders", false)) {
            SharedPreferences.Editor edit = prefs.edit().putBoolean("enabled", true)
                .putBoolean("held", hold).putBoolean("reminders", false);
            if (changed) {
              // These are switch readbacks, not claims about the charger or cable.
              String event = hold ? "pause" : "allow";
              edit.putLong(event + "At", System.currentTimeMillis()).putInt(event + "Level", percent);
            }
            edit.apply();
          }
          worker.removeCallbacks(check);
          worker.postDelayed(check, 15000);
        }
      }
    } catch (Exception e) {
      fail(authorized ? "failed" : "denied");
    }
  }

  private void stop() {
    try {
      state = session == null || "off".equals(send("stop")) ? "off" : "failed";
    } catch (IOException e) {
      state = "failed";
    } finally {
      disconnect();
    }
  }

  synchronized void close() {
    if (closed) return;
    closed = true;
    worker.removeCallbacks(check);
    worker.post(() -> {
      stop();
      thread.quit();
    });
  }
}
