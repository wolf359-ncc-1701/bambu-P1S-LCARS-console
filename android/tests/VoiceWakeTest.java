package com.bambulab.p1screen;

import java.io.FileInputStream;
import java.util.Locale;

public final class VoiceWakeTest {
  public static void main(String[] args) throws Exception {
    // Parse the actual APK grammar, including its explicit Mandarin threshold.
    VoiceWake wake = new VoiceWake(new FileInputStream("android/app/src/main/assets/voice/wake.txt"));
    Locale.setDefault(Locale.GERMANY);
    assert wake.keywords(50).equals(
        "K AH0 M P Y UW1 T ER0 :1.20 #0.400 @computer/d iàn n ǎo :1.40 #0.310 @diannao");
    assert wake.keywords(VoiceWake.DEFAULT).equals(
        "K AH0 M P Y UW1 T ER0 :1.40 #0.320 @computer/d iàn n ǎo :1.40 #0.250 @diannao");
    assert wake.keywords(-1).equals(wake.keywords(0));
    assert wake.keywords(101).equals(wake.keywords(100));
    float[] samples = new float[VoiceTurn.FRAME];
    java.util.Arrays.fill(samples, .2f);
    assert new VoiceWake.Filter(50).apply(samples) == samples;
    VoiceWake.Filter filter = new VoiceWake.Filter(70);
    float[] filtered = filter.apply(samples);
    float start = filtered[0];
    assert start > .1f && Math.abs(filtered[filtered.length - 1]) < .0001f;
    assert filter.apply(samples) == filtered && Math.abs(filtered[0]) < .0001f;
    for (float x : samples) assert x == .2f; // wake history/command replay stays raw
    filter.reset();
    assert filter.apply(samples)[0] == start;
    assert filter.apply(new float[VoiceTurn.HISTORY_SAMPLES]).length == VoiceTurn.HISTORY_SAMPLES;
    float en = 1, zh = 1;
    for (int pct = 0; pct <= 100; pct++) {
      String[] fields = wake.keywords(pct).split("#");
      assert fields.length == 3;
      float nextEn = Float.parseFloat(fields[1].split(" ")[0]);
      float nextZh = Float.parseFloat(fields[2].split(" ")[0]);
      assert nextEn > 0 && nextEn < en;
      assert nextZh > 0 && nextZh < zh;
      en = nextEn;
      zh = nextZh;
    }
  }
}
