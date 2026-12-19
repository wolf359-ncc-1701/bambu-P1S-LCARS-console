package com.bambulab.p1screen;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Only the packaged wake pronunciations are adjustable. The command grammar is separate. */
final class VoiceWake {
  static final int DEFAULT = 70;
  private final String en, zh;

  VoiceWake(InputStream source) throws IOException {
    String computer = null, diannao = null;
    try (BufferedReader in = new BufferedReader(new InputStreamReader(source, StandardCharsets.UTF_8))) {
      String line;
      while ((line = in.readLine()) != null) {
        if (line.endsWith(" @computer")) computer = line.split(" [:@#]", 2)[0];
        if (line.endsWith(" @diannao")) diannao = line.split(" [:@#]", 2)[0];
      }
    }
    if (computer == null || diannao == null) throw new IOException("Missing bilingual wake words");
    en = computer;
    zh = diannao;
  }

  static int clamp(int value) { return Math.max(0, Math.min(100, value)); }

  String keywords(int value) {
    // 50 reproduces the former per-language scores and thresholds. A lower threshold
    // accepts a softer match. Only the longer English phrase needs extra search weight.
    int delta = clamp(value) - 50;
    return String.format(Locale.ROOT, "%s :%.2f #%.3f @computer/%s :1.40 #%.3f @diannao",
        en, 1.20 + delta * .010, .40 - delta * .004, zh, .31 - delta * .003);
  }

  /** Second-order Butterworth high-pass on the wake branch only. Reduces fan rumble
   * without buffering extra frames. At 50% and below the original samples pass through. */
  static final class Filter {
    private final float gain, a1, a2;
    private final float[] frame = new float[VoiceTurn.FRAME];
    private float x1, x2, y1, y2;

    Filter(int percent) {
      int hz = Math.min(265, Math.max(0, (clamp(percent) - 50) * 14));
      double k = Math.tan(Math.PI * hz / VoiceTurn.RATE);
      double g = 1 / (1 + Math.sqrt(2) * k + k * k);
      gain = hz == 0 ? 0 : (float) g;
      a1 = (float) (2 * (k * k - 1) * g);
      a2 = (float) ((1 - Math.sqrt(2) * k + k * k) * g);
    }

    void reset() {
      x1 = x2 = y1 = y2 = 0;
      java.util.Arrays.fill(frame, 0);
    }

    float[] apply(float[] input) {
      if (gain == 0) return input;
      // A longer block occurs only at the five-minute stream rollover.
      float[] out = input.length == frame.length ? frame : new float[input.length];
      for (int i = 0; i < input.length; i++) {
        float x = input[i];
        float y = gain * (x - 2 * x1 + x2) - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = x;
        y2 = y1;
        y1 = y;
        out[i] = y;
      }
      return out;
    }
  }
}
