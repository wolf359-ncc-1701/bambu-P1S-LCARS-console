package com.bambulab.p1screen;

public final class VoiceSequenceTest {
  private static void yes(boolean test) { if (!test) throw new AssertionError(); }
  public static void main(String[] args) {
    VoiceSequence s = new VoiceSequence();
    yes(!s.fromModel(new String[]{"home", "phoneCamera"}, 100));
    yes(s.current(101) == null && s.step() == 0);
    String[] plan = {"historyDay", "chartIn"};
    yes(s.fromModel(plan, 100));
    plan[0] = "micOff";
    s.steps()[0] = "lightOn";
    yes(s.remote() && s.count() == 2 && s.step() == 1);
    yes("historyDay".equals(s.current(101)) && s.advance() && s.step() == 2);
    yes("chartIn".equals(s.current(102)) && !s.advance());
    yes(s.current(7600) == null);
    s.clear();
    yes(!s.remote() && s.current(6000) == null);
    yes(s.local("findFile:风扇支架", false, 100));
    yes(!s.local("findFile:duct,home", false, 100));
    yes(!s.local("findFile:../a", false, 100));
    yes(!s.fromModel(new String[]{"findFile:duct"}, 100));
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
