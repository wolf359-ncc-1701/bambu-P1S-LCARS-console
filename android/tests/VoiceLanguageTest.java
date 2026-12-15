package com.bambulab.p1screen;

/** Run with javac and java, like VoiceTurnTest. No Android or JSON runtime. */
public final class VoiceLanguageTest {
  private static void check(String expected, String text, String actual) {
    if (!expected.equals(actual)) {
      throw new AssertionError(text + " expected " + expected + ", got " + actual);
    }
  }

  private static void blocked(String text, String actual) {
    if (!"unknown".equals(actual) && !"cancel".equals(actual)) {
      throw new AssertionError(text + " unexpectedly resolved to " + actual);
    }
  }

  private static void expect(VoiceLanguage language, String id, String... phrases) {
    for (String text : phrases) check(id, text, language.resolve(text, null, null));
  }

  private static void catalog(VoiceLanguage language) {
    language.add("progress", "打印进度");
    language.add("progress", "Print progress");
    language.add("progress", "Print progress");
    language.add("home", "回到主页");
    language.add("camera", "打开摄像头");
    language.add("battery", "手机电量");
    language.add("filament", "查看耗材");
    language.add("history", "仓温历史");
    language.add("history", "历史曲线");
    language.add("brighter", "调亮屏幕");
    language.add("volumeUp", "调高音量");
    language.add("micOff", "关闭麦克风");
    language.add("unmute", "取消静音");
    language.add("cuesOff", "取消提示音");
    language.add("replyOff", "取消语音回复");
    language.add("cancel", "取消指令");
    language.add("brightnessLevel", "亮度调到三成");
    language.add("volumeLevel", "Set volume to forty percent");
    language.add("voice", "列出本机语音词表");
    expect(language, "progress", "打 印 进 度。", " COMPUTER, print   PROGRESS! ");
    expect(language, "voice", "列出本机语音词表");
    expect(language, "history", "参温历史", "舱温历史");
    expect(language, "brighter", "调量屏幕");
    expect(language, "unmute", "取消静音");
    expect(language, "cuesOff", "取消提示音");
    expect(language, "replyOff", "取消语音回复");
    expect(language, "cancel", "取消指令", "算了", "别调亮屏幕", "Don't make it brighter");
    check("unknown", "null", language.resolve(null, "home", "volumeUp"));
    check("unknown", "blank", language.resolve("  。  ", "volumeUp", "volumeUp"));
    blocked("veto", language.resolve("打印进度", "cancel", null));
    blocked("disagreement", language.resolve("调高音量", "brighter", null));
    language.add("runShell", "执行指定动作");
    language.add("volumeLevel:200", "任意音量");
    language.add("volumeLevel", "非法音量");
    language.add("home", "同名请求");
    language.add("camera", "同名请求");
    language.add("home", "同名请求");
    language.add(null, "no key");
    language.add("home", null);
    for (String text : new String[]{"执行指定动作", "任意音量", "非法音量", "同名请求", "no key"}) {
      blocked(text, language.resolve(text, null, null));
      blocked(text, language.resolve(text, "runShell", null));
    }
  }

  private static void guarded(VoiceLanguage language) {
    String[][] pairs = {
        {"lightOn", "打开仓灯"}, {"lightOff", "Lights off"}, {"phoneSettings", "手机设置"},
        {"wifiSettings", "网络设置"}, {"bluetoothSettings", "蓝牙设置"}, {"volumeSettings", "声音设置"},
        {"displaySettings", "屏幕设置"}, {"batterySettings", "电池用量"}, {"clockApp", "打开时钟"},
        {"calculator", "Open calculator"}, {"phoneCamera", "手机相机"}
    };
    for (String[] pair : pairs) {
      String key = pair[0], phrase = pair[1];
      language.add(key, phrase);
      check(key, phrase, language.resolve(phrase, key, null));
      for (String other : new String[]{null, "", "cancel", "home", "veto"}) {
        blocked(phrase, language.resolve(phrase, other, key));
      }
      for (String text : new String[]{"", null, "不要" + phrase, "请别" + phrase, "NOT " + phrase,
          phrase + "算了", phrase + "在哪里", phrase + "然后回到主页", "打印进度不对是" + phrase}) {
        blocked(text, language.resolve(text, key, key));
      }
    }
    blocked("门灯", language.resolve("打开门灯", "lightOn", null));
    blocked("conflicting lamps", language.resolve("打开仓灯", "lightOff", null));
  }

