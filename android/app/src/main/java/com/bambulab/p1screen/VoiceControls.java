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
import org.json.JSONArray;
import org.json.JSONObject;

/** Main-thread coordinator. The web side can acknowledge one matching ticket, never submit a phone action. */
final class VoiceControls implements ServiceConnection, VoiceService.Listener {
  static final int PERMISSION = 5755;
  // One monotonic deadline across both requests. A delayed main-thread
  // callback must not get a fresh planning window, even after device sleep.
  private static final long CLOUD_BUDGET_MS = 7600;
  private static final String TIMING = "LCARS-VoiceTiming";
  private long endpointAt, dispatchedAt;
  interface Sink { void send(String json); void wake(); }
  private final Activity activity;
  private final Sink sink;
  private final SharedPreferences prefs;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final VoiceActions actions;
  private final VoiceGateway gateway;
  private final VoiceSequence sequence = new VoiceSequence();
  private boolean continuous, following, awaitingAudio;
  private int repliesLeft;
  private String modelError = "";
  private int turn;
  private final Runnable abandonRequest = () -> {
    if (awaitingAudio || "checking".equals(this.status)) cancelTurn();
  };
  private boolean enabled, cues, replies, readouts;
  private int wakeSensitivity;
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
    gateway = new VoiceGateway(activity, sink, active -> {
      if (service != null) service.setDictation(active);
    });
    prefs = activity.getSharedPreferences(VoiceService.PREFS, Context.MODE_PRIVATE);
    enabled = prefs.getBoolean("enabled", false);
    cues = prefs.getBoolean("cues", true);
    replies = prefs.getBoolean("replies", false);
    readouts = prefs.getBoolean("readouts", false);
    wakeSensitivity = VoiceWake.clamp(prefs.getInt("wakeSensitivity", VoiceWake.DEFAULT));
    continuous = prefs.getBoolean("continuous", false);
  }

  private void report(String state) { report(state, "", ""); }
  private void report(String state, String action, String outcome) {
    status = state;
    if (!connectedPage || closed) return;
    JSONObject o = new JSONObject();
    try {
      o.put("state", status).put("enabled", enabled).put("cues", cues).put("replies", replies)
          .put("wakeSensitivity", wakeSensitivity)
          .put("continuous", continuous).put("following", following)
          .put("step", sequence.step()).put("steps", sequence.count()).put("viaModel", sequence.remote() || "checking".equals(state))
          .put("turn", turn)
          .put("readouts", readouts).put("ticket", session.ticket()).put("action", action).put("outcome", outcome)
          .put("transcribing", service != null && service.hasSpeech());
      if ("working".equals(state) && sequence.remote()) o.put("plan", new JSONArray(sequence.steps()));
      if (!modelError.isEmpty()) o.put("modelError", modelError);
      if ("ok".equals(outcome) && actions.volumePercent() >= 0) o.put("volume", actions.volumePercent());
      sink.send(o.toString());
    } catch (org.json.JSONException ignored) {}
  }

  void page(boolean ready) {
    if (closed) return;
    connectedPage = ready;
    if (!ready) detach();
    else { sync(); gateway.refresh(); }
  }

  void resume() {
    if (closed) return;
    session.resume();
    if (!prefs.getBoolean("enabled", false)) enabled = false;
    sync();
    if (connectedPage) gateway.refresh();
  }

  void pause(boolean ownStandby) {
    if (closed) return;
    session.pause(ownStandby);
    if (!ownStandby) suspend();
    else if (busy()) cancelTurn();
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

  void setWakeSensitivity(int percent) {
    if (closed || !connectedPage || !session.visible() || asking ||
        busy()) return;
    applySensitivity(percent);
    report(status);
  }

  private void applySensitivity(int percent) {
    wakeSensitivity = VoiceWake.clamp(percent);
    prefs.edit().putInt("wakeSensitivity", wakeSensitivity).apply();
    if (service != null) service.setWakeSensitivity(wakeSensitivity);
  }

  private boolean busy() {
    return "listening".equals(status) || "working".equals(status) ||
        "checking".equals(status);
  }

  void setContinuous(boolean on) {
    if (closed || !connectedPage || !session.visible() || asking || busy()) return;
    applyContinuous(on);
    report(status);
  }

  private void applyContinuous(boolean on) {
    continuous = on;
    prefs.edit().putBoolean("continuous", on).apply();
    if (!on && service != null) service.listenFor("wake");
  }

  void saveModel(boolean on, String url, String model, String keyAction) {
    if (closed || !connectedPage || !session.visible() || asking || busy()) { gateway.notice("busy"); return; }
    if (service != null) service.listenFor("wake");
    gateway.save(on, url, model, keyAction);
  }

  void testModel() {
    if (closed || !connectedPage || !session.visible() || asking || busy()) { gateway.notice("busy"); return; }
    if (service != null) service.listenFor("wake");
    gateway.test();
  }

  void configureAudio(boolean on) {
    if (closed || !connectedPage || !session.visible() || asking || busy()) { gateway.notice("busy"); return; }
    if (service != null) service.listenFor("wake");
    gateway.configureAudio(on);
  }

  void scene(String scene) {
    boolean changed = gateway.setScene(scene);
    if ((awaitingAudio || "checking".equals(status)) && (changed || gateway.blocked())) cancelTurn();
  }

  void cancelTurn() {
    if (closed || !connectedPage) return;
    if (!busy()) return;
    main.removeCallbacks(abandonRequest);
    sequence.clear();
    modelError = "";
    awaitingAudio = false;
    gateway.cancel();
    following = false;
    session.revoke();
    if (service != null) service.listenFor("wake");
    report(enabled ? "ready" : "off", "", "cancel");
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
    service.setDictation(gateway.dictatingEnabled());
    service.setWakeSensitivity(wakeSensitivity);
    try { service.listen(this); }
    catch (RuntimeException unavailable) { fail("error"); }
  }

  @Override public void onServiceDisconnected(ComponentName name) {
    if (bound && !closed) fail("error");
  }

  private void detach() {
    session.revoke();
    sequence.clear();
    modelError = "";
    following = false;
    awaitingAudio = false;
    gateway.cancel();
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
      sink.send(new JSONObject().put("caption", caption).put("level", level)
          .put("turn", turn).put("dictating", awaitingAudio).toString());
    } catch (org.json.JSONException ignored) {}
  }

  // Opt-in ADB timing only. No transcripts, actions, audio, IDs or device state.
  @Override public void endpoint(long frameAt, int quietMs) {
    if (!android.util.Log.isLoggable(TIMING, android.util.Log.DEBUG)) return;
    endpointAt = SystemClock.elapsedRealtime();
    android.util.Log.d(TIMING, "quietMs=" + quietMs + " finishMs=" + (endpointAt - frameAt));
  }

  @Override public void transcript(VoiceDictation local, VoiceLanguage language, String prior, byte[] wav) {
    if (closed || !session.visible() || !enabled || !connectedPage || service == null || following ||
        awaitingAudio || !"listening".equals(status) || session.pending()) {
      java.util.Arrays.fill(wav, (byte) 0);
      return;
    }
    if (gateway.blocked() || gateway.editing()) {
      java.util.Arrays.fill(wav, (byte) 0);
      reject("cancel");
      return;
    }
    final int owner = turn;
    final long expires = SystemClock.elapsedRealtime() + CLOUD_BUDGET_MS;
    awaitingAudio = true;
    caption(local.text, 0);
    main.postDelayed(abandonRequest, CLOUD_BUDGET_MS);
    gateway.transcribe(wav, text -> {
      if (closed || !awaitingAudio || turn != owner || !session.visible() || service == null || !connectedPage ||
          !enabled || following || session.pending() || !"listening".equals(status)) return;
      main.removeCallbacks(abandonRequest);
      awaitingAudio = false;
      if (SystemClock.elapsedRealtime() >= expires) { cancelTurn(); return; }
      VoiceDictation result = local.settle(text, language, prior);
      caption(result.text, 0);
      if (result.proposal != null) unresolved(result.proposal, expires);
      else event(result.action);
    });
  }

  @Override public void unresolved(String text) {
    unresolved(text, SystemClock.elapsedRealtime() + CLOUD_BUDGET_MS);
  }

  private void unresolved(String text, long expires) {
    if (closed || !session.visible() || !enabled || service == null || !connectedPage ||
        !"listening".equals(status) || session.pending()) return;
    if (following || !gateway.ready() || gateway.blocked()) { event("unknown"); return; }
    long remaining = expires - SystemClock.elapsedRealtime();
    if (remaining <= 0) { cancelTurn(); return; }
    final int owner = turn;
    report("checking");
    main.postDelayed(abandonRequest, remaining);
    gateway.plan(text, (steps, failure) -> {
      if (closed || turn != owner || !connectedPage || !session.visible() || !enabled || service == null ||
          !"checking".equals(status) || session.pending()) return;
      main.removeCallbacks(abandonRequest);
      if (SystemClock.elapsedRealtime() >= expires) { cancelTurn(); return; }
      if (!failure.isEmpty() || !sequence.fromModel(steps, SystemClock.elapsedRealtime())) {
        modelError = failure.isEmpty() ? "unsupported" : failure;
        reject("unknown");
        return;
      }
      // The parser and both dispatch layers independently restrict the model to safe operations.
      dispatch();
    });
  }

  private void reject(String reason) {
    if (!following && "unknown".equals(reason)) sound.result("", false, -1, cues, replies, readouts);
    report("ready", "", reason);
    sequence.clear();
    modelError = "";
    following = false;
  }

  @Override public void event(String key) {
    if (closed || !session.visible() || !enabled || service == null || !connectedPage) return;
    if (gateway.editing() && !"error".equals(key) && !"off".equals(key) && !"denied".equals(key)) return;
    switch (key) {
      case "off":
      case "error":
      case "denied": fail(key); return;
      case "ready": report("ready"); return;
      case "computer":
        if (session.pending()) return;
        endpointAt = dispatchedAt = 0;
        if (awaitingAudio || "checking".equals(status)) gateway.cancel();
        awaitingAudio = false;
        main.removeCallbacks(abandonRequest);
        sequence.clear();
        modelError = "";
        following = false;
        turn = turn == Integer.MAX_VALUE ? 1 : turn + 1;
        repliesLeft = 4;
        outgoing = null;
        sound.activated(cues);
        sink.wake();
        report("listening");
        return;
      case "follow":
        if (!"ready".equals(status) || session.pending() || !session.visible()) return;
        endpointAt = dispatchedAt = 0;
        turn = turn == Integer.MAX_VALUE ? 1 : turn + 1;
        following = true;
        report("listening");
        return;
      case "cancel": case "endTurn": case "timeout": case "unknown":
        if ("listening".equals(status) && !session.pending()) reject("endTurn".equals(key) ? "cancel" : key);
        return;
      default:
        if (!"listening".equals(status) || session.pending()) return;
        if (!sequence.local(key, following, SystemClock.elapsedRealtime())) { reject("unknown"); return; }
        dispatch();
    }
  }

  private void dispatch() {
    long now = SystemClock.elapsedRealtime();
    String key = sequence.current(now);
    int id = key == null ? 0 : session.issue(key, now);
    if (id == 0) { cancelTurn(); return; }
    if (endpointAt > 0 && android.util.Log.isLoggable(TIMING, android.util.Log.DEBUG)) {
      dispatchedAt = now;
      android.util.Log.d(TIMING, "routingMs=" + (now - endpointAt));
    }
    endpointAt = 0;
    service.suppressFor(2600);
    report("working", key, "");
    main.postDelayed(() -> {
      if (session.ticket() == id && session.pending()) complete(id, false, -1);
    }, VoiceSession.TTL_MS);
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
    if (dispatchedAt > 0 && android.util.Log.isLoggable(TIMING, android.util.Log.DEBUG)) {
      android.util.Log.d(TIMING, "ackMs=" + (SystemClock.elapsedRealtime() - dispatchedAt));
    }
    dispatchedAt = 0;
    if (ok) service.accepted(key);
    if (ok && "micOff".equals(key)) { enable(false); return; }
    if (ok && ("followOn".equals(key) || "followOff".equals(key))) applyContinuous("followOn".equals(key));
    if (ok && key.startsWith("wakeLevel:") && VoicePlan.followAllowed(key))
      applySensitivity(Integer.parseInt(key.substring("wakeLevel:".length())));
    if (ok && "wakeUp".equals(key)) applySensitivity(wakeSensitivity + 5);
    if (ok && "wakeDown".equals(key)) applySensitivity(wakeSensitivity - 5);
    if (ok && "wakeDefault".equals(key)) applySensitivity(VoiceWake.DEFAULT);
    if (ok && ("cuesOn".equals(key) || "cuesOff".equals(key))) {
      cues = "cuesOn".equals(key);
      prefs.edit().putBoolean("cues", cues).apply();
    }
    if (ok && ("replyOn".equals(key) || "replyOff".equals(key))) {
      replies = "replyOn".equals(key);
      if (!replies) readouts = false;
      prefs.edit().putBoolean("replies", replies).putBoolean("readouts", readouts).apply();
    }
    if (ok && sequence.advance()) {
      // Vue acknowledges a step only when its destination is ready. Yield the main loop
      // once for pending cancellation, without a fixed delay between actions.
      main.post(() -> {
        if (service != null && session.ticket() == id && "working".equals(status) && !session.pending()) dispatch();
      });
      return;
    }
    sound.result(key == null ? "" : key, ok, value, cues, replies, readouts);
    outgoing = ok && actions.openedActivity() && (cues || replies) ? sound : null;
    report("ready", "", ok ? "ok" : "failed");
    sequence.clear();
    following = false;
    if (ok && continuous && !"stopRequest".equals(key) && repliesLeft > 0 && service.hasSpeech() &&
        !actions.openedActivity() && !"standby".equals(key) && !"followOff".equals(key) && !gateway.blocked()) {
      repliesLeft--;
      service.listenFor("follow");
    }
  }

  void close() {
    closed = true;
    detach();
    gateway.close();
  }
}
