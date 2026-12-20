package com.bambulab.p1screen;

public final class VoicePrinterTest {
  private static final VoiceLanguage language = new VoiceLanguage();

  static void expect(String token, String... samples) {
    for (String input : samples) {
      String found = language.resolve(input, null, null);
      assert token.equals(found) : input + " resolved to " + found + " instead of " + token;
      assert VoiceLanguage.executable(found) : token;
      if (VoicePrinter.write(token)) {
        assert !VoicePlan.shareable(input) : input;
        assert !VoicePlan.followAllowed(token);
        assert !VoicePlan.allowed(token, true);
        VoiceSequence sequence = new VoiceSequence();
        assert sequence.local(token, false, 0);
        assert !sequence.local(token, true, 0);
        assert !sequence.local(token + ",home", false, 0);
        assert !sequence.fromModel(new String[]{token}, 0);
        for (String vote : new String[]{"lightOn", "uncertain", "veto", "cancel"})
          assert "cancel".equals(language.resolve(input, vote, null)) : input;
      }
    }
  }

  private static void noWrite(String input) {
    String id = language.resolve(input, null, "speedStatus");
    assert !VoicePrinter.write(id) && !VoiceParameters.physical(id) : input + " unsafe " + id;
  }

  static String vote(String local, String cloud) {
    String action = language.resolve(local, null, null);
    return new VoiceDictation(action, local, null).settle(cloud, language, null).action;
  }

