package com.bambulab.p1screen;

/**
 * 16 kHz mono, twenty milliseconds per frame. One finalized utterance per window.
 * Keep only the tail of "Computer" and the beginning of a joined request.
 */
final class VoiceTurn {
  static final int RATE = 16000;
  static final int FRAME = 320;
  static final int WAIT_MS = 6000;
  static final int MAX_MS = 8500;
  // The bilingual model processes 160 ms chunks. Offset two command streams by
  // 60 ms so a consonant on a chunk boundary has another alignment.
  static final int SHIFT = 3 * FRAME;
  private static final int HISTORY = 23;
  static final int HISTORY_SAMPLES = HISTORY * FRAME;

  // Shorten the tail for 电脑. Replaying the full last syllable (脑) into the
  // Mandarin command grammar can produce a spurious 不要 even during a pause.
  static int wakeSamples(String keyword) {
    if ("diannao".equals(keyword)) return 13 * FRAME;
    if ("computer".equals(keyword)) return HISTORY_SAMPLES;
    return 0;
  }
  private final float[][] history = new float[HISTORY][FRAME];
  // Cumulative above-floor time only. No command audio is retained here.
  private final int[] speechMs = new int[MAX_MS / 20 + 1];
  private int index;
  private float floor = .003f;
  private float peak;
  private int ms;
  private int lastLoud;
  private int quiet;
  private int found;
  private int sources;
  private int level;
  private int vetoSources;
  private String approved;
  private String candidate;

  void remember(float[] samples) {
    System.arraycopy(samples, 0, history[index], 0, FRAME);
    index = (index + 1) % HISTORY;
    float rms = rms(samples);
    // Adapt slowly upwards (steady fan) and quickly downwards (room becomes quiet).
    floor += (Math.min(rms, .06f) - floor) * (rms < floor ? .18f : .006f);
  }

  float[] begin() {
    float[] prefix = new float[HISTORY_SAMPLES];
    for (int n = 0; n < HISTORY; n++) {
      System.arraycopy(history[(index + n) % HISTORY], 0, prefix, n * FRAME, FRAME);
    }
    ms = 0;
    lastLoud = -1000;
    quiet = found = sources = level = 0;
    vetoSources = 0;
    approved = null;
    peak = 0;
    candidate = null;
    clear();
    return prefix;
  }

  void clear() {
    for (float[] block : history) java.util.Arrays.fill(block, 0);
    java.util.Arrays.fill(speechMs, 0);
    index = 0;
  }

  private static float rms(float[] samples) {
    float power = 0;
    for (float sample : samples) power += sample * sample;
    return (float) Math.sqrt(power / samples.length);
  }

  void observe(float[] samples) {
    ms += 20;
    float rms = rms(samples);
    peak = Math.max(rms, peak * .985f);
    float threshold = Math.max(.0035f, Math.max(1.75f * floor, Math.min(.025f, peak * .17f)));
    // A coarse, decaying input meter. Only its 0..12 value reaches the display.
    int energy = (int) Math.round(12 * Math.sqrt(Math.max(0f, rms - floor) / .12f));
    level = Math.max(level - 1, Math.min(12, energy));
    int frame = ms / 20;
    // Ignore the wake chime. Speech before a matched lamp phrase could be a missed
    // negation ("不需要关闭灯光"). Silence during the command window is unrestricted.
    if (frame < speechMs.length) {
      speechMs[frame] = speechMs[frame - 1] + (ms > 540 && rms > threshold ? 20 : 0);
    }
    if (rms > threshold) {
      lastLoud = ms;
      quiet = 0;
    } else {
      quiet += 20;
    }
  }

  void hit(String key, int source) {
    hit(key, source, -1);
  }

  void hit(String key, int source, int startMs) {
    if (key == null || key.isEmpty()) return;
    if ("veto".equals(key)) vetoSources |= source;
    if (startMs > 0 && ("lightOn".equals(key) || "lightOff".equals(key))) {
      int frame = Math.min(speechMs.length - 1, Math.min(startMs, ms) / 20);
      if (speechMs[frame] >= 140) { candidate = "cancel"; return; }
    }
    if ("veto".equals(key) || "cancel".equals(key) || (candidate != null && !candidate.equals(key))) {
      candidate = "cancel";
    } else if (candidate == null) {
      found = ms;
      candidate = key;
    }
    sources |= source;
  }

