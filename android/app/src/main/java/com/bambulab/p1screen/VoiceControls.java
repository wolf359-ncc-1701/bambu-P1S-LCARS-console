package com.bambulab.p1screen;

import android.Manifest;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import org.json.JSONObject;

/** Main-thread coordinator. The web side can acknowledge one matching ticket, never submit a phone action. */
final class VoiceControls implements ServiceConnection, VoiceService.Listener {
  static final int PERMISSION = 5755;
  interface Sink { void send(String json); void wake(); }
  private final Activity activity;
  private final Sink sink;
  private final SharedPreferences prefs;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final VoiceActions actions;
  private boolean enabled, cues, replies, readouts;
  private boolean connectedPage, bound, asking, closed;
  private final VoiceSession session = new VoiceSession();
  private VoiceService service;
  private VoiceFeedback sound;
  private VoiceFeedback outgoing;
  private String status = "off";

  VoiceControls(Activity activity, Sink sink) {
    this.activity = activity;
    this.sink = sink;
    actions = new VoiceActions(activity);
    prefs = activity.getSharedPreferences(VoiceService.PREFS, Context.MODE_PRIVATE);
    enabled = prefs.getBoolean("enabled", false);
    cues = prefs.getBoolean("cues", true);
    replies = prefs.getBoolean("replies", false);
    readouts = prefs.getBoolean("readouts", false);
  }

  private void report(String state) { report(state, "", ""); }
  private void report(String state, String action, String outcome) {
    status = state;
    if (!connectedPage || closed) return;
    JSONObject o = new JSONObject();
    try {
      o.put("state", status).put("enabled", enabled).put("cues", cues).put("replies", replies)
          .put("readouts", readouts).put("ticket", session.ticket()).put("action", action).put("outcome", outcome)
          .put("transcribing", service != null && service.hasSpeech());
      if ("ok".equals(outcome) && actions.volumePercent() >= 0) o.put("volume", actions.volumePercent());
      sink.send(o.toString());
    } catch (org.json.JSONException ignored) {}
  }

  void page(boolean ready) {
    if (closed) return;
    connectedPage = ready;
    if (!ready) detach();
    else sync();
  }

  void resume() {
    if (closed) return;
    session.resume();
    if (!prefs.getBoolean("enabled", false)) enabled = false;
    sync();
  }

  void pause(boolean ownStandby) {
    if (closed) return;
    session.pause(ownStandby);
    if (!ownStandby) suspend();
    else if ("working".equals(status) || "listening".equals(status)) report("ready", "", "cancel");
  }

  void checkWake(boolean interactive) {
    if (!closed && session.leaveStandby(interactive)) suspend();
  }

  private void suspend() {
    // An intentional switch to Android settings should not clip the acknowledgement.
    if (sound != null && sound == outgoing) {
      sound.finishLaunch();
      sound = null;
    }
    detach();
    if (enabled) report("suspended");
  }

  private boolean permission() {
    return Build.VERSION.SDK_INT < 23 ||
        activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
  }