  private static void levels(VoiceLanguage language) {
    expect(language, "brightnessLevel:35", "帮我把屏幕亮度调到百分之三十五", "亮度设成３５％",
        "Set the brightness to thirty-five percent", "brightness to 35 %");
    expect(language, "brightnessLevel:30", "亮度调到三成", "屏幕调到三十", "亮度到百分之三十");
    expect(language, "volumeLevel:4", "音量调成百分之四", "音量调成4%");
    expect(language, "volumeLevel:40", "Set volume to forty percent", "把媒体音量调成四成");
    expect(language, "volumeLevel:10", "音量调到十", "声音开到百分之十");
    expect(language, "volumeLevel:0", "音量设为零", "set the volume to zero percent");
    expect(language, "brightnessLevel:100", "亮度调到十成", "亮度设置为百分之一百", "亮度到百分之百",
        "set screen brightness to one hundred percent");
    for (int n = 0; n <= 100; n++) {
      String text = "set the volume to " + n + " percent";
      check("volumeLevel:" + n, text, language.resolve(text, "volumeLevel", null));
    }
    for (String text : new String[]{"亮度调到负十", "亮度调到-10%", "音量调到101", "屏幕调到一百零五",
        "音量十一成", "亮度百分之三成", "音量调到三十十", "亮度调到百分之", "亮度调到一二",
        "音量调成四", "把亮度设成八", "声音调成三", "亮度调成五或六成",
        "亮度调到0.5", "音量调到3，5", "屏幕调到.5", "音量调到35度", "亮度调到35%音量20%", "调到50",
        "set volume to .5 percent", "set volume to twenty, five percent",
        "set volume to -1", "set volume to one hundred and one", "set volume to twenty ten",
        "set volume to ten and brightness to fifty", "set brightness to 25.0 percent"}) {
      blocked(text, language.resolve(text, null, null));
    }
  }

  private static void followUps(VoiceLanguage language) {
    expect(language, "choiceUp", "再大一点", "调高一点", "a little higher");
    expect(language, "choiceDown", "低一点", "再小点", "turn it down");
    expect(language, "choiceLeft", "还剩多少", "how much is left");
    check("brighter", "大一点", language.resolve("大一点", null, "brightnessLevel:35"));
    check("dimmer", "低一点", language.resolve("低一点", null, "fullBright"));
    check("volumeUp", "higher", language.resolve("higher", null, "volumeDown"));
    check("volumeDown", "低一点", language.resolve("低一点", null, "volumeLevel:100"));
    check("volumeLevel:25", "调到", language.resolve("再调到百分之二十五", null, "volumeUp"));
    check("choiceUp", "unrelated", language.resolve("大一点", null, "camera"));
    check("choiceDown", "bad context", language.resolve("低一点", null, "volumeLevel:101"));
    check("choiceDown", "bad context", language.resolve("低一点", null, "brightnessLevel:3:5"));
    String[][] choices = {{"choiceUp", "brighter", "volumeUp"}, {"choiceDown", "dimmer", "volumeDown"},
        {"choiceLeft", "remaining", "progress"}};
    for (String[] choice : choices) {
      String key = choice[0];
      boolean left = "choiceLeft".equals(key);
      for (String t : new String[]{"第一个", "第一项", "1", "the first one", "one", "option 1",
          left ? "剩余时间" : "亮度", left ? "time left" : "screen brightness",
          left ? "我选剩余时间" : "选屏幕亮度"}) {
        check(choice[1], key + " " + t, language.choose(key, t));
      }
      for (String t : new String[]{"第二个", "选第二项", "二", "second", "two", "the second one",
          left ? "打印进度" : "音量", left ? "print progress" : "volume",
          left ? "the print progress" : "I choose volume"}) {
        check(choice[2], key + " " + t, language.choose(key, t));
      }
      for (String t : new String[]{null, "", "不要第一个", "第一或第二", "一百", "第三个", "十一个",
          "我没说第二个", "亮度和音量", "第一个音量", "剩余时间还是打印进度", "not the second",
          "first and second", "second or first", "twenty one", "two one", "2 one", "one one",
          left ? "volume" : "progress"}) {
        blocked(t, language.choose(key, t));
      }
    }
    blocked("unknown key", language.choose("lightOn", "第一个"));
    blocked("null key", language.choose(null, "second"));
  }

