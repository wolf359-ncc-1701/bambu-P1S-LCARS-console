package com.bambulab.p1screen;

/**
 * Short-lived native command permit. The WebView bridge runs on its own thread.
 * Never wait for the Android main loop from a synchronous JS call.
 */
final class VoiceSession {
  static final long TTL_MS = 2200;
  private boolean resumed, standby, claimed;
  private int ticket;
  private String action;
  private long issuedAt;

  synchronized void resume() {
    resumed = true;
    standby = false;
  }

  synchronized void pause(boolean ownStandby) {
    resumed = false;
    standby = ownStandby;
    revoke();
  }

  synchronized boolean visible() { return resumed || standby; }

  // A call or another app can wake a sleeping phone without a second onPause().
  synchronized boolean leaveStandby(boolean interactive) {
    if (!standby || !interactive) return false;
    pause(false);
    return true;
  }

  synchronized int ticket() { return ticket; }
  synchronized boolean pending() { return action != null; }

  synchronized int issue(String key, long now) {
    // A wake word may be heard in standby. Actions require the console back in front.
    if (!resumed || pending()) return 0;
    issuedAt = now;
    action = key;
    claimed = false;
    return ++ticket;
  }

  private boolean valid(int id, long now) {
    return resumed && id == ticket && pending() && now >= issuedAt && now - issuedAt < TTL_MS;
  }

  synchronized boolean claim(int id, String key, long now) {
    if (claimed || !valid(id, now) || !action.equals(key)) return false;
    claimed = true;
    return true;
  }

  synchronized String finish(int id, long now) {
    if (id != ticket) return null;
    String result = claimed && valid(id, now) ? action : null;
    revoke();
    return result;
  }

  synchronized void revoke() {
    action = null;
    claimed = false;
  }
}
