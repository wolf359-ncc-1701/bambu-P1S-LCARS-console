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
    VoiceLanguage lang = new VoiceLanguage();
    for (String file : Arrays.asList("commands", "natural")) {
      JsonObject group = read("frontend/src/lcars/voice/" + file + ".json");
      for (Map.Entry<String, JsonElement> item : group.entrySet()) {
        String id = item.getKey();
        assert seen.add(id) : id;
        assert VoiceLanguage.executable(example(id)) ||
            id.equals("cancel") || id.equals("endTurn") : id;
        assert VoicePlan.allowed(example(id), true) == publicIds.contains(id) : id;
        for (JsonElement phrase : item.getValue().getAsJsonArray()) lang.add(id, phrase.getAsString());
      }
    }
    assert seen.containsAll(publicIds);
    for (String id : Arrays.asList("lightOn", "lightOff", "phoneCamera", "micOff", "wakeLevel", "followOn",
        "modelSettings", "pick", "startPrint", "delete", "shell")) assert !publicIds.contains(id) : id;
    assert "files,pick:2".equals(VoicePlan.compose(lang, "打开文件然后选第二个", null));
    assert "historySix,chartIn".equals(VoicePlan.compose(lang, "六小时仓温然后放大曲线", null));
    System.out.println("Voice contract: " + seen.size() + " local, " + publicIds.size() + " model actions");
    VoiceModelClientTest.main(args);
  }
}
