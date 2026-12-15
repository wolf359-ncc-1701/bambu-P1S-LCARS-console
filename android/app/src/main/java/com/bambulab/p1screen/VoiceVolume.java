package com.bambulab.p1screen;

/** One reversible media-stream adjustment, invalidated by a change of route or level. */
final class VoiceVolume {
  private int before, after, maximum;
  private long at;
  private boolean available;

  static int parse(String action) {
    if (!action.startsWith("volumeLevel:")) return -1;
    String number = action.substring("volumeLevel:".length());
    if (!number.matches("0|[1-9][0-9]?|100")) return -1;
    return Integer.parseInt(number);
  }

  static int step(int percent, int max) {
    if (percent < 0 || percent > 100 || max < 1) return -1;
    return Math.round(percent * (max / 100f));
  }

  void clear() { available = false; }

  void remember(int from, int to, int max, long now) {
    available = from >= 0 && from <= max && to >= 0 && to <= max && max > 0 && from != to;
    before = from;
    after = to;
    maximum = max;
    at = now;
  }

  int undo(int current, int max, long now) {
    boolean valid = available && now >= at && now - at <= 30000 && after == current && maximum == max;
    clear();
    return valid ? before : -1;
  }
}