  public static void main(String[] args) {
    expect("nozzleSet:220", "喷嘴二百二十度", "喷头两百二十度", "电脑，把喷嘴温度调到 ２２０ ℃", "预热喷头到220",
        "Set the nozzle to 220 degrees", "heat the hot end to two hundred and twenty degrees Celsius");
    expect("nozzleSet:205", "喷嘴二百零五度", "把热端加热到205度", "set the nozzle to two hundred five");
    expect("nozzleSet:0", "关闭喷嘴加热", "喷嘴设为零度", "turn off nozzle heating");
    expect("bedSet:60", "热床60度", "请把热床调到六十度", "帮我将热床预热至60°C", "set bed to sixty degrees");
    expect("bedSet:0", "关闭热床", "热床加热关闭", "turn off the heated bed");
    expect("bed", "热床60度了吗", "热床60度？", "现在热床六十度吗", "is the bed at 60 degrees?");
    expect("temperature", "喷嘴到220度了吗", "喷嘴二百二十度？", "Is the nozzle at two hundred degrees?");
    expect("bedTarget", "热床目标是多少", "热床设了几度");
    expect("nozzleTarget", "喷头设定温度是多少", "What is the nozzle target?");
    expect("partFanSet:60", "部件风扇调到百分之六十", "请把模型风扇开到六成", "set the part fan to sixty percent");
    expect("partFanSet:6", "零件风扇开到百分之六", "部件风扇开6%");
    expect("partFanSet:60", "零件风扇开六成", "冷却风扇调到六十");
    for (String shortValue : new String[]{"零件风扇开六", "辅助风扇调到一", "排风扇开5", "冷却风扇开七"}) {
      noWrite(shortValue);
      assert !VoicePrinter.write(vote(shortValue, shortValue));
    }
    expect("auxFanSet:50", "辅助风扇开一半", "把辅助风扇调到50%", "set the aux fan to half");
    expect("chamberFanSet:0", "关闭排风扇", "把仓内风扇关掉", "turn off the chamber fan");
    expect("chamberFanSet:100", "仓内风扇全开", "打开腔体风扇", "switch the chamber fan on");
    expect("partFanStatus", "部件风扇开了多少", "模型风扇现在是百分之三十吗");
    expect("speedSet:1", "切换到静音模式", "打印速度50%", "打印速度调到一档");
    expect("speedSet:2", "打印速度标准", "切到标准模式", "set print speed to standard");
    expect("speedSet:3", "打印速度调到百分之一百二十四", "切到运动模式", "switch to sport mode");
    expect("speedSet:4", "打印速度切到狂暴", "打印速度166%", "set print speed to ludicrous");
    expect("speedUp", "打印快一点", "打印速度提高一档");
    expect("speedDown", "打印速度慢一档", "打印慢一点");
    expect("speedStatus", "现在打印速度是多少", "打印速度是运动模式吗");
    expect("pausePrint", "暂停打印", "把打印暂停一下", "暂停当前打印", "暂停一下打印", "pause the print");
    expect("resumePrint", "继续打印", "恢复当前打印", "resume printing");
    expect("extrude", "喷嘴挤出十毫米", "extrude 10 mm");
    expect("retract", "回抽10毫米");
    expect("axesHome", "全轴回零", "home all axes");
    expect("moveX:10", "X轴正向移动十毫米", "move X plus 10 mm");
    expect("moveY:-1", "Y轴负一毫米", "move Y minus one millimeter");
    expect("moveZ:-10", "Z轴往负方向移动10毫米", "move Z minus 10 mm");
    expect("loadTray:2", "加载二号料槽", "从二号料槽进料", "load slot two");
    expect("loadTray:106", "换到B2料槽", "load filament from slot B2");
    expect("trayInfo:101", "A1是什么料", "what is in slot A1");
    expect("trayInfo:3", "三号料槽还剩多少", "查询三号料槽");
    expect("unloadTray", "退料", "卸载耗材", "unload filament");
    expect("scanTray:3", "扫描三号料槽", "scan slot three");
    expect("stopRequest", "停止打印");
    expect("chamberSet:350", "仓温35度");

    for (String sample : new String[]{"不要继续打印", "请别暂停打印", "暂停打印了吗", "恢复打印可以吗", "已经恢复打印",
        "如果打印失败就暂停打印", "暂停打印然后恢复打印", "关闭所有风扇", "风扇开大一点", "把热床调高一点", "喷头两百二",
        "喷嘴220.5度", "喷嘴负两百度", "喷嘴2 20度", "喷头三百零一度", "热床101度", "热床设为-60", "热床调到60华氏度",
        "喷嘴100°F", "喷嘴220度热床60度", "喷嘴220度不对230度", "关掉仓温风扇", "热床六十度然后打开仓灯",
        "我只是说喷嘴二百二十度", "不要把辅助风扇开到100%", "辅助风扇开到十一成", "辅助风扇开到百分之三成", "辅助风扇开到-1%",
        "打印速度调到150%", "切到第三档", "打开喷嘴", "过十分钟后热床60度", "热床60度吗", "热床加热了吗",
        "X轴移动十毫米", "X轴负11毫米", "Z轴正向一厘米", "挤出20毫米", "加载五号料槽", "把耗材退掉再进料",
        "please don't resume printing", "stop the print then resume printing", "is the nozzle 250 degrees?",
        "change the bed to 110 C", "set part fan to 101%", "print speed 98%", "set nozzle to -200",
        "start print", "pause", "resume", "M104 S300", "nozzleSet:220", "moveX:-1", "bedSet:0"}) noWrite(sample);
    for (int i = 0; i <= 400; i++) {
      String n = i + "度";
      if (i <= 300) expect("nozzleSet:" + i, "喷嘴" + n); else noWrite("喷嘴" + n);
      if (i <= 100) {
        expect("bedSet:" + i, "热床" + n);
        expect("auxFanSet:" + i, "把辅助风扇调到" + i + "%");
      } else { noWrite("热床" + n); noWrite("辅助风扇" + i + "%"); }
      noWrite("喷嘴" + n + "了吗");
      noWrite("不要设置热床" + n);
    }
    for (String token : new String[]{"nozzleSet", "nozzleSet:+230", "nozzleSet:020", "nozzleSet:0.0", "nozzleSet:301", "bedSet:101",
        "bedSet:-0", "bedSet:-5", "auxFanSet:10\n", "partFanSet:101", "speedSet:50", "speedSet:5", "loadTray:0",
        "loadTray:99", "loadTray:117", "scanTray:-1", "moveZ:0", "moveY:2", "moveX:100", "pausePrint,home"})
      assert !VoiceLanguage.executable(token) : token;
    assert "nozzleSet:220".equals(vote("喷嘴二百二十度", "喷嘴220度。"));
    assert "bedSet:60".equals(vote("热床六十度", null));
    assert "cancel".equals(vote("热床六十度", "热床90度"));
    assert "cancel".equals(vote("热床六十度", "热床60度了吗？"));
    assert "cancel".equals(vote("这个没听懂", "热床60度"));
    assert "cancel".equals(vote("继续打印", "暂停打印"));
    assert "cancel".equals(vote("辅助风扇50%", "部件风扇50%"));
    assert "cancel".equals(vote("喷嘴二百二十度", "不要设置喷头温度"));
    assert "cancel".equals(vote("打印速度切到标准", "打印速度切到狂暴"));
    assert "cancel".equals(vote("热床六十度", "仓温35度"));
    assert "cancel".equals(vote("仓温35度", "热床35度"));
    for (String[] pair : new String[][]{
        {"这床掉到七十度", "热床调到70度", "bedSet:70"},
        {"喷头加热道二百一十度", "喷头加热到210度", "nozzleSet:210"},
        {"把辅助风扇掉到一半", "辅助风扇开一半", "auxFanSet:50"},
        {"把零件封上开到六成", "零件风扇60%", "partFanSet:60"},
        {"这个床六十度", "热床60度", "bedSet:60"},
        {"部件封上开到百分之六十", "部件风扇60%", "partFanSet:60"},
        {"布件风扇开到百分之六十", "部件风扇开六成", "partFanSet:60"},
        {"辅助风尚开一半", "辅助风扇50%", "auxFanSet:50"},
        {"模型风尚开到六成", "模型风扇60%", "partFanSet:60"},
        {"把部件封上开到六成", "部件风扇开到60%", "partFanSet:60"},
        {"零件峰上开六成", "零件风扇60%", "partFanSet:60"},
        {"把弓箭风扇调到百分之六十", "工件风扇60%", "partFanSet:60"},
        {"弓箭风扇百分之六十", "部件风扇开六成", "partFanSet:60"},
        {"仓时风扇百分之五十", "机箱风扇50%", "chamberFanSet:50"},
        {"把仓式风扇开到百分之四十", "排风扇开四成", "chamberFanSet:40"},
        {"机箱封上开到五成", "机箱风扇开一半", "chamberFanSet:50"},
        {"排气上开到百分之五十", "排气扇50%", "chamberFanSet:50"},
        {"仓内封上开到一半", "排风扇开五成", "chamberFanSet:50"},
        {"打印速度接到静音", "打印速度切到静音", "speedSet:1"}}) {
      assert "unknown".equals(vote(pair[0], null)) : pair[0];
      assert !VoicePlan.shareable(pair[0]);
      assert pair[2].equals(vote(pair[0], pair[1])) : pair[0];
      assert "cancel".equals(vote(pair[0], "热床90度"));
      assert "cancel".equals(vote(pair[0] + "吗", pair[1]));
      assert "cancel".equals(vote("别" + pair[0], pair[1]));
      assert "cancel".equals(language.resolve(pair[0], "veto", null));
    }
    assert "cancel".equals(vote("辅助风尚开一半", "部件风扇开一半"));
    assert "cancel".equals(vote("弓箭风扇百分之六十", "辅助风扇60%"));
    assert "cancel".equals(vote("弓箭风扇百分之六十", "零件风扇6%"));
    assert "cancel".equals(vote("弓箭风扇六十", "零件风扇60%"));
    assert "cancel".equals(vote("弓箭风扇开六城", "零件风扇60%"));
    assert "cancel".equals(vote("仓时风扇开到五十", "机箱风扇50%"));
    assert "cancel".equals(vote("这床掉到六十度", "热床六十五度"));
    assert "cancel".equals(vote("机箱封上开到五成", "部件风扇50%"));
    assert "cancel".equals(vote("set the auxiliary fan to have", "set the auxiliary fan to half"));
    assert "cancel".equals(vote("喝醉二百二十度", "喷嘴二百二十度"));
    assert "cancel".equals(vote("这床六十", "热床六十度"));
    assert "cancel".equals(vote("喷头加热道二百一十度", "喷头加热到220度"));
    assert "cancel".equals(vote("喷头加热道二百一十", "喷头加热到210度"));
    assert "cancel".equals(vote("把辅助风扇掉到一半", "零件风扇开一半"));
    assert "cancel".equals(vote("这床六十度", "喷嘴六十度"));
    assert VoiceTurn.silenceBudget("热床") >= 1500;
    assert VoiceTurn.silenceBudget("打印速度") >= 1500;
    assert VoiceTurn.silenceBudget("喷嘴二百二十度") >= 1200;
    System.out.println("VoicePrinter PASS");
  }
}
