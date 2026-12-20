package com.bambulab.p1screen;

import java.io.FileInputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;
import java.util.Random;

public final class VoiceDictationTest {
  private static final VoiceLanguage language = new VoiceLanguage();

  private static void expect(String expected, String local, String remote) {
    String key = language.resolve(local, null, null);
    VoiceDictation heard = new VoiceDictation(key, local, null);
    String result = heard.settle(remote, language, null).action;
    assert expected.equals(result) : local + " + " + remote + " => " + key + " -> " + result;
  }

  private static void weakNumbers() {
    String[] unit = {"热", "床", "一", "百", "摄", "氏", "度"};
    float[] scores = {-.41f, -1.1f, -.26f, -.20f, -3.82f, -1.27f, -2.24f};
    assert VoiceDictation.weakValue("bedSet:100", unit, scores);
    scores[4] = -.5f;
    assert !VoiceDictation.weakValue("bedSet:100", unit, scores);
    scores[2] = Float.NaN;
    assert VoiceDictation.weakValue("bedSet:100", unit, scores);
    assert VoiceDictation.weakValue("chamberSet:350", new String[]{"三", "十", "五"}, new float[]{-.9f, -.7f, -4});
    assert VoiceDictation.weakValue("nozzleSet:220", new String[]{"▁TWENTY"}, new float[]{-3.1f});
    assert VoiceDictation.weakValue("partFanSet:60", new String[]{"六", "成"}, new float[]{-.9f, -3.5f});
    assert !VoiceDictation.weakValue("partFanSet:60", new String[]{"零", "件", "六", "成"}, new float[]{-5, -.5f, -.2f, -.8f});
    assert !VoiceDictation.weakValue("temperature", unit, scores);
    assert VoiceDictation.weakValue("bedSet:60", unit, new float[0]);
    VoiceDictation check = new VoiceDictation("unknown", "热床一百摄氏度", null, "bedSet:100");
    assert check.needsAudio(language);
    assert "unknown".equals(check.settle(null, language, null).action);
    assert "bedSet:100".equals(check.settle("热床一百度", language, null).action);
    for (String heard : new String[]{"热床一百一十度", "热床九十度", "热床一百度了吗", "喷嘴一百度", "取消", "打开主页", "[inaudible]"}) {
      VoiceDictation outcome = check.settle(heard, language, null);
      assert !VoiceLanguage.executable(outcome.action) && outcome.proposal == null : heard;
    }
    VoiceDictation mismatch = new VoiceDictation("unknown", "热床六十度", null, "bedSet:100");
    assert "cancel".equals(mismatch.settle("热床一百度", language, null).action);
  }

  private static void recording() {
    VoiceClip clip = new VoiceClip();
    short[] block = new short[320];
    Arrays.fill(block, (short) 0x1234);
    clip.append(block);
    assert clip.finish(0) == null;
    clip.start();
    for (int i = 0; i < 20; ++i) clip.append(block);
    byte[] wav = clip.finish(300);
    assert wav.length == 44 + 17 * 640;
    ByteBuffer header = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
    assert header.getInt(0) == 0x46464952 && header.getInt(4) == wav.length - 8;
    assert header.getInt(24) == 16000 && header.getShort(22) == 1 && header.getShort(34) == 16;
    assert header.getInt(40) == wav.length - 44 && header.getShort(44) == 0x1234;
    assert clip.finish(0) == null;
    clip.start();
    for (int i = 0; i < 600; i++) clip.append(block);
    assert clip.finish(0).length == 44 + 384000;
    clip.start();
    for (int i = 0; i < 601; i++) clip.append(block);
    assert clip.finish(0) == null;
    clip.start();
    clip.append(block);
    clip.clear();
    assert clip.finish(0) == null;
  }

  private static void acoustic() throws Exception {
    // Avoid biasing the decoder toward a number or a temperature unit.
    // In noisy speech this can turn 一百一十度 into 一百摄氏度.
    for (String term : java.nio.file.Files.readAllLines(
        java.nio.file.Paths.get("android/app/src/main/assets/voice/printer-terms.txt"))) {
      assert !term.matches(".*(?:[0-9一二三四五六七八九十百两]|摄氏|百分之|开一半|预热|加热到|恢复打印).*") : term;
    }
    VoiceFastWake fast = new VoiceFastWake(new FileInputStream("android/app/src/main/assets/voice/fast-wake.bin"));
    byte[] data = java.nio.file.Files.readAllBytes(
        java.nio.file.Paths.get("android/app/src/main/assets/voice/fast-wake.bin"));
    assert data.length == 2 * 52092;
    for (int len : new int[] {0, 52092, data.length - 1, data.length + 1}) {
      try {
        new VoiceFastWake(new java.io.ByteArrayInputStream(Arrays.copyOf(data, len)));
        throw new AssertionError("Incomplete or extended weight file accepted");
      } catch (java.io.IOException expected) { /* the base detector can still start */ }
    }
    float[] block = new float[VoiceTurn.FRAME];
    Random noise = new Random(1353);
    for (int level : new int[] {20, 50, 70, 80, 100}) {
      fast.reset();
      for (int i = 0; i < 300; ++i) {
        for (int j = 0; j < block.length; j++) block[j] = (float) ((i % 75 < 45 ? .028 : .003)
            * (noise.nextGaussian() + Math.sin((j + i * block.length) * 2 * Math.PI * 144 / 16000)));
        assert fast.accept(block, level) == null;
      }
    }
  }