  // These are the actions that open Android activities in VoiceActions. Switching
  // away also pauses the microphone, so a stray match can strand a hands-free user.
  static boolean leavesConsole(String id) {
    switch (id) {
      case "phoneSettings": case "wifiSettings": case "bluetoothSettings":
      case "volumeSettings": case "displaySettings": case "batterySettings":
      case "clockApp": case "calculator": case "phoneCamera": return true;
      default: return false;
    }
  }

  int level() { return level; }
  int elapsed() { return ms; }
  boolean heardSpeech() { return speechMs[Math.min(ms / 20, speechMs.length - 1)] >= 120; }

  /**
   * A short KWS hit can be the prefix of a longer sentence. Keep the original
   * double vote for lamp and activity launches, but never act on it mid-sentence.
   */
  void collectVote() {
    if (approved == null) {
      String result = decision();
      if (result != null && !"cancel".equals(result) && !"timeout".equals(result)) approved = result;
    }
  }

  String vote() {
    if (vetoSources == 3) return "veto";
    if (vetoSources != 0) return "uncertain";
    String match = agreement();
    return match != null && (leavesConsole(match) || "lightOn".equals(match) || "lightOff".equals(match))
        ? match : null;
  }

  String agreement() {
    return vetoSources == 0 && approved != null && approved.equals(candidate)
        && lastLoud - found < 140 && sources == 3 ? approved : null;
  }

  // The first half second can contain the wake chime. A short spoken response
  // immediately after the wake is still accepted if it produces a real decode.
  boolean endOfSpeech(boolean text, boolean choosing) {
    return endOfSpeech(text, choosing, "");
  }

  boolean endOfSpeech(boolean text, boolean choosing, String partial) {
    boolean heard = text || heardSpeech();
    if (ms >= MAX_MS) return true;
    if (ms >= WAIT_MS && ms - lastLoud > 650) return true;
    if (!heard || ms < (choosing ? 480 : 760)) return false;
    if (!text) return quiet >= 620;
    if (quiet < 380) return false;
    if (choosing || quiet >= 620) return true;
    // A longer thought often contains a comma-sized pause before a qualifier.
    // Preserve the short endpoint for "number two" and ordinary one-shot controls.
    return !mayContinue(partial);
  }

  private static boolean mayContinue(String s) {
    int syllables = 0, words = 0;
    boolean inWord = false;
    for (int i = 0; i < s.length(); i++) {
      char c = s.charAt(i);
      if (c >= '一' && c <= '鿿') syllables++;
      boolean latin = c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z';
      if (latin && !inWord) words++;
      inWord = latin;
      if (syllables >= 8 || words >= 5) return true;
    }
    return s.endsWith("然后") || s.endsWith("接着") || s.endsWith("顺便") || s.endsWith("再")
        || s.endsWith(" THEN") || s.endsWith(" AND") || s.endsWith(" then") || s.endsWith(" and");
  }

  boolean late() { return ms >= MAX_MS && quiet < 240; }

  /** Null keeps listening. Never commit a prefix while the user continues talking. */
  String decision() {
    if ("cancel".equals(candidate)) return candidate;
    if (candidate != null) {
      if (lastLoud - found >= 140 || ms - found > 440) return "cancel";
      boolean lamp = "lightOn".equals(candidate) || "lightOff".equals(candidate);
      if ((lamp || leavesConsole(candidate)) && sources != 3) {
        if (ms - found >= 240) return "cancel";
      } else if (lamp) {
        // A short dip between words in "lights on, then off" can look like silence.
        // Require an end of speech after the hit, not just silence before it.
        if (quiet >= 240 && ms - found >= 140) return candidate;
      } else if (quiet >= 120) {
        // A noisy "声音大一点" may first hit "暗一点". Give the other stream
        // one offset to disagree before changing brightness.
        boolean brightness = "dimmer".equals(candidate) || "brighter".equals(candidate);
        if (!brightness || sources == 3 || ms - found >= 120) return candidate;
      }
    }
    // A pause after the chirp is fine. Speech near the deadline gets time to finish.
    if (ms >= MAX_MS || (ms >= WAIT_MS && ms - lastLoud > 650)) return "timeout";
    return null;
  }
}
