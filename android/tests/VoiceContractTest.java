package com.bambulab.p1screen;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Check the packaged bilingual vocabulary and public planner manifest against the native policy. */
public final class VoiceContractTest {
  private static JsonObject read(String path) throws Exception {
    try (Reader in = Files.newBufferedReader(Paths.get(path), StandardCharsets.UTF_8)) {
      return JsonParser.parseReader(in).getAsJsonObject();
    }
  }

  private static String example(String id) {
    if (id.equals("chamberSet")) return "chamberSet:350";
    if (id.equals("speedSet")) return id + ":2";
    if (id.matches("nozzleSet|bedSet|partFanSet|auxFanSet|chamberFanSet")) return id + ":60";
    if (id.matches("move[XYZ]|loadTray|scanTray|trayInfo")) return id + ":1";
    if (id.equals("chamberStopIn")) return "chamberStopIn:30";
    if (id.equals("findFile")) return "findFile:bracket";
    return id.equals("pick") ? "pick:2" : id.endsWith("Level") ? id + ":40" : id;
  }

  public static void main(String[] args) throws Exception {
    JsonObject schema = read("frontend/public/voice/v1.json");
    assert schema.get("version").getAsInt() == 1;
    assert schema.get("maxSteps").getAsInt() == VoicePlan.LIMIT;
    assert VoicePlan.parse(schema.get("response").toString()) != null;
    assert VoicePlan.parse(schema.get("unsupported").toString()) == null;
    Set<String> publicIds = new HashSet<>(schema.getAsJsonObject("actions").keySet());
    Set<String> seen = new HashSet<>();
    Set<String> examples = new HashSet<>();
    VoiceLanguage lang = new VoiceLanguage();
    for (String file : Arrays.asList("commands", "natural")) {
      JsonObject group = read("frontend/src/lcars/voice/" + file + ".json");
      for (Map.Entry<String, JsonElement> item : group.entrySet()) {
        String id = item.getKey();
        assert seen.add(id) : id;
        assert VoiceLanguage.executable(example(id)) ||
            id.equals("cancel") || id.equals("endTurn") : id;
        assert VoicePlan.allowed(example(id), true) == publicIds.contains(id) : id;
        for (JsonElement phrase : item.getValue().getAsJsonArray()) {
          examples.add(phrase.getAsString());
          lang.add(id, phrase.getAsString());
        }
      }
    }
    assert seen.containsAll(publicIds);
    // Do this after loading both catalogs, so a duplicate cannot conceal a
    // conflict. Guarded actions and context-only replies still need their votes.
    int local = 0;
    for (String phrase : examples) {
      String id = lang.resolve(phrase, null, null);
      String quick = lang.quickAction(phrase);
      if (quick != null) {
        assert quick.equals(id) && !VoicePrinter.write(id) && !VoiceParameters.physical(id) : phrase;
        assert !Arrays.asList("stopRequest", "lightOn", "lightOff", "micOff", "phoneCamera").contains(id) : phrase;
      }
      if (!VoiceLanguage.executable(id)) continue;
      assert !new VoiceDictation(id, phrase, null).needsAudio(lang) : phrase + " -> " + id;
      local++;
    }
    assert local > 1000;
    System.out.println("Exact standalone local examples: " + local + " of " + examples.size());
    for (String id : Arrays.asList("lightOn", "lightOff", "phoneCamera", "micOff", "wakeLevel", "followOn",
        "modelSettings", "pick", "startPrint", "delete", "shell")) assert !publicIds.contains(id) : id;
    assert "files,pick:2".equals(VoicePlan.compose(lang, "打开文件然后选第二个", null));
    assert "historySix,chartIn".equals(VoicePlan.compose(lang, "六小时仓温然后放大曲线", null));
    assert "findFile:风扇支架".equals(lang.resolve("打开名字里有风扇支架的文件", null, null));
    assert "findFile:duct".equals(lang.resolve("Open file named DUCT", null, null));
    assert "findFile:outer shell".equals(lang.resolve("Computer, preview the file called outer shell", null, null));
    for (String bad : new String[]{"打开文件然后启动打印", "打开文件../../foo", "查看文件密码", "open file named duct and print",
        "打开叫删除的文件", "打开文件12", "open the print file bracket and delete"}) {
      assert !VoiceLanguage.executable(lang.resolve(bad, null, null)) : bad;
      assert !VoicePlan.shareable(bad) : bad;
    }
    assert "findFile:支架".equals(lang.resolve("打开脚支架的文件", null, null));
    assert "findFile:脚支架".equals(lang.resolve("查找文件脚支架", null, null));
    assert "codeOpen".equals(lang.resolve("把首页上的剧代码展开", null, null));
    assert "settingsNetwork".equals(lang.resolve("请代我去连接信息", null, null));
    assert "settingsNetwork".equals(lang.resolve("请带我去连接信息", null, null));
    assert "settingsDiagnostics".equals(lang.resolve("调出设置里的诊断面板", null, null));
    assert "settingsDisplay".equals(lang.resolve("打开显示设置", "displaySettings", null));
    assert "settingsDisplay".equals(lang.resolve("take me to the interface settings", null, null));
    assert "remaining".equals(lang.resolve("还剩多少", null, null));
    assert "filament".equals(lang.resolve("还剩多少", null, "filament"));
    for (String bad : new String[]{"跳到打开仓灯", "查看停止打印", "显示编号", "please go to phone camera",
        "打开界面设置和删除文件", "显示屏幕亮度调到90%"}) {
      assert !VoiceLanguage.executable(lang.resolve(bad, null, null)) : bad;
    }
    System.out.println("Voice contract: " + seen.size() + " local, " + publicIds.size() + " model actions");
    VoiceModelClientTest.main(args);
  }
}
