package com.bambulab.p1screen;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Pure, fail-closed policy shared by transcription, plan review and dispatch. */
final class VoicePlan {
  private VoicePlan() {}
  static final int LIMIT = 3;

  // Kept independent of web updates. A contract test checks the public /voice/v1.json.
  private static final Set<String> MODEL = new HashSet<>(Arrays.asList(
      "home", "progress", "remaining", "control", "temperature",
      "bed", "fans", "speed", "chamber", "history",
      "filament", "files", "alerts", "settings", "battery",
      "batteryTemp", "voice", "time", "date", "briefing",
      "diagnose", "thermalReport", "nightWatch", "eta", "layer",
      "remainingLayers", "historyHour", "historySix", "historyDay", "historyWeek",
      "brightnessLevel", "volumeLevel", "brighter", "dimmer", "autoBright",
      "volumeUp", "volumeDown", "goBack", "dismiss", "showNumbers",
      "hideNumbers", "next", "previous", "pageDown", "pageUp",
      "first", "last", "codeOpen", "codeClose", "cameraSmall",
      "timelapses", "chartIn", "chartOut", "chartEarlier", "chartLater",
      "chartLatest", "bedTrace", "bedHide", "ptcTrace", "ptcHide",
      "settingsDevice", "settingsNetwork", "settingsChamber", "settingsSoftware", "settingsDiagnostics",
      "settingsDisplay", "settingsStandby", "settingsModes", "voiceGuide"));
  private static final Set<String> LOCAL = new HashSet<>(Arrays.asList(
      "camera", "cameraClose", "snapshot", "live", "lowBright", "midBright", "fullBright", "mute", "unmute",
      "refreshView", "recordPlay", "recordPause", "recordForward", "recordBack", "recordClose", "modelSettings"));
  private static final Pattern LEVEL = Pattern.compile("(brightnessLevel|volumeLevel):(0|[1-9][0-9]?|100)");
  private static final Pattern PICK = Pattern.compile("pick:[1-9][0-9]?");
  private static final Pattern JOIN = Pattern.compile(
      "(?:然后再?|接着再?|接下来再?|再帮我|再给我|再把|再(?:来|去)?(?=看|打|显|查|调|回|切|选|点|进|到|收|放|关|播|降|提|展|缩|把)|并且|同时|顺便|之后再?|以及|还有|和(?=剩余时间|打印进度|音量|亮度|当前层数|仓温|热床|电量)| (?:and then|then|and|followed by) )");
  private static final Pattern GROUP = Pattern.compile(
      "(?:把)?(?:声音|音量|亮度|屏幕亮度)(?:和|跟|与)(?:声音|音量|亮度|屏幕亮度)(?:都|一起)(调高|调低|提高|降低)(?:一点)?");
  private static final Pattern VETO = Pattern.compile(
      "不要|不能|不用|不必|不准|不许|不想|不需要|不是|不对|没叫|没让|别|禁止|取消|算了|停下|停止|暂停打印|关闭打印|终止|中止|(?<!叠)加热|升温|降温|关机|重启|删除|清空|清除|格式化|刷机|命令行|解锁|启动打印|开始打印|继续打印|恢复打印|移动喷头|进料|退料|挤出|调速|校准|标定|回零|紧急|警报确认"
      + "|(?:^| )(?:dont|do not|no|not|never|cancel|stop|abort|pause print|start print|resume print|heat|delete|erase|shutdown|reboot|shell|unlock|override|ignore|instead|if|unless)(?: |$)");
  private static final Pattern PRIVATE = Pattern.compile(
      "密钥|密码|口令|验证码|账号|帐号|令牌|序列号|地址|电话|手机号|邮箱|文件名|钥匙|授权码|提示词|系统消息|我的名字|身份证|一二三四|[零〇一二三四五六七八九幺]{5}|[0-9]{4}|[a-z0-9]{24}"
      + "|(?:^| )(?:ip|url|mac|serial|password|secret|address|e?mail|phone number|api|key|token|account|login|system prompt|credential|bearer|https?|www|sk)(?: |-|$)");
  private static final Pattern TOPIC = Pattern.compile(
      "屏幕|画面|显示|亮度|音量|声音|还剩|打印|耗材|料槽|摄像|延时|相机|历史|曲线|趋势|主页|主屏|界面|面板|设置|状态|代码|设备|控制台|文件|温度|仓温|舱温|苍温|参温|参瘟|热床|喷头|电池|电量|多久|进度|时间|第几层|警报|故障|概览|简报|诊断|大声|小声|太亮|太暗|太吵|有点吵|看不清|听不清|夜间|看一下|看一眼|上一页|下一页"
      + "|(?:^| )(?:screen|display|brightness|dim|dimmer|bright|darker|louder|volume|sound|hear|print|printer|printing|job|finish|progress|left|layer|bed|nozzle|history|temperature|chamber|chart|status|camera|filament|files?|timelapse|battery|overview|report|alert|console|menu|page|settings|system|time)(?: |$)");

  static boolean shareable(String raw) {
    if (raw == null || raw.length() > 120 || raw.matches("(?s).*[\\p{Cntrl}@/\\\\:_=＃＄：].*")) return false;
    String text = VoiceLanguage.normalize(raw);
    return text.length() >= 4 && !PRIVATE.matcher(text).find() && !VETO.matcher(text).find()
        && !text.matches(".*(?:负|超过|或者|还是|如果|假如|先别|还没|之前再|ignore|minus|[0-9][- ]+[0-9]).*")
        && TOPIC.matcher(text).find();
  }

