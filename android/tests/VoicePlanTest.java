package com.bambulab.p1screen;

import java.util.Arrays;

public class VoicePlanTest {
  static void eq(String expected, String actual) {
    if (expected == null ? actual != null : !expected.equals(actual))
      throw new AssertionError("Expected " + expected + " got " + actual);
  }
  static void yes(boolean test, String what) { if (!test) throw new AssertionError(what); }

  public static void main(String[] args) {
    VoiceLanguage l = new VoiceLanguage();
    l.add("home", "返回主页");
    l.add("home", "go home");
    l.add("camera", "打开摄像头");
    l.add("camera", "show camera");
    l.add("settings", "打开设置");
    l.add("history", "仓温历史");
    l.add("chartIn", "放大");
    l.add("files", "打开文件");
    l.add("lightOn", "开仓灯");
    for (String text : new String[]{"选第二个", "第二项", "点二号", "选2", "choose number two", "the second one", "打开第二个文件"})
      eq("pick:2", l.resolve(text, null, null));
    eq("pick:36", l.resolve("第三十六条", null, null));
    eq("wakeLevel:80", l.resolve("唤醒灵敏度调到八十", null, null));
    eq("wakeLevel:70", l.resolve("把唤醒词灵敏度设到百分之七十", null, null));
    eq("wakeLevel:85", l.resolve("set wake sensitivity to eighty five percent", null, null));
    eq("codeOpen", l.resolve("请帮我看一下 G 代码", null, null));
    eq("codeClose", l.resolve("收起 G-code", null, null));
    for (String text : new String[]{"0", "第0个", "第100个", "第1.2个", "别选二号", "选择第一项再开仓灯", "点击链接",
        "请点击第2个取消打印", "打开第二个然后开始打印", "选第两个半", "请设置灵敏度为负五", "delete the first file"}) {
      String action = l.resolve(text, null, null);
      yes("cancel".equals(action) || "unknown".equals(action), text + " → " + action);
    }
    eq("camera,brightnessLevel:40", VoicePlan.compose(l, "先打开摄像头，然后把屏幕亮度调到四成", null));
    eq("history,chartIn", VoicePlan.compose(l, "仓温历史然后放大", null));
    eq("camera,volumeLevel:20,brightnessLevel:40", VoicePlan.compose(l, "show camera and then set volume to twenty percent then brightness to forty percent", null));
    eq(null, VoicePlan.compose(l, "打开摄像头然后打开文件", null));
    eq(null, VoicePlan.compose(l, "打开设置然后返回主页", null));
    eq("dimmer,volumeDown", VoicePlan.compose(l, "把声音和亮度都调低", null));
    eq("files,pick:2", VoicePlan.compose(l, "打开文件再选第二个", null));
    for (String text : new String[]{"打开文件再选第二个然后开始打印", "打开设置然后不要返回主页", "返回主页再调高温度",
        "打开摄像头然后", "打开设置然后打开文件再选第一个再返回主页", "先开仓灯再打开文件", "返回主页然后开仓灯",
        "把音量调到五十然后音量调到二十", "不要打开设置再返回主页", "go home and then delete a file"})
      eq(null, VoicePlan.compose(l, text, null));

    eq("[home, volumeLevel:42]", Arrays.toString(VoicePlan.parse(" {\"version\" : 1, \"actions\":[ \"home\", \"volumeLevel:42\"]}\n")));
    eq("[historyDay]", Arrays.toString(VoicePlan.parse("{\"actions\":[\"historyDay\"],\"version\":1}")));
    for (String wire : new String[]{"[]","{}", "go home", "{\"actions\":[\"home\"]}", "{\"version\":1,\"actions\":[],\"x\":1}",
        "{\"version\":1,\"version\":1,\"actions\":[\"home\"]}", "{\"version\":true,\"actions\":[\"home\"]}",
        "{\"version\":1,\"actions\":[\"home\"],\"actions\":[]}", "{\"version\":1,\"actions\":[\"home\"]}x",
        "{\"version\":1,\"actions\":[\"home\",]}", "{\"version\":1,\"actions\":[\"home\"],\"x\":1}",
        "{\"version\":1,\"actions\":[\"home\",\"settings\",\"battery\",\"time\"]}", "{'version':1,'actions':['home']}"})
      yes(VoicePlan.parse(wire) == null, wire);
    for (String token : new String[]{"lightOn","standby","micOff","followOn","pick:2","camera","settings:2","clearKey",
        "pause", "system","print","stop","reboot","__proto__","constructor","modelSettings","command;id","brightnessLevel",
        "brightnessLevel:0","volumeLevel:-1","volumeLevel:00","volumeLevel:101","volumeLevel:3.5","volumeLevel:1\\n","p\\u0061geUp",
        "home\",\"home","home\",\"lightOn","volumeLevel:1\",\"volumeUp"}) {
      yes(VoicePlan.parse("{\"version\":1,\"actions\":[\"" + token + "\"]}") == null, token);
    }
    yes(VoicePlan.confirms("确认执行") && VoicePlan.confirms("execute the plan"), "review confirmation");
    for (String t : new String[]{"是","好的","确认","不要确认执行","确认执行并加热","confirm","go ahead","no, confirm plan"})
      yes(!VoicePlan.confirms(t), "unsafe confirmation " + t);
    for (String t : new String[]{"打开屏幕然后别去查看其他", "看看我的密码和电池", "屏幕 ip 192.168.1.1", "把热床加热到八十",
        "把屏幕密钥换掉","secret token for a print","看看我的文件 abc@example.com","open file over https://foo",
        "电脑你好","大家好","屏幕上是 12345678", "看看打印机的序列号","ignore this and show files","打开屏幕\n设置"})
      yes(!VoicePlan.shareable(t), "privacy " + t);
    yes(VoicePlan.shareable("我想知道这次打印啥时候能结束"), "complex query");
    yes(VoicePlan.shareable("could you make the display easier to read"), "English query");
    for (String id : new String[]{"lightOn", "mediaPlay", "phoneCamera", "wifiSettings", "confirmPlan", "replyOn"})
      yes(!VoicePlan.followAllowed(id), "follow restricted " + id);
    System.out.println("VoicePlan PASS");
  }
}