  private static void natural(VoiceLanguage language) {
    expect(language, "remaining", "帮我看一下这单还得多久才好", "还要多长时间才能打印完啊", "这单还有多久",
        "How much time do we have left?", "how long until the print is finished");
    expect(language, "progress", "现在已经打了百分之多少", "帮我看下打印得怎么样了", "Show me the print progress");
    expect(language, "eta", "大概什么时候能打完", "这次几点能好", "When will the print finish?");
    expect(language, "layer", "现在已经打印到第几层了", "打印到哪一层了", "打到哪层了", "which layer are we on");
    expect(language, "remainingLayers", "还有多少层没打", "how many layers are left");
    expect(language, "chamber", "舱温", "仓里面现在有多少度", "箱子里热不热");
    expect(language, "historyHour", "最近一个小时的舱温怎么样", "电脑，一小时仓温", "Computer, 1小时舱温");
    expect(language, "historySix", "电脑，六小时仓温");
    expect(language, "historyWeek", "电脑，七天仓温", "这周参问波动大马");
    expect(language, "home", "接回主屏幕");
    for (String s : new String[]{"电脑，音量调到3，5", "电脑，亮度调到一，二", "电脑.5小时仓温"}) {
      blocked(s, language.resolve(s, null, null));
    }
    expect(language, "historySix", "过去六个小时的温度变化");
    expect(language, "historyDay", "调出过去一天的仓温曲线", "show me the chamber history for the last 24 hours");
    expect(language, "historyWeek", "这周仓温波动大吗");
    expect(language, "thermalReport", "给我看看各个温度", "温度怎么样了", "现在温度怎么样");
    expect(language, "history", "请调出仓温曲线");
    expect(language, "batteryTemp", "手机电池热不热", "what is the battery temperature");
    expect(language, "bed", "how hot is the bed", "帮我查一下热床的温度");
    expect(language, "temperature", "喷嘴温度是多少", "what's the nozzle temperature");
    expect(language, "battery", "手机还有多少电", "how much battery is left");
    expect(language, "camera", "能不能让我看看里面", "让我看看它打得怎么样", "把摄像头给我打开");
    expect(language, "cameraClose", "帮我把画面收起来");
    expect(language, "brighter", "屏幕太暗了", "太暗了我看不清楚", "请把屏幕稍微调亮一些", "the screen is too dark");
    expect(language, "dimmer", "这个屏幕太刺眼了", "the screen is too bright");
    expect(language, "volumeUp", "声音小了点我听不清", "I can barely hear you", "请调高一点音量");
    expect(language, "volumeDown", "声音有点大", "把声音调低一些", "turn the volume down a little",
        "turn the volume down");
    expect(language, "briefing", "来个简报", "给我一份舰桥简报", "Give me a status report");
    expect(language, "undo", "撤销刚才的调整");
  }

  private static void recognitionVariants(VoiceLanguage language) {
    expect(language, "history", "请调出参瘟曲线", "我想看看舱温的历史变化");
    expect(language, "historyHour", "过去一个小时的苍温历史");
    expect(language, "historyWeek", "这周参瘟波动大吗");
    expect(language, "camera", "让我看看他打的怎么样");
    expect(language, "briefing", "来一份剑桥简报");
    expect(language, "bed", "这床现在有多少度");
    expect(language, "dimmer", "稍微按一点吧", "屏幕按一点");
    expect(language, "brightnessLevel:70", "亮度射程七成", "把屏幕掉到七十");
    expect(language, "nightWatch", "进入夜间职手", "切换到夜间指手");
    expect(language, "live", "切换城实时画面");
    expect(language, "progress", "大到哪儿了");
    for (String t : new String[]{"稍微一点", "按下按钮", "手机掉到四十五", "调量仓灯",
        "参瘟提高一点", "别把屏幕掉到四十五", "不要稍微按一点", "不要打开舱灯", "把音量调成时"}) {
      blocked(t, language.resolve(t, null, "brighter"));
    }
  }

