package com.bambulab.p1screen;

public final class VoiceParametersTest {
  private static final VoiceLanguage language = new VoiceLanguage();

  private static void expect(String expected, String... phrases) {
    for (String s : phrases) {
      String actual = language.resolve(s, null, null);
      assert expected.equals(actual) : s + " => " + actual + " (expected " + expected + ")";
    }
  }

  public static void main(String[] args) {
    expect("chamberSet:350", "仓温三十五度", "电脑，仓温 35 度", "把仓温设置为35", "恒温35℃",
        "Set chamber temperature to thirty five degrees", "computer, chamber 35°C", "把仓温保持在三十五度",
        "把仓温加热到35度", "帮我把仓温调为三十五度", "仓温升到35度", "把仓温开到35度", "set chamber target to thirty five");
    expect("chamberSet:355", "仓温35.5度", "请帮我把仓温调到三十五点五度", "set the chamber to thirty-five point five degrees");
    expect("chamberSet:300", "仓温三十五，不对，三十", "仓温 35 度，说错了，改成30度", "仓温35度，不对，仓温30度", "参温三十五度不对三十度", "参问三十五度不对改成三十度");
    expect("chamberSet:550", "仓温五十五度");
    expect("chamber", "仓温35度了吗", "参观三十五度了吗", "参问三十五度了没", "仓温35度了没有", "仓温35度？", "Is the chamber at 35 degrees", "现在仓温是35度吗");
    expect("chamberAfter", "打印结束关闭仓温", "本次打印完成之后自动关掉恒温", "当前任务结束后关闭仓温",
        "打印完了记得把仓温关掉", "stop chamber heating after printing");
    expect("chamberStopIn:30", "三十分钟后关闭恒温", "半个小时后关闭仓温", "stop chamber heating in thirty minutes");
    expect("chamberStopIn:120", "两个小时后关仓温");
    expect("chamberOff", "关闭恒温", "关闭仓温", "关仓温", "turn off the chamber heater");
    expect("chamberTarget", "仓温目标是多少", "what is the chamber target");
    expect("voice", "open voice settings", "Open voice setting", "与音设置");
    expect("volumeLevel:60", "音量六十");
    expect("brightnessLevel:50", "屏幕亮度五十");
    expect("chamberTarget", "恒温设了几度");

    for (String phrase : new String[] {"仓温35度", "关闭恒温", "打印完成关闭仓温", "5分钟后关闭恒温"}) {
      String token = language.resolve(phrase, null, null);
      assert VoiceParameters.physical(token) && VoiceLanguage.executable(token) : phrase;
      assert !VoicePlan.followAllowed(token) && !VoicePlan.allowed(token, true) && !VoicePlan.allowed(token, false);
      for (String vote : new String[] {"veto", "uncertain", "cancel", "lightOn", "phoneSettings"}) {
        assert !VoiceParameters.physical(language.resolve(phrase, vote, null));
      }
    }
    for (String word : new String[]{"chamberSet", "chamberSet:0550", "chamberSet:35", "chamberSet:-35",
        "chamberSet:551", "chamberSet:350.0", "chamberSet:199", "chamberStopIn:0", "chamberStopIn:721",
        "chamberStopIn:030", "chamberSet:350,home", "chamberSet:350\n"}) assert !VoiceLanguage.executable(word);
    for (String utterance : new String[]{"电脑别加热","不要把仓温调到三十五度", "仓温三十五度不对", "仓温35度算了",
        "仓温35度然后40度", "仓温35度不对三十不对四十", "参温三十五度不对不要改成四十度", "参问三十五度不对三十度算了", "仓温35度，不对，热床30度", "仓温35或40度", "关闭仓温吗",
        "三十五度", "仓温三百五十度", "仓温百分之三十五", "仓温35° F", "仓温35华氏度", "chamber 95 Fahrenheit",
        "chamber -35 degrees", "仓温35.55度", "仓温35", "仓温三五度", "仓温设为三十零度", "仓温-35", "仓温+35",
        "仓温3 5度", "35度以后", "仓温35度可以吗", "能不能把仓温调到35度", "我说的是仓温35度", "常温35度",
        "亮度三十五度", "热床三十五度", "喷嘴二百三十五度", "仓温35度然后回家", "这台电脑仓温35度",
        "打开仓温设置", "不要关闭恒温", "0分钟后关仓温", "13小时后关仓温", "半分钟后关仓温", "关仓温吗", "不关仓温"}) {
      String result = language.resolve(utterance, null, null);
      assert !VoiceParameters.physical(result) : utterance + " => " + result;
    }
    for (int n = 0; n <= 700; n++) {
      String value = n / 10 + "." + n % 10;
      String utterance = "仓温" + value + "度";
      String result = language.resolve(utterance, null, null);
      if (n < 200 || n > 550) assert !VoiceParameters.physical(result) : utterance;
      else assert ("chamberSet:" + n).equals(result) : utterance;
      for (String rejected : new String[]{"别" + utterance, utterance + "了吗", utterance + "算了", "如果" + utterance,
          utterance + "或者45度", utterance + "不对", utterance + "不需要", utterance + "？"}) {
        assert !VoiceParameters.physical(language.resolve(rejected, null, null)) : rejected;
      }
    }
  }
}
