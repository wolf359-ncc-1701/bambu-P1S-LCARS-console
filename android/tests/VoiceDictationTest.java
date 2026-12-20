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
    acoustic();
    language.add("home", "回到主页");
    language.add("voice", "打开语音设置");
    language.add("phoneSettings", "打开手机设置");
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