  private static void corrections(VoiceLanguage language) {
    expect(language, "battery", "查看耗材，不对，是看手机电量");
    expect(language, "filament", "看电量算了看看耗材");
    expect(language, "brighter", "把音量调高不对是亮度");
    expect(language, "brightnessLevel:65", "把屏幕调到三十，不对，六十五", "屏幕调到三十不对是百分之六十五");
    expect(language, "volumeLevel:50", "音量调到三成，不对，是五成", "set the volume to thirty percent, I mean fifty percent");
    expect(language, "home", "打开摄像头不对回到主页");
    expect(language, "history", "我想看仓温不是是历史曲线");
    expect(language, "volumeDown", "Make it dimmer, I mean volume");
    expect(language, "battery", "看看耗材部队是看电量");
    expect(language, "home", "打开摄像头不队回到主页");
    expect(language, "brighter", "调高音量不对是量度");
    expect(language, "filament", "看电两算了看砍耗材");
    for (String t : new String[]{"不要调高音量", "不要取消静音", "别帮我调亮屏幕", "不用回到主页",
        "我没让你关仓灯", "不对调高音量", "调高音量不对不要调亮屏幕", "不要调高音量不对是亮度",
        "打开摄像头算了", "把亮度降低不对是加热", "启动加热不对调高音量", "停止打印算了回到主页",
        "查看耗材部队是调高音量", "打开摄像头部队关闭麦克风", "暂停打印不队看电量",
        "屏幕调到三十不对是负五", "音量调到三成不对是百分之一百零五", "音量调到三成算了五成",
        "亮度调到三十不对是.5", "音量设成五成不对.7", "set volume to twenty percent, I mean .5",
        "set volume to ten percent, I mean minus five percent", "亮度调到四十不对是音量和亮度",
        "打开仓灯部队看电量", "别看耗材部队是看电量", "打开摄像头不队是打开仓灯",
        "里面", "他打得怎么样", "把屏幕调大一点", "把屏幕调小一点", "画面太暗了",
        "别看耗材算了看看手机电量", "查看耗材不对看手机电量不对看仓温", "把声音和亮度都调低",
        "风扇调大一点", "把画面放大一点", "门灯打开一下", "关闭报警", "关闭热床", "把仓温提高一点",
        "我们在讨论屏幕亮度", "明天几点能打车", "电脑卡了", "打印进度和剩余时间", "我看不清打印进度了吗",
        "don't turn up the volume", "do not make it brighter", "stop printing", "can you turn it on and then off",
        "set the nozzle temperature to fifty", "open camera then go home", "not the volume, I mean brightness"}) {
      blocked(t, language.resolve(t, null, "volumeUp"));
    }
  }

  public static void main(String[] args) {
    VoiceLanguage language = new VoiceLanguage();
    check("volumeDown", "volume in a choice", language.choose("choiceDown", "VOLUM"));
    blocked("no standalone volume edit", language.resolve("volum", null, null));
    check("remaining", "short final word", VoiceLanguage.clipped("Time remain", "remaining"));
    check("mute", "confirmed", VoiceLanguage.clipped("MUTE AUDI", "mute"));
    for (String word : new String[]{"not mute audi", "mute audi then", "mute", "lights o", "phone settin"}) {
      blocked(word, VoiceLanguage.clipped(word, "mute"));
    }
    blocked("unconfirmed", VoiceLanguage.clipped("mute audi", null));
    blocked("different vote", VoiceLanguage.clipped("mute audi", "unmute"));
    blocked("external", VoiceLanguage.clipped("phone settin", "phoneSettings"));
    blocked("lamp", VoiceLanguage.clipped("lights o", "lightOn"));
    catalog(language);
    guarded(language);
    levels(language);
    followUps(language);
    natural(language);
    recognitionVariants(language);
    corrections(language);
    System.out.println("VoiceLanguage PASS");
  }
}
