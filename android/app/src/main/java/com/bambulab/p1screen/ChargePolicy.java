package com.bambulab.p1screen;

/** Pure rules shared by the Android battery reader and the charge worker. */
final class ChargePolicy {
  private ChargePolicy() {}

  static boolean validRange(int low, int high) {
    return low >= 10 && low <= 80 && high >= 30 && high <= 100 && high - low >= 10;
  }

  static int percent(int level, int scale) {
    return level >= 0 && level <= scale && scale > 0 ? (int) (level * 100L / scale) : -1;
  }

  static boolean shouldPause(int percent, boolean plugged, boolean paused, int low, int high) {
    if (percent < 0 || percent > 100 || !validRange(low, high)) return false;
    // LG reports USB power absent while its input is inhibited, even with the cable in.
    return paused ? percent > low : plugged && percent >= high;
  }

  // Android reports battery current in microamps. Missing data must not look like zero.
  static Integer milliamps(int microamps) {
    if (microamps < -20000000 || microamps > 20000000) return null;
    return Math.round(microamps / 1000f);
  }

  static String pauseState(boolean stopped, Integer currentMa, long ageMs) {
    // Telemetry may lag the switch. It never authorizes a second write to the hardware.
    if (stopped && currentMa != null && currentMa <= 0) return "paused";
    if (stopped && currentMa == null) return "limited";
    return ageMs < 20000 ? "verifying" : "unconfirmed";
  }
}
