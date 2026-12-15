package com.bambulab.p1screen;

/** Host JVM regression tests. No application, Android device or root access required. */
public final class ChargePolicyTest {
  public static void main(String[] args) {
    assert ChargePolicy.validRange(10, 30);
    assert ChargePolicy.validRange(80, 100);
    assert !ChargePolicy.validRange(9, 70);
    assert !ChargePolicy.validRange(40, 49);
    assert !ChargePolicy.validRange(40, 101);
    assert ChargePolicy.percent(7, 10) == 70;
    assert ChargePolicy.percent(0, 0) == -1;
    assert ChargePolicy.percent(101, 100) == -1;
    assert ChargePolicy.percent(-1, 100) == -1;

    // The G7 stops reporting USB power as soon as the charge input is disabled.
    int[] levels = {68, 69, 70, 69, 70, 68, 41, 40, 41, 69, 70};
    boolean[] expected = {false, false, true, true, true, true, true, false, false, false, true};
    boolean paused = false;
    for (int i = 0; i < levels.length; i++) {
      paused = ChargePolicy.shouldPause(levels[i], !paused, paused, 40, 70);
      assert paused == expected[i] : "step " + i;
    }
    for (int percent = 0; percent <= 100; percent++) {
      assert !ChargePolicy.shouldPause(percent, false, false, 40, 70);
      assert ChargePolicy.shouldPause(percent, true, false, 40, 70) == (percent >= 70);
      assert ChargePolicy.shouldPause(percent, false, true, 40, 70) == (percent > 40);
      assert ChargePolicy.shouldPause(percent, true, true, 40, 70) == (percent > 40);
    }
    assert !ChargePolicy.shouldPause(-1, true, true, 40, 70);
    assert !ChargePolicy.shouldPause(80, true, true, 40, 41);
    assert ChargePolicy.milliamps(Integer.MIN_VALUE) == null;
    assert ChargePolicy.milliamps(Integer.MAX_VALUE) == null;
    assert ChargePolicy.milliamps(-274200) == -274;
    assert ChargePolicy.milliamps(662000) == 662;
    assert ChargePolicy.pauseState(true, -250, 1000).equals("paused");
    assert ChargePolicy.pauseState(true, 0, 1000).equals("paused");
    assert ChargePolicy.pauseState(true, null, 1000).equals("limited");
    assert ChargePolicy.pauseState(false, -250, 1000).equals("verifying");
    assert ChargePolicy.pauseState(false, -250, 20000).equals("unconfirmed");
    assert ChargePolicy.pauseState(true, 250, 21000).equals("unconfirmed");
  }
}
