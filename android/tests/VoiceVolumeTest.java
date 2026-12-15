package com.bambulab.p1screen;

public final class VoiceVolumeTest {
  private static void eq(int expected, int actual) {
    if (expected != actual) throw new AssertionError("expected " + expected + ", got " + actual);
  }

  public static void main(String[] args) {
    for (int pct = 0; pct <= 100; pct++) {
      eq(pct, VoiceVolume.parse("volumeLevel:" + pct));
      for (int steps : new int[]{1, 7, 15, 30, 100}) {
        eq((pct * steps + 50) / 100, VoiceVolume.step(pct, steps));
      }
    }
    for (String token : new String[]{"volumeLevel:", "volumeLevel:070", "volumeLevel:1.0", "volumeLevel:101",
        "volumeLevel:0xff", "volumeLevel:-2", "volumeLevel:35\n", "brightnessLevel:10", "mute"}) {
      eq(-1, VoiceVolume.parse(token));
    }
    eq(-1, VoiceVolume.step(-1, 15));
    eq(-1, VoiceVolume.step(101, 15));
    eq(-1, VoiceVolume.step(50, 0));
    VoiceVolume last = new VoiceVolume();
    last.remember(7, 5, 15, 100);
    eq(7, last.undo(5, 15, 30100));
    eq(-1, last.undo(5, 15, 30100));
    last.remember(7, 5, 15, 100);
    eq(-1, last.undo(5, 15, 30101));
    last.remember(7, 5, 15, 100);
    eq(-1, last.undo(4, 15, 200));
    eq(-1, last.undo(5, 15, 210));
    last.remember(7, 5, 15, 100);
    eq(-1, last.undo(5, 30, 201));
    last.remember(0, 5, 15, 100);
    last.clear();
    eq(-1, last.undo(5, 15, 202));
    System.out.println("VoiceVolume PASS");
  }
}
