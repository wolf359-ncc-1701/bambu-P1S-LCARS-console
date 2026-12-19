package com.bambulab.p1screen;

public final class VoiceSequenceTest {
  private static void yes(boolean test) { if (!test) throw new AssertionError(); }
  public static void main(String[] args) {
    VoiceSequence s = new VoiceSequence();
    yes(!s.approve(10) && !s.propose(new String[]{"home", "phoneCamera"}, 100));
    yes(s.current(101) == null && s.step() == 0);
    String[] plan = {"historyDay", "chartIn"};
    yes(s.propose(plan, 100));
    plan[0] = "micOff";
    s.review()[0] = "lightOn";
    yes(s.current(1000) == null && !s.advance() && s.remote() && s.count() == 2);
    int old = s.reviewId();
    yes(!s.approve(1000) && !s.displayed(old, 9100) && !s.approve(9100));
    yes(s.propose(new String[]{"historyDay", "chartIn"}, 200));
    yes(!s.displayed(old, 240) && !s.approve(250));
    yes(s.displayed(s.reviewId(), 260) && !s.displayed(s.reviewId(), 270) && s.current(280) == null);
    yes(s.approve(5000) && !s.approve(5001));
    yes("historyDay".equals(s.current(5100)) && s.advance() && s.step() == 2);
    yes("chartIn".equals(s.current(5200)) && !s.advance());
    yes(s.current(12500) == null);
    s.clear();
    yes(!s.remote() && s.current(6000) == null);
    yes(s.local("files,pick:2", true, 100));
    yes("files".equals(s.current(101)));
    yes(s.advance() && "pick:2".equals(s.current(103)));
    yes(!s.local("phoneCamera", true, 100));
    yes(!s.local("voice,lightOff", false, 100));
    yes(!s.local("home,settings,voice,files", false, 100));
    yes(!s.local("files,", false, 100));
    yes(!s.local("showNumbers,pick:2", false, 100));
    yes(s.local("phoneCamera", false, 100));
    for (String invalid : new String[]{"unknown", "cancel", "reboot", "wakeLevel:101", "pick:0", "volumeLevel", "lightOff:5"}) {
      yes(!s.local(invalid, false, 100) && s.current(101) == null);
    }
    s.clear();
    yes(s.current(101) == null && !s.advance());
    System.out.println("VoiceSequence PASS");
  }
}