  void configure(boolean on, boolean tones, boolean speak, boolean numbers) {
    if (closed || !connectedPage || !session.visible() || asking) return;
    cues = tones;
    replies = speak;
    readouts = numbers && speak;
    prefs.edit().putBoolean("cues", cues).putBoolean("replies", replies)
        .putBoolean("readouts", readouts).apply();
    if (on && Build.VERSION.SDK_INT >= 23 && !permission()) {
      asking = true;
      report("permission");
      activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, PERMISSION);
      return;
    }
    if (sound != null && !replies) sound.cancel();
    enable(on);
  }

  boolean askingPermission() { return asking; }

  void grant(boolean ok) {
    if (!asking || closed) return;
    asking = false;
    if (!ok || !permission()) { fail("denied"); return; }
    enable(true);
  }

  private void enable(boolean on) {
    enabled = on;
    prefs.edit().putBoolean("enabled", on).apply();
    if (!on) status = "off";
    sync();
  }

  private void sync() {
    if (closed || !connectedPage || !session.visible()) return;
    if (!enabled) {
      detach();
      report(asking ? "permission" : ("denied".equals(status) || "error".equals(status)) ? status : "off");
      return;
    }
    if (!permission()) { fail("denied"); return; }
    try {
      if (sound == null) sound = new VoiceFeedback(activity, ms -> { if (service != null) service.suppressFor(ms); });
      if (readouts && replies) sound.prepareReadouts(activity);
      if (bound) { report(status); return; }
      report("starting");
      bound = activity.bindService(new Intent(activity, VoiceService.class), this, Context.BIND_AUTO_CREATE);
      if (!bound) fail("error");
    } catch (RuntimeException failure) { fail("error"); }
  }

  @Override public void onServiceConnected(ComponentName name, IBinder binder) {
    if (closed || !bound || !session.visible() || !connectedPage || !enabled) return;
    if (!prefs.getBoolean("enabled", false)) { fail("off"); return; }
    service = ((VoiceService.Link) binder).get();
    try { service.listen(this); }
    catch (RuntimeException unavailable) { fail("error"); }
  }

  @Override public void onServiceDisconnected(ComponentName name) {
    if (bound && !closed) fail("error");
  }

  private void detach() {
    session.revoke();
    main.removeCallbacksAndMessages(null);
    outgoing = null;
    if (service != null) service.stopListening();
    service = null;
    if (bound) {
      bound = false;
      activity.unbindService(this);
    }
    if (sound != null) sound.close();
    sound = null;
  }

  private void fail(String state) {
    enabled = false;
    prefs.edit().putBoolean("enabled", false).apply();
    detach();
    report(state);
  }

  @Override public void caption(String text, int level) {
    if (closed || !session.visible() || !enabled || !connectedPage || service == null ||
        !"listening".equals(status) || session.pending()) return;
    try {
      String caption = text.length() > 128 ? text.substring(text.length() - 128) : text;
      // This message never contains a command or a ticket and expires with the current turn.
      sink.send(new JSONObject().put("caption", caption).put("level", level).toString());
    } catch (org.json.JSONException ignored) {}
  }

  @Override public void event(String key) {
    if (closed || !session.visible() || !enabled || service == null) return;
    switch (key) {
      case "off":
      case "error":
      case "denied": fail(key); return;
      case "ready": report("ready"); return;
      case "computer":
        if (session.pending()) return;
        outgoing = null;
        sound.activated(cues);
        sink.wake();
        report("listening");
        return;
      case "cancel":
        report("ready", "", "cancel");
        return;
      case "unknown":
        sound.result("", false, -1, cues, replies, readouts);
        report("ready", "", "unknown");
        return;
      case "choiceUp": case "choiceDown": case "choiceLeft":
        if ("listening".equals(status) && !session.pending()) report("listening", key, "");
        return;
      case "timeout":
        report("ready", "", "timeout");
        return;
      default:
        if (!"listening".equals(status) || session.pending()) return;
        final int id = session.issue(key, SystemClock.elapsedRealtime());
        if (id == 0) { report("ready", "", "cancel"); return; }
        service.suppressFor(2600);
        report("working", key, "");
        main.postDelayed(() -> {
          if (session.ticket() == id && session.pending()) complete(id, false, -1);
        }, VoiceSession.TTL_MS);
    }
  }

  // Called on WebView's bridge thread. Only access thread-safe state here.
  boolean claim(int id, String action) {
    return prefs.getBoolean("enabled", false) && session.claim(id, action, SystemClock.elapsedRealtime());
  }

  void complete(int id, boolean accepted, int value) {
    if (closed || !bound || !enabled || !connectedPage || service == null
        || id != session.ticket() || !session.pending()) return;
    String key = session.finish(id, SystemClock.elapsedRealtime());
    boolean ok = accepted && key != null && actions.run(key, value);
    if (ok) service.accepted(key);
    if (ok && "micOff".equals(key)) { enable(false); return; }
    if (ok && ("cuesOn".equals(key) || "cuesOff".equals(key))) {
      cues = "cuesOn".equals(key);
      prefs.edit().putBoolean("cues", cues).apply();
    }
    if (ok && ("replyOn".equals(key) || "replyOff".equals(key))) {
      replies = "replyOn".equals(key);
      if (!replies) readouts = false;
      prefs.edit().putBoolean("replies", replies).putBoolean("readouts", readouts).apply();
    }
    sound.result(key == null ? "" : key, ok, value, cues, replies, readouts);
    outgoing = ok && actions.openedActivity() && (cues || replies) ? sound : null;
    report("ready", "", ok ? "ok" : "failed");
  }

  void close() {
    closed = true;
    detach();
  }
}
