package com.bambulab.p1screen;

import java.util.Arrays;
import java.util.Objects;

/** Speech endpoint and authorization properties, tested without a microphone. */
public final class VoiceEndpointTest {
  private static final float[] samples = new float[VoiceTurn.FRAME];

  private static void feed(VoiceTurn t, int ms, float amplitude) {
    Arrays.fill(samples, amplitude);
    for (int elapsed = 0; elapsed < ms; elapsed += 20) {
      t.observe(samples);
      t.collectVote();
    }
  }

  private static void eq(Object expected, Object actual) {
    if (!Objects.equals(expected, actual)) throw new AssertionError("expected " + expected + ", got " + actual);
  }

  public static void main(String[] args) {
    VoiceTurn t = new VoiceTurn();
    t.begin();
    feed(t, 360, .2f); // activation cue
    eq(12, t.level());
    feed(t, 5600, 0);
    eq(false, t.endOfSpeech(false, false));
    eq(0, t.level());
    feed(t, 40, 0);
    eq(true, t.endOfSpeech(false, false));

    t.begin();
    feed(t, 1400, 0);
    feed(t, 600, .1f);
    t.hit("lightOn", 1);
    t.hit("lightOn", 2);
    feed(t, 260, 0);
    eq("lightOn", t.vote());
    eq("lightOn", t.agreement());
    eq(false, t.endOfSpeech(true, false));
    feed(t, 120, 0);
    eq(false, t.endOfSpeech(true, false));
    feed(t, 460, 0);
    eq(true, t.endOfSpeech(true, false));
    feed(t, 280, .09f);
    eq(null, t.vote()); // a later clause invalidates a lamp prefix
    eq(null, t.agreement());
    eq(false, t.endOfSpeech(true, false));

    t.begin();
    feed(t, 880, .09f);
    t.hit("phoneSettings", 1);
    feed(t, 400, 0);
    eq(null, t.vote());
    t.hit("veto", 1);
    eq("uncertain", t.vote());
    t.hit("veto", 2);
    eq("veto", t.vote());
    eq(null, t.agreement());

    t.begin();
    feed(t, 880, .09f);
    t.hit("remaining", 1);
    feed(t, 200, 0);
    eq(null, t.agreement());
    t.hit("remaining", 2);
    eq("remaining", t.agreement());
    eq(false, t.endOfSpeech(true, false, "帮我看看过去六个小时的仓温"));
    feed(t, 180, 0);
    eq(false, t.endOfSpeech(true, false, "第二个"));
    eq(false, t.endOfSpeech(true, false, "打开文件然后"));
    eq(false, t.endOfSpeech(true, false, "帮我看看过去六个小时的仓温"));
    eq(false, t.endOfSpeech(true, false, "SHOW ME THE TEMPERATURE AND"));
    eq(true, t.endOfSpeech(true, true, "SHOW ME THE TEMPERATURE AND"));
    feed(t, 720, 0);
    eq(false, t.endOfSpeech(true, false, "帮我看看过去六个小时的仓温"));
    feed(t, 480, 0);
    eq(true, t.endOfSpeech(true, false, "帮我看看过去六个小时的仓温"));
    for (String fragment : new String[]{"仓温","参","仓","参问","调到","音量","把屏幕亮","亮度调","百分","百分之","打开历史然后","chamber temperature","SET TO"}) {
      VoiceTurn q = new VoiceTurn();
      q.begin();
      feed(q, 960, .12f);
      eq(false, q.endOfSpeech(true, false, fragment));
      feed(q, 1120, 0);
      eq(false, q.endOfSpeech(true, false, fragment));
      feed(q, 520, .08f);
      eq(false, q.endOfSpeech(true, false, fragment + "三十五度"));
      feed(q, 880, 0);
      eq(false, q.endOfSpeech(true, false, fragment + "三十五度"));
      feed(q, 400, 0);
      eq(true, q.endOfSpeech(true, false, fragment + "三十五度"));
    }
    eq(null, t.vote()); // ordinary action is a hint, not an authorization
    t.hit("veto", 2);
    eq(null, t.agreement());

    t.begin();
    feed(t, VoiceTurn.MAX_MS, .14f);
    eq(true, t.endOfSpeech(true, false));
    eq(true, t.late());
    t.begin();
    feed(t, 560, .12f);
    feed(t, 380, 0);
    eq(true, t.endOfSpeech(true, true));
    eq(false, t.late());
    eq(null, t.vote());
    System.out.println("VoiceEndpoint PASS");
  }
}
