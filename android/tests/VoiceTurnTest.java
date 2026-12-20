package com.bambulab.p1screen;

import java.util.Arrays;

/** Plain JVM regression tests. No Android, audio device or external libraries required. */
public final class VoiceTurnTest {
  private static final float[] FRAME = new float[VoiceTurn.FRAME];

  private static void equal(Object expected, Object actual) {
    if (!java.util.Objects.equals(expected, actual)) {
      throw new AssertionError("expected " + expected + ", got " + actual);
    }
  }

  private static String advance(VoiceTurn turn, int millis, float rms) {
    Arrays.fill(FRAME, rms);
    for (int t = 0; t < millis; t += 20) {
      turn.observe(FRAME);
      String result = turn.decision();
      if (result != null) return result;
    }
    return null;
  }

  public static void main(String[] args) {
    equal(0, VoiceTurn.wakeSamples("ignore"));
    equal(0, VoiceTurn.wakeSamples(""));
    equal(7360, VoiceTurn.wakeSamples("computer"));
    equal(4160, VoiceTurn.wakeSamples("diannao"));
    equal(3200, VoiceTurn.wakeSamples("diannao") - VoiceTurn.SHIFT);
    VoiceTurn v = new VoiceTurn();
    for (int i = 1; i <= 40; i++) {
      Arrays.fill(FRAME, (float)i);
      v.remember(FRAME);
    }
    float[] tail = v.begin();
    equal(10240, tail.length);
    equal(6400, VoiceTurn.wakeSamples("computer") - VoiceTurn.SHIFT);
    equal(9f, tail[0]);
    equal(40f, tail[tail.length - 1]);
    equal(0f, v.begin()[0]);
    VoiceTurn.Onset onset = new VoiceTurn.Onset();
    for (boolean chinese : new boolean[]{true, false}) {
      for (int quiet : new int[]{80, 100, 200}) {
        onset.start(tail, chinese);
        int n = (quiet >= 100 ? (chinese ? 4 : 8) : (chinese ? 23 : 32));
        for (int i = 1; i <= 10; ++i) {
          Arrays.fill(FRAME, -i);
          float[] input = onset.accept(FRAME, quiet);
          if (i < 10) { equal(null, input); continue; }
          equal((10 + n) * VoiceTurn.FRAME, input.length);
          equal(41f - n, input[0]);
          for (int j = 0; j < 10; j++) equal(-1f - j, input[(n + j) * VoiceTurn.FRAME]);
        }
        assert onset.accept(FRAME, quiet) == FRAME;
      }
    }
    onset.start(tail, true);
    onset.clear();
    assert onset.accept(FRAME, 0) == FRAME;
    equal(null, advance(v, 5980, 0f));
    equal("timeout", advance(v, 20, 0f));
    v.begin();
    equal(null, advance(v, 5600, 0f));
    equal(null, advance(v, 1100, .12f));
    v.hit("camera", 1);
    equal(null, advance(v, 100, 0f));
    equal("camera", advance(v, 20, 0f));

    v.begin();
    equal(null, advance(v, 500, .11f));
    equal(null, advance(v, 200, 0f));
    v.hit("volumeDown", 1);
    v.hit("volumeDown", 2);
    equal("volumeDown", v.decision());
    v.begin();
    v.hit("lightOn", 1);
    v.hit("lightOff", 2);
    equal("cancel", v.decision());
    v.begin();
    v.hit("veto", 1);
    v.hit("lightOn", 2);
    equal("cancel", v.decision());
    v.begin();
    v.hit("lightOn", 1);
    equal("cancel", advance(v, 140, .12f));
    v.begin();
    v.hit("lightOff", 2);
    v.hit("lightOff", 2);
    equal("cancel", advance(v, 240, 0f));
    v.begin();
    v.hit("lightOn", 1);
    equal(null, advance(v, 140, 0f));
    v.hit("lightOn", 2);
    equal(null, v.decision());
    equal("lightOn", advance(v, 100, 0f));
    v.begin();
    equal(null, advance(v, 320, 0f));
    v.hit("lightOn", 2);
    equal(null, advance(v, 60, 0f));
    v.hit("lightOn", 1);
    equal(null, v.decision());
    equal("cancel", advance(v, 80, .09f));
    v.begin();
    v.hit("cancel", 1);
    equal("cancel", v.decision());
    // A chime followed by a long wait is fine. An unmatched prefix is not.
    v.begin();
    advance(v, 520, .1f);
    advance(v, 2900, 0f);
    advance(v, 700, .1f);
    v.hit("lightOff", 1, 3420);
    v.hit("lightOff", 2, 3460);
    equal("lightOff", advance(v, 240, 0f));
    v.begin();
    advance(v, 540, 0f);
    advance(v, 300, .1f);
    advance(v, 800, 0f);
    v.hit("lightOn", 1, 800);
    v.hit("lightOn", 2, 820);
    equal("cancel", v.decision());
    v.begin();
    advance(v, 600, 0f);
    v.hit("dimmer", 2);
    equal(null, advance(v, 100, 0f));
    v.hit("volumeUp", 1);
    equal("cancel", v.decision());
    v.begin();
    advance(v, 600, 0f);
    v.hit("dimmer", 2);
    equal("dimmer", advance(v, 120, 0f));
    // A single offset heard "sound settings" in 电脑 + Chamber temperature.
    // Leaving LCARS would pause the microphone. Two hits on one stream are not a vote.
    for (String action : new String[]{"phoneSettings", "wifiSettings", "bluetoothSettings",
        "volumeSettings", "displaySettings", "batterySettings", "clockApp", "calculator", "phoneCamera"}) {
      v.begin();
      advance(v, 600, 0f);
      v.hit(action, 2);
      equal(null, v.decision());
      v.hit(action, 2);
      equal("cancel", advance(v, 240, 0f));
      v.begin();
      advance(v, 600, 0f);
      v.hit(action, 2);
      equal(null, advance(v, 160, 0f));
      v.hit(action, 1);
      equal(action, v.decision());
    }
    v.begin();
    advance(v, 600, 0f);
    v.hit("volumeSettings", 2);
    v.hit("chamber", 1);
    equal("cancel", v.decision());
    v.begin();
    advance(v, 600, 0f);
    v.hit("voice", 1);
    equal("voice", v.decision());
    v.begin();
    equal(null, advance(v, VoiceTurn.MAX_MS - 20, .12f));
    equal("timeout", advance(v, 20, .12f));

    // Continuous fan noise should not keep the command window open forever.
    Arrays.fill(FRAME, .009f);
    for (int i = 0; i < 700; i++) v.remember(FRAME);
    v.begin();
    equal("timeout", advance(v, 6000, .009f));
    v.begin();
    equal(null, advance(v, 1700, .009f));
    equal(null, advance(v, 650, .09f));
    v.hit("history", 1);
    equal("history", advance(v, 120, .009f));
    System.out.println("VoiceTurn PASS");
  }
}