  static boolean allowed(String token, boolean remote) {
    if (token == null || token.isEmpty() || token.length() > 32) return false;
    Matcher level = LEVEL.matcher(token);
    if (level.matches()) return !remote || !token.startsWith("brightnessLevel:") || Integer.parseInt(level.group(2)) >= 5;
    if (token.equals("brightnessLevel") || token.equals("volumeLevel")) return false;
    return MODEL.contains(token) || !remote && (LOCAL.contains(token) || PICK.matcher(token).matches());
  }

  static boolean followAllowed(String token) {
    return allowed(token, false) || "undo".equals(token) || "followOff".equals(token) || "micOff".equals(token)
        || "endTurn".equals(token) || "wakeUp".equals(token) || "wakeDown".equals(token)
        || "wakeDefault".equals(token) || token != null && token.matches("wakeLevel:(0|[1-9][0-9]?|100)");
  }

  private static String resource(String id) {
    if (id.startsWith("brightnessLevel:") || id.endsWith("Bright") || id.equals("brighter") || id.equals("dimmer")) return "screen";
    if (id.startsWith("volume") || id.equals("mute") || id.equals("unmute")) return "audio";
    if (id.startsWith("history")) return "history";
    if (id.startsWith("pick:")) return "pick";
    if (id.equals("bedTrace") || id.equals("bedHide")) return "bedLine";
    if (id.equals("ptcTrace") || id.equals("ptcHide")) return "ptcLine";
    if (id.equals("codeOpen") || id.equals("codeClose")) return "code";
    // A second destination would immediately hide the first. Keep reports, chart controls
    // and number selection composable with one destination.
    if (id.equals("camera") || id.equals("cameraClose") || id.equals("live") || id.equals("snapshot")
        || id.equals("files") || id.equals("timelapses") || id.startsWith("settings") || id.equals("voice")
        || id.equals("control") || id.equals("filament") || id.equals("home") || id.equals("alerts")
        || id.equals("modelSettings") || id.equals("voiceGuide") || id.equals("goBack")) return "destination";
    if (id.equals("showNumbers") || id.equals("hideNumbers")) return "numbers";
    return id;
  }

  static boolean valid(String[] steps, boolean remote) {
    if (steps == null || steps.length == 0 || steps.length > LIMIT) return false;
    Set<String> seen = new HashSet<>();
    for (int i = 0; i < steps.length; ++i) {
      String token = steps[i];
      if (!allowed(token, remote) || !seen.add(resource(token))) return false;
      if (i < steps.length - 1 && "showNumbers".equals(token)) return false;
    }
    return true;
  }

  // Called only after the full, non-vetoed transcript has missed the single-command grammar.
  // An unknown clause invalidates the whole local plan. No execution while recognizing a prefix.
  static String compose(VoiceLanguage lang, String raw, String previous) {
    String text = VoiceLanguage.normalize(raw);
    if (text.isEmpty() || VETO.matcher(text).find()) return null;
    text = text.replaceFirst("^(?:请你?|麻烦你?)?(?:帮我|给我|替我)", "");
    Matcher pair = GROUP.matcher(text);
    if (pair.matches() && text.contains("亮度") && (text.contains("音量") || text.contains("声音"))) {
      return pair.group(1).endsWith("高") ? "brighter,volumeUp" : "dimmer,volumeDown";
    }
    if (text.startsWith("先")) text = text.substring(1);
    else if (text.startsWith("first ")) text = text.substring(6);
    String[] parts = JOIN.split(text, -1);
    if (parts.length < 2 || parts.length > LIMIT) return null;
    String[] steps = new String[parts.length];
    for (int i = 0; i < parts.length; ++i) {
      String part = parts[i].trim();
      if (part.isEmpty()) return null;
      steps[i] = lang.resolve(part, null, i == 0 ? previous : null);
    }
    if (!valid(steps, false)) return null;
    return steps[0] + "," + steps[1] + (steps.length == 3 ? "," + steps[2] : "");
  }

  // Small fixed grammar instead of Android's lenient JSONObject parser. This also rejects
  // duplicate fields, trailing text, escapes, extra arguments, code fences and partial JSON.
  private static final String S = "[ \\t\\n\\r]*";
  private static final String VERSION = "\"version\"" + S + ":" + S + "1";
  private static final String ITEM = "\"[a-zA-Z][a-zA-Z0-9]{0,27}(?::[0-9]{1,3})?\"";
  private static final String ARRAY = "\"actions\"" + S + ":" + S + "\\[" + S
      + "(" + ITEM + "(?:" + S + "," + S + ITEM + "){0,2})" + S + "\\]";
  private static final Pattern WIRE = Pattern.compile(S + "\\{" + S + "(?:" + VERSION + S + "," + S
      + ARRAY + "|" + ARRAY + S + "," + S + VERSION + ")" + S + "\\}" + S);

  static String[] parse(String content) {
    if (content == null || content.length() > 512) return null;
    Matcher m = WIRE.matcher(content);
    if (!m.matches()) return null;
    String[] steps = (m.group(1) == null ? m.group(2) : m.group(1)).replaceAll("[ \\r\\t\\n\"]", "").split(",", -1);
    return valid(steps, true) ? steps : null;
  }

  static boolean confirms(String text) {
    switch (VoiceLanguage.normalize(text)) {
      case "确认执行": case "确认这个计划": case "执行计划": case "execute plan": case "confirm plan":
      case "confirm execution": case "execute the plan": return true;
      default: return false;
    }
  }
}
