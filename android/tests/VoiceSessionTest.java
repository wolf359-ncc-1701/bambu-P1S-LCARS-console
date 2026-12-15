package com.bambulab.p1screen;

import java.util.concurrent.atomic.AtomicInteger;

/** No Android or microphone. Reproduce interrupted turns across the UI and JS threads. */
public final class VoiceSessionTest {
  private static void check(boolean ok) { if (!ok) throw new AssertionError(); }

  public static void main(String[] args) throws Exception {
    VoiceSession s = new VoiceSession();
    check(!s.visible());
    s.resume();
    int first = s.issue("home", 100);
    check(!s.claim(first, "lightOff", 105));
    check(!s.claim(first + 1, "home", 105));
    check(s.claim(first, "home", 115));
    check(!s.claim(first, "home", 120));
    check(s.finish(first, 125).equals("home"));
    check(s.finish(first, 126) == null);

    int old = s.issue("lightOn", 200);
    s.revoke(); // stop notification or page unload
    check(!s.claim(old, "lightOn", 205));
    int recent = s.issue("lightOff", 300);
    check(s.finish(old, 305) == null && s.pending());
    check(!s.claim(old, "lightOn", 305));
    check(s.claim(recent, "lightOff", 306));
    s.pause(false);
    s.resume();
    check(s.finish(recent, 310) == null);
    check(s.finish(s.issue("camera", 400), 450) == null); // never claimed

    int delayed = s.issue("lightOn", 1000);
    check(!s.claim(delayed, "lightOn", 3200));
    check(s.finish(delayed, 3300) == null);
    int slow = s.issue("volumeUp", 5000);
    check(s.claim(slow, "volumeUp", 7199));
    check(s.finish(slow, 7200) == null);

    int interrupted = s.issue("home", 8000);
    s.pause(true); // the console itself has gone idle
    check(s.visible() && !s.claim(interrupted, "home", 8001));
    check(s.issue("lightOn", 8002) == 0);
    check(!s.leaveStandby(false) && s.visible());
    s.resume(); // normal voice or tap wake-up
    check(!s.leaveStandby(true) && s.visible());
    s.pause(true);
    check(s.leaveStandby(true) && !s.visible()); // another app took over
    check(!s.leaveStandby(true));
    check(s.issue("home", 9000) == 0);

    s.resume();
    int id = s.issue("battery", 10000);
    AtomicInteger wins = new AtomicInteger();
    Runnable tryClaim = () -> { if (s.claim(id, "battery", 10005)) wins.incrementAndGet(); };
    Thread a = new Thread(tryClaim), b = new Thread(tryClaim);
    a.start(); b.start();
    a.join(); b.join();
    check(wins.get() == 1 && "battery".equals(s.finish(id, 10010)));
    System.out.println("VoiceSession OK");
  }
}
