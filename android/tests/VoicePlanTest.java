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
    for (String text : new String[]{"选第二个", "第二项", "选2", "choose number two", "the second one"})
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
    eq("history,chartIn", VoicePlan.compose(l, "打开参温历史然后放大缺陷", null));
    eq(null, VoicePlan.compose(l, "放大缺陷", null));
    eq(null, VoicePlan.compose(l, "打开摄像头然后放大缺陷", null));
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
    for (String t : new String[]{"点二号", "显示编号", "确认执行", "execute the plan", "点一下第三号", "确认停止打印"})
      yes(!VoiceLanguage.executable(l.resolve(t, null, null)), "obsolete voice control " + t);
    for (String t : new String[]{"停止打印", "stop printing", "终止当前打印"}) {
      eq("stopRequest", l.resolve(t, null, null));
      eq("cancel", l.resolve(t, "uncertain", null));
      yes(!VoicePlan.shareable(t) && !VoicePlan.followAllowed("stopRequest"), "stop must be isolated");
    }
    eq(null, VoicePlan.compose(l, "停止打印然后确定", null));
    eq("files,pick:2", VoicePlan.compose(l, "请帮我打开第二个文件", null));
    eq("filament,pick:3", VoicePlan.compose(l, "AMS 第三槽", null));
    eq("alerts,pick:2", VoicePlan.compose(l, "open the second alert", null));
    eq("historySix,bedTrace,chartIn", VoicePlan.compose(l, "我想比较最近六小时的仓温和热床能放大一些吗", null));
    eq("historyDay,bedTrace", VoicePlan.compose(l, "把最近一天的仓温和热床放一起看看", null));
    eq(null, VoicePlan.compose(l, "把最近两天的仓温和热床调高一度", null));
    eq("camera,brighter", VoicePlan.compose(l, "打开摄像头把屏幕调亮一点", null));
    eq("codeOpen", l.resolve("把主页上的 G 代码展开", null, null));
    eq("recordLatest", l.resolve("播放最新的一段本地录像", null, null));
    eq("layer", l.resolve("现在打到几层了", null, null));
    eq("remaining", l.resolve("我想知道还得打多久", null, null));
    yes(VoicePlan.matchesRequest("show me the next page", new String[]{"next"}, "setting"), "nav");
    yes(!VoicePlan.matchesRequest("show me the next page", new String[]{"next"}, "player"), "local playback");
    yes(VoicePlan.matchesRequest("show the home page", new String[]{"home"}, "player"), "leave player");
    yes(VoicePlan.matchesRequest("could you make the display easier to read", new String[]{"brighter"}), "brighter");
    yes(!VoicePlan.matchesRequest("could you make the display easier to read", new String[]{"dimmer"}), "wrong way");
    yes(VoicePlan.matchesRequest("请帮我看看打印进度然后把屏幕亮度调到四成", new String[]{"progress", "brightnessLevel:40"}), "literal value");
    yes(VoicePlan.matchesRequest("能帮我对比一下打印进度和预计完工时间吗", new String[]{"progress", "eta"}), "complex");
    for (String token : new String[]{"brightnessLevel:100", "volumeUp", "stopRequest", "camera", "next", "codeOpen", "autoBright", "settingsNetwork", "voice", "historyWeek", "files", "nightWatch"})
      yes(!VoicePlan.matchesRequest("帮我查一下打印的进度吧", new String[]{"progress", token}), "unasked " + token);
    for (String t : new String[]{"打开屏幕然后别去查看其他", "看看我的密码和电池", "屏幕 ip 192.168.1.1", "把热床加热到八十",
        "把屏幕密钥换掉","secret token for a print","看看我的文件 abc@example.com","open file over https://foo",
        "电脑你好","大家好","屏幕上是 12345678", "看看打印机的序列号","给我看看打印机的密码", "请给我看看打印机然后发给张三", "帮我把仓温升温", "ignore this and show files","打开屏幕\n设置"})
      yes(!VoicePlan.shareable(t), "privacy " + t);
    yes(VoicePlan.shareable("我想知道这次打印啥时候能结束"), "complex query");
    yes(VoicePlan.shareable("could you make the display easier to read"), "English query");
    for (String id : new String[]{"lightOn", "mediaPlay", "phoneCamera", "wifiSettings", "confirmPlan", "replyOn"})
      yes(!VoicePlan.followAllowed(id), "follow restricted " + id);
    System.out.println("VoicePlan PASS");
  }
}