  public static void main(String[] args) throws Exception {
    recording();
    weakNumbers();
    acoustic();
    language.add("home", "回到主页");
    language.add("voice", "打开语音设置");
    language.add("phoneSettings", "打开手机设置");
    language.add("progress", "打印进度");
    for (String[] sample : new String[][]{
        {"回到主页", "home"}, {"打开语音设置", "voice"}, {"打印进度", "progress"},
        {"正在打印什么", "jobName"}, {"现在打印速度是多少", "speedStatus"},
        {"三个风扇各开了多少", "fanStatus"}, {"现在用的什么耗材", "materialStatus"},
        {"请帮我回到主页", "home"}, {"喷嘴目标温度是多少", "nozzleTarget"},
        {"还要多久", "remaining"}, {"手机还有多少电", "battery"}, {"我想看看仓温的历史变化", "history"}
    }) {
      assert sample[1].equals(language.quickAction(sample[0])) : sample[0];
      assert !new VoiceDictation(sample[1], sample[0], null).needsAudio(language);
      assert new VoiceDictation("unknown", sample[0], null).needsAudio(language);
    }
    assert !VoiceLanguage.canEndEarly(language.quickAction("打开仓温历史"), 1040);
    assert !VoiceLanguage.canEndEarly(language.quickAction("打开仓温历史然后"), 1120);
    assert !VoiceLanguage.canEndEarly(language.quickAction("喷嘴现在多少度"), 660);
    assert VoiceLanguage.canEndEarly(language.quickAction("喷嘴现在多少度"), 680);
    assert !VoiceLanguage.canEndEarly(language.quickAction("喷嘴二百度"), 1180);
    for (String raw : new String[]{"回到煮页", "打开手机设置", "仓温三十五度", "调高温度",
        "恢复打印", "暂停打印", "停止打印", "喷嘴二百二十度", "热床六十度", "辅助风扇开一半",
        "再来一个", "打开仓灯", "回到主页然后暂停打印", "返回主页不对", "pause printing",
        "回到主页然后", "是不是要恢复打印", "不要把喷嘴调到二百二十度"}) {
      assert language.quickAction(raw) == null : raw;
    }
    for (String[] sample : new String[][]{
        {"仓温三十五度", "chamberSet:350"}, {"喷嘴二百二十度", "nozzleSet:220"},
        {"热床六十度", "bedSet:60"}, {"辅助风扇开一半", "auxFanSet:50"},
        {"零件风扇开六成", "partFanSet:60"}, {"恢复打印", "resumePrint"}, {"暂停打印", "pausePrint"},
        {"set the nozzle to two hundred twenty degrees", "nozzleSet:220"},
        {"打印速度切到标准模式", "speedSet:2"}, {"继续打印", "resumePrint"},
        {"打印结束关闭仓温", "chamberAfter"}, {"轴归零", "axesHome"}
    }) {
      assert sample[1].equals(language.resolve(sample[0], null, null)) : sample[0];
      assert !new VoiceDictation(sample[1], sample[0], null).needsAudio(language) : sample[0];
      assert !sample[1].equals(language.quickAction(sample[0])) : sample[0];
    }
    assert new VoiceDictation("chamberSet:350", "仓温三十五度了吗", null).needsAudio(language);
    assert new VoiceDictation("chamberSet:350", "餐温三十五度", null).needsAudio(language);
    assert new VoiceDictation("chamberSet:350", "仓温四十度不对三十五度", null).needsAudio(language);
    assert new VoiceDictation("chamberSet:350", "仓温三十六度", null).needsAudio(language);
    assert new VoiceDictation("bedSet:60", "不要加热热床到六十度", null).needsAudio(language);
    assert new VoiceDictation("resumePrint", "恢复打印后暂停打印", null).needsAudio(language);
    assert new VoiceDictation("home,progress", "回到主页然后看看打印进度", null).needsAudio(language);
    assert new VoiceDictation("unknown", "辅助风尚开一半", null).needsAudio(language);
    language.add("printerSignal", "打印机信号怎么样");
    language.add("trayInfo", "查询三号料槽");
    assert !new VoiceDictation("printerSignal", "打印机信号怎么样", null).needsAudio(language);
    assert !new VoiceDictation("trayInfo:3", "查询三号料槽", null).needsAudio(language);
    assert new VoiceDictation("trayInfo:2", "查询三号料槽", null).needsAudio(language);
    assert new VoiceDictation("printerSignal", "打印机信号怎么样然后打开设置", null).needsAudio(language);
    assert new VoiceDictation("unmute", "取消静音然后调大", null).needsAudio(language);
    assert "chamber".equals(language.resolve("参观现在多少度", null, null));
    assert "temperature".equals(language.resolve("和嘴现在多少度", null, null));
    assert !"nozzleSet:210".equals(language.resolve("和嘴二百一十度", null, null));
    assert new VoiceDictation("voice", "回到主页", null).needsAudio(language);
    assert !new VoiceDictation("unknown", "我的密码是五位", null).needsAudio(language);
    expect("chamberSet:350", "仓温三十五度", "仓温35度。");
    expect("chamberSet:350", "参观三十五度", "仓温35度。");
    expect("chamberSet:420", "COMPUTERS SET THE CHAMBER TO FORTY TWO DEGREES", "Set the chamber to 42 degrees.");
    expect("cancel", "COMPUTERS SET THE CHAMBER TO FORTY TWO DEGREES", "Set the chamber to 32 degrees.");
    expect("chamberSet:350", "把汤温调到三十五度", "把仓温调到三十五度。");
    expect("chamberSet:350", "早餐温三十五度", "仓温三十五度。");
    expect("chamberSet:350", "仓温三十五度", null);
    expect("chamberAfter", "当前任务结束后关闭仓温", "打印完了关闭仓温。");
    expect("chamberStopIn:30", "半个小时后关闭恒温", "30分钟后关仓温。");
    expect("cancel", "半个小时后关闭恒温", "13分钟后关仓温。");
    expect("chamberSet:300", "参温三十五度不对三十度", "仓温35度，不对，30度。");
    expect("cancel", "参温三十五度不对三十度", "仓温35度。");
    expect("chamberSet:300", "参观三十五度不对三十度", "仓温35度，不对，30度。");
    expect("cancel", "参观三十五度不对三十度", "仓温30度");
    expect("cancel", "参观三十五度不对三十度", "仓温35度，不对，40度");
    expect("cancel", "参观三十五度不对别改三十度", "仓温35度，不对，30度");
    assert !VoiceParameters.physical(language.resolve("参观三十五度不对三十度", null, null));
    for (String vote : new String[]{"veto", "cancel", "uncertain", "lightOn", "phoneSettings"}) {
      assert "cancel".equals(language.resolve("参观三十五度不对三十度", vote, null));
      assert "cancel".equals(language.resolve("参观三十五度", vote, null));
    }
    expect("chamberSet:300", "仓温三十五不对三十", "仓温35，不对，30。");
    expect("chamber", "仓温三十五度", "仓温三十五度了吗？");
    expect("chamber", "仓温三十五度了吗", "仓温35度。");
    expect("cancel", "仓温三十五度", "不要把仓温调到三十五度。");
    expect("cancel", "仓温三十五度", "仓温三十五度，算了。");
    expect("cancel", "仓温三十五度", "仓温三十度");
    expect("cancel", "仓温三十五度", "[inaudible]");
    expect("cancel", "仓温三十五度", "打开仓温设置");
    expect("cancel", "三十五度", "仓温35度");
    expect("cancel", "参观三十五度", "仓温45度");
    expect("cancel", "他们三十五度", "仓温35度");
    expect("cancel", "喷嘴三十五度", "仓温35度");
    expect("cancel", "回到主页", "关闭恒温");
    expect("home", "回到煮页", "回到主页。");
    expect("voice", "回到主页", "打开语音设置。");
    expect("cancel", "回到主页", "不要回到主页");
    expect("cancel", "调到亮度百分之八十", "打开手机设置");
    expect("cancel", "音量四十", "音量八十");
    for (String text : new String[]{"密码是五六七八九", "我的密钥", "订单验证码", "my secret", "open api key"}) {
      assert !new VoiceDictation("unknown", text, null).eligible() : text;
    }
    for (String key : new String[]{"cancel", "endTurn", "micOff", "stopRequest", "findFile:foo", "lightOn", "timeout"}) {
      assert !new VoiceDictation(key, "回到主页", null).eligible() : key;
    }
    VoiceSequence sequence = new VoiceSequence();
    String set = "chamberSet:350";
    assert !sequence.fromModel(new String[]{set}, 100);
    assert !sequence.local(set, true, 100) && !sequence.local("home," + set, false, 100);
    assert sequence.local(set, false, 100) && set.equals(sequence.current(200));
    VoiceSession session = new VoiceSession();
    session.resume();
    int id = session.issue(set, 100);
    assert session.claim(id, set, 200);
    for (int delay = 500; delay <= 2500; delay += 5) assert !session.claim(id, set, 100 + delay);
    assert set.equals(session.finish(id, 2000)) && session.finish(id, 2001) == null;
    assert !session.claim(id, set, 2002);
    int next = session.issue(set, 3000);
    assert !session.claim(next, set, 3000 + VoiceSession.TTL_MS);
  }
}
