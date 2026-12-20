package com.bambulab.p1screen;

/**
 * 16 kHz mono, twenty milliseconds per frame. One finalized utterance per window.
 * Keep one fast-wake window locally. The command keyword streams receive shorter tails.
 */
final class VoiceTurn {
  static final int RATE = 16000;
  static final int FRAME = 320;
  static final int WAIT_MS = 6000;
  static final int MAX_MS = 12000;
  // The bilingual model processes 160 ms chunks. Offset two command streams by
  // 60 ms so a consonant on a chunk boundary has another alignment.
  static final int SHIFT = 3 * FRAME;
  private static final int HISTORY = 32;
  static final int HISTORY_SAMPLES = HISTORY * FRAME;

  // Shorten the tail for 电脑. Replaying the full last syllable (脑) into the
  // Mandarin command grammar can produce a spurious 不要 even during a pause.
  static int wakeSamples(String keyword) {
    if ("diannao".equals(keyword)) return 13 * FRAME;
    if ("computer".equals(keyword)) return 23 * FRAME;
    return 0;
  }
  // Only the local speech recognizer uses this buffer. A quick hit can end
  // inside the wake word. Wait for ten frames to distinguish a joined command
  // from a pause, keeping every post-hit sample (including short negations).
  static final class Onset {
    private static final int WAIT = 10 * FRAME;
    private final float[] buffer = new float[HISTORY_SAMPLES + WAIT];
    private int size, joined, separated;

    void start(float[] prefix, boolean chinese) {
      System.arraycopy(prefix, 0, buffer, 0, HISTORY_SAMPLES);
      joined = chinese ? 23 * FRAME : HISTORY_SAMPLES;
      separated = (chinese ? 4 : 8) * FRAME;
      size = HISTORY_SAMPLES;
    }

    float[] accept(float[] frame, int quietMs) {
      if (size == 0) return frame;
      System.arraycopy(frame, 0, buffer, size, FRAME);
      size += FRAME;
      if (size < buffer.length) return null;
      int tail = quietMs >= 100 ? separated : joined;
      float[] local = java.util.Arrays.copyOfRange(buffer, HISTORY_SAMPLES - tail, size);
      clear();
      return local;
    }

    void clear() {
      if (size > 0) java.util.Arrays.fill(buffer, 0);
      size = 0;
    }
  }

  private final float[][] history = new float[HISTORY][FRAME];
  // RMS only, never audio. Estimate the ambient level before the wake word.
  private final float[] ambient = new float[90], sortedLevels = new float[90];
  private int levelIndex, levelCount;
  // Cumulative above-floor time only. No command audio is retained here.
  private final int[] speechMs = new int[MAX_MS / 20 + 1];
  private int index;
  private float floor = .003f;
  private float peak;
  private int ms;
  private int lastLoud;
  private int quiet, stableSince;
  private String partial = "";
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
    ambient[levelIndex] = rms;
    levelIndex = (levelIndex + 1) % ambient.length;
    if (levelCount < ambient.length) levelCount++;
    // Adapt slowly upwards (steady fan) and quickly downwards (room becomes quiet).
    floor += (Math.min(rms, .06f) - floor) * (rms < floor ? .18f : .006f);
  }

  float[] begin() {
    // The slow floor can lag behind a fan that starts between two commands.
    // Exclude the most recent 400 ms, skip speech-like variation and bound the
    // correction so that a softly spoken suffix can still reopen the window.
    int nLevels = levelCount - 20;
    if (nLevels >= 24) {
      int oldest = (levelIndex + ambient.length - levelCount) % ambient.length;
      for (int i = 0; i < nLevels; i++) sortedLevels[i] = ambient[(oldest + i) % ambient.length];
      java.util.Arrays.sort(sortedLevels, 0, nLevels);
      float low = sortedLevels[nLevels / 5];
      if (sortedLevels[nLevels / 2] <= 1.45f * low) floor = Math.max(floor, Math.min(.020f, low));
    }
    float[] prefix = new float[HISTORY_SAMPLES];
    for (int n = 0; n < HISTORY; n++) {
      System.arraycopy(history[(index + n) % HISTORY], 0, prefix, n * FRAME, FRAME);
    }
    ms = 0;
    lastLoud = -1000;
    quiet = found = sources = level = stableSince = 0;
    partial = "";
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
    levelIndex = levelCount = 0;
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

  boolean endOfSpeech(boolean text, boolean choosing, String transcript) {
    if (!partial.equals(transcript)) {
      partial = transcript;
      stableSince = ms;
    }
    if (ms >= MAX_MS) return true;
    if (!text && !heardSpeech()) return ms >= WAIT_MS && ms - lastLoud > 650;
    if (ms < (choosing ? 480 : 760)) return false;
    if (choosing) return quiet >= 380;
    // Wait for the decoder to catch up, especially if the fan raised the VAD floor.
    if (!text) return quiet >= 1580;
    if (quiet < 560 || ms - stableSince < 180) return false;
    return quiet >= silenceBudget(partial);
  }

  private static final java.util.regex.Pattern OPEN_END = java.util.regex.Pattern.compile(
      "(?:然后|不对|错了|改为|不是|等下|呃|那个|再说|接着|再|再把|顺便|同时|还有|设置为|切换到|打开|查看|帮我|把|设为|调到|调成|调为|加热到|加热至|开到|升到|降到|设到|设置成|改到|改成|百分之|"
      + "屏幕|屏幕亮|亮度|音量|灵敏度|灵敏|温度|恒温|喷嘴|喷头|热端|热床|风扇|打印速度|料槽|预热到|切到|开到|调|百分|[仓舱苍沧参餐][温瘟问]|[零〇一二三四五六七八九十百0-9点]|"
      + "(?:^| )(?:then|wait|actually|instead|and|to|turn|set|show|open|the|chamber|temperature|volume|brightness|nozzle|bed|fan|speed|hundred|at))$",
      java.util.regex.Pattern.CASE_INSENSITIVE);
  private static final java.util.regex.Pattern THERMAL = java.util.regex.Pattern.compile(
      "仓|舱|[参苍沧餐][温问瘟]|恒温|加热|喷[头嘴]|热床|热端|风扇|打印|[度温]了?$|chamber|degrees?|heat|nozzle|bed|fans?|print(?:ing)?",
      java.util.regex.Pattern.CASE_INSENSITIVE);

  private static final java.util.regex.Pattern QUICK = java.util.regex.Pattern.compile(
      "主页|回到主页|返回主页|回首页|展开代码|收起代码|(?i:go home|home)");
  static int silenceBudget(String raw) {
    String s = raw.trim();
    if (s.length() == 1 || OPEN_END.matcher(s).find()) return 1580;
    // A temperature followed by a question, a correction or a negation is not a target.
    if (THERMAL.matcher(s).find()) return 1260;
    if (QUICK.matcher(s).matches()) return 560;
    return s.length() >= 8 ? 1040 : 840;
  }

  int quietMs() { return quiet; }

  // A stable partial is only an opportunity to check the read-only grammar.
  // It never authorizes execution, and a trailing noun or an open slot stays open.
  boolean canFinishQuery() {
    return ms >= 760 && ms < MAX_MS && quiet >= 520 && ms - stableSince >= 180 &&
        partial.length() > 1 && !OPEN_END.matcher(partial).find();
  }

  boolean late() {
    return ms >= MAX_MS && (quiet < silenceBudget(partial) || ms - stableSince < 180);
  }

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
