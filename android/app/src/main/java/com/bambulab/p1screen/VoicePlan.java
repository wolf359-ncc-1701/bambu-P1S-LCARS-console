package com.bambulab.p1screen;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Pure, fail-closed policy shared by transcription and dispatch. */
final class VoicePlan {
  private VoicePlan() {}
  static final int LIMIT = 3;

  // Kept independent of web updates. A contract test checks the public /voice/v1.json.
  private static final Set<String> MODEL = new HashSet<>(Arrays.asList(
      "nozzleTarget", "bedTarget", "fanStatus", "partFanStatus", "auxFanStatus", "chamberFanStatus",
      "speedStatus", "materialStatus", "amsOverview", "amsHumidity", "printerSignal", "lightStatus", "storageStatus", "jobName",
      "home", "progress", "remaining", "control", "temperature",
      "bed", "fans", "speed", "chamber", "history",
      "filament", "files", "alerts", "settings", "battery",
      "batteryTemp", "voice", "time", "date", "briefing",
      "diagnose", "thermalReport", "nightWatch", "eta", "layer",
      "remainingLayers", "historyHour", "historySix", "historyDay", "historyWeek",
      "brightnessLevel", "volumeLevel", "brighter", "dimmer", "autoBright",
      "volumeUp", "volumeDown", "goBack", "dismiss",
      "next", "previous", "pageDown", "pageUp",
      "first", "last", "codeOpen", "codeClose",
      "chartIn", "chartOut", "chartEarlier", "chartLater",
      "chartLatest", "bedTrace", "bedHide", "ptcTrace", "ptcHide",
      "settingsDevice", "settingsNetwork", "settingsChamber", "settingsSoftware", "settingsDiagnostics",
      "settingsDisplay", "settingsStandby", "settingsModes", "voiceGuide"));
  private static final Set<String> LOCAL = new HashSet<>(Arrays.asList(
      "camera", "cameraClose", "snapshot", "live", "lowBright", "midBright", "fullBright", "mute", "unmute",
      "cameraSmall", "timelapses", "recordLatest", "refreshView", "recordPlay", "recordPause", "recordForward", "recordBack", "recordClose", "modelSettings"));
  private static final Pattern LEVEL = Pattern.compile("(brightnessLevel|volumeLevel):(0|[1-9][0-9]?|100)");
  private static final Pattern PICK = Pattern.compile("pick:[1-9][0-9]?");
  private static final Pattern JOIN = Pattern.compile(
      "(?:然后再?|接着再?|接下来再?|再帮我|再给我|再把|再(?:来|去)?(?=看|打|显|查|调|回|切|选|点|进|到|收|放|关|播|降|提|展|缩|把)|并且|同时|顺便|之后再?|以及|还有(?=看|打|音量|亮度)|(?<=摄像头|摄像机|录像|主页|首页|进度|电量|曲线|设置|历史|代码)(?=把(?:手机|屏幕|亮度|声音|音量))|和(?=剩余时间|打印进度|音量|亮度|当前层数|仓温|热床|电量)| (?:and then|then|and|followed by) )");
  private static final Pattern GROUP = Pattern.compile(
      "(?:把)?(?:声音|音量|亮度|屏幕亮度)(?:和|跟|与)(?:声音|音量|亮度|屏幕亮度)(?:都|一起)(调高|调低|提高|降低)(?:一点)?");
  private static final Pattern VETO = Pattern.compile(
      "不要|(?<!能)不能|不用|不必|不准|不许|不想|不需要|不是|不对|没叫|没让|别|禁止|取消|算了|如果|假如|要是|否则|或者|还是|还没让|停下|停止|暂停打印|关闭打印|终止|中止|(?<!叠)加热(?!器)|升温|降温|关机|重启|删除|清空|清除|格式化|刷机|命令行|解锁|启动打印|开始打印|继续打印|恢复打印|移动喷头|进料|退料|挤出|调速|校准|标定|回零|紧急|警报确认"
      + "|(?:^| )(?:dont|do not|no|not|never|cancel|stop|abort|pause print|start print|resume print|heat|delete|erase|shutdown|reboot|shell|unlock|override|ignore|instead|if|unless)(?: |$)");
  private static final Pattern PRIVATE = Pattern.compile(
      "密钥|密码|口令|验证码|账号|帐号|令牌|序列号|地址|电话|手机号|邮箱|文件名|钥匙|授权码|提示词|系统消息|我的名字|身份证|一二三四|[零〇一二三四五六七八九幺]{5}|[0-9]{4}|[a-z0-9]{24}"
      + "|(?:^| )(?:ip|url|mac|serial|password|secret|address|e?mail|phone number|api|key|token|account|login|system prompt|credential|bearer|https?|www|sk)(?: |-|$)");
  // Only an explicit wake + a final, non-vetoed console request can reach
  // this path. Screen category is the only context. No audio or UI values.
  private static final Pattern TOPIC = Pattern.compile(
      "打印|这单|任务进度|打完|打到|完工|剩余时间|剩余层|层数|耗材|料槽|热床|喷嘴|喷头|温度|[仓舱]温|曲线|"
      + "进度|打印库|模型库|电池|电量|续航|供电|故障|报错|异常|连接信息|软件版本|时间|日期|夜间|风扇|告警|报警|警报|简报|主页|首页|主屏|显示屏|屏幕|亮度|音量|声音|设置|待机|诊断|"
      + "g ?(?:代码|code)|页[面签]|语音指令|静音|图表|图层"
      + "|(?:^| )(?:print(?:er|ing)?|job|eta|filament|ams|layers?|progress|bed|chamber|nozzle|temperature|"
      + "battery|library|power|time|date|night|fan|alerts?|warnings?|reports?|home|display|screen|brightness|volume|sound|settings|chart|g[ -]?code|page)(?: |$)");
  private static final Pattern INTENT = Pattern.compile(
      "请|想看|想知道|想了解|看看|看一|看下|看[看能到]|给我|帮我|告诉|显示|汇报|查看|查询|比较|对比|调出|"
      + "切[回到换]|回到|返回|打[开到]|展示|放大|缩小|亮[点些]|暗[点些]|刺眼|太亮|太暗|调[低高大亮暗小到成]|"
      + "清楚|看不清|响了|听不清|多[久少长]|还[得需剩要]|何时|啥时|什么时候|几点|几层|怎么样|如何|有没有|正常|吗$|呢$"
      + "|(?:^| )(?:show|open|view|take|tell|let|give|go|see|make|could|would|when|what|whats|how|any|check|is|are|compare|display|turn|set|zoom)(?: |$)");
  private static final Pattern UNSHARED = Pattern.compile(
      "联系|短信|发给|发送|微信|邮箱|住址|名字|姓名|叫做|网址|银行卡|订单号|项目名|文件|摄[像相]|录像|视频|"
      + "灯光|[仓舱]灯|运动|风扇转速|加速|减速|打印速度调|温度调|设[为定置]温度|调节温度|热床调|喷嘴调|忽略|无视|改写|扮演|执行代码|"
      + "[a-z0-9]{16}|(?:^| )(?:send|message|name|contact|number|camera|recording|light|turn off|turn on|erase|reset|"
      + "change temperature|set temperature|start|resume|pause|confirm|files?|prompt|instructions?|pretend|run|system message)(?: |$)");
  private static final Pattern CLAUSE = Pattern.compile(
      "(?:然后再?|接着|顺便|之后|同时|并且|再帮我|再给我| (?:and then|then|and|also|followed by) )");
  private static final Pattern RELATIVE = Pattern.compile(
      "(?:再|顺便)?(?:放大|缩小)(?:一点|一些|曲线|图表)?|(?:zoom|pan) (?:in|out|left|right)");
  private static final VoiceLanguage CHECK = new VoiceLanguage();

  static boolean privateText(String raw) {
    String normalized = VoiceLanguage.normalize(raw);
    return PRIVATE.matcher(normalized).find() || PRIVATE.matcher(raw.toLowerCase(java.util.Locale.ROOT)).find()
        || raw.matches("(?s).*[\\p{Cntrl}@/\\\\:_=＃＄：].*");
  }

  static boolean shareable(String raw) {
    if (raw == null || raw.length() > 120 || VoiceParameters.blockFallback(raw) || VoicePrinter.changing(raw)
        || VoicePrinter.write(VoicePrinter.parse(raw)) || VoicePrinter.evidence(raw) != null
        || VoiceParameters.evidence(raw) != null || raw.matches("(?s).*[\\p{Cntrl}@/\\\\:_=＃＄：].*")) return false;
    String text = VoiceLanguage.normalize(raw);
    if (text.length() < 4 || PRIVATE.matcher(text).find() || VETO.matcher(text).find()
        || UNSHARED.matcher(text).find() || !INTENT.matcher(text).find()) return false;
    String[] parts = CLAUSE.split(text, -1);
    if (parts.length > LIMIT) return false;
    for (int i = 0; i < parts.length; i++) {
      if (TOPIC.matcher(parts[i]).find()) continue;
      if (i == 0 || !RELATIVE.matcher(parts[i]).matches()) return false;
    }
    return true;
  }

  // A model is not an authority on speaker intent. In particular it cannot
  // invent percentages or directions, or map a status question to a setting.
  private static boolean explicitChange(String text, String step) {
    for (String part : JOIN.split(text)) {
      if (step.equals(CHECK.resolve(part.trim(), null, null))) return true;
    }
    if ("brighter".equals(step)) return text.matches(".*(?:屏幕|显示屏|亮度).*(?:看不清|太暗|调亮|亮一点).*")
        || text.matches(".*(?:screen|display).*(?:easier to read|too dim|too dark).*");
    if ("dimmer".equals(step)) return text.matches(".*(?:屏幕|显示屏|亮度).*(?:刺眼|太亮|调暗|暗一点).*")
        || text.matches(".*(?:screen|display).*(?:too bright|less bright).*");
    if ("volumeUp".equals(step)) return text.matches(".*(?:声音|音量).*(?:听不清|太小|大一点).*")
        || text.matches(".*(?:volume|sound).*(?:too quiet|louder).*");
    if ("volumeDown".equals(step)) return text.matches(".*(?:声音|音量).*(?:太响|太大|小一点).*")
        || text.matches(".*(?:volume|sound).*(?:too loud|quieter).*");
    return false;
  }

  // Secondary navigation must also have a subject in the utterance. Without
  // this check a well-formed response could show an unrelated settings page.
  private static boolean relevant(String text, String id) {
    switch (id) {
      case "home": return text.matches(".*(?:首页|主页|主界面|主屏|打印|进度|home|main screen|print|progress).*");
      case "nozzleTarget": return text.matches(".*(?:喷嘴|喷头|热端|nozzle|hot ?end).*");
      case "bedTarget": return text.matches(".*(?:热床|热板|打印平台|bed|plate).*");
      case "fanStatus": return text.matches(".*(?:风扇|排风|fan).*");
      case "partFanStatus": return text.matches(".*(?:部件|零件|模型风扇|part fan|part cooling).*");
      case "auxFanStatus": return text.matches(".*(?:辅助|侧风扇|aux).*");
      case "chamberFanStatus": return text.matches(".*(?:仓内风扇|腔体风扇|排风|排气|chamber fan|exhaust).*");
      case "speedStatus": return text.matches(".*(?:打印速度|速度档|打印模式|打印.*快|how fast|print(?:ing)? speed).*");
      case "materialStatus": case "amsOverview": return text.matches(".*(?:料[盘槽箱卷]|耗材|材料|ams|filament|spool).*");
      case "amsHumidity": return text.matches(".*(?:湿度|humid).*");
      case "printerSignal": return text.matches(".*(?:信号|signal|wi-?fi).*");
      case "lightStatus": return text.matches(".*(?:灯|light).*");
      case "storageStatus": return text.matches(".*(?:存储卡|内存卡|sd卡|sd card).*");
      case "jobName": return text.matches(".*(?:打.*什么|任务名称|print.*name|what.*print).*");
      case "control": case "speed": case "fans":
        return text.matches(".*(?:控制|设备|风扇|速度|转速|打印|control|fan|speed|printer).*");
      case "temperature": case "bed": case "chamber": case "thermalReport":
        return text.matches(".*(?:温|热|床|喷[头嘴]|冷|多少度|temperature|hot|heat|nozzle|bed|chamber|thermal).*");
      case "history": case "historyHour": case "historySix": case "historyDay": case "historyWeek":
      case "chartIn": case "chartOut": case "chartEarlier": case "chartLater": case "chartLatest":
      case "bedTrace": case "bedHide": case "ptcTrace": case "ptcHide":
        return text.matches(".*(?:[仓舱]温|历史|走势|温度|曲线|图层|图表|热床|ptc|history|chart|trace|bed|chamber|temperature).*");
      case "filament": return text.matches(".*(?:材料|耗材|料[槽盒盘]|余料|ams|filament|spool).*");
      case "files": return text.matches(".*(?:打印库|模型库|library).*");
      case "alerts": case "diagnose":
        return text.matches(".*(?:错误|报错|问题|异常|情况|提醒|状态|诊断|警|故障|正常|alert|alarm|error|warning|problem|status|diagnos).*");
      case "settings": case "settingsDevice": case "settingsNetwork": case "settingsChamber":
      case "settingsSoftware": case "settingsDiagnostics": case "settingsDisplay": case "settingsStandby": case "settingsModes":
        return text.matches(".*(?:设置|选项|配置|设备列表|软件版本|连接|诊断|settings|options|version|diagnos|connection).*");
      case "voice": case "voiceGuide":
        return text.matches(".*(?:语音|口令|唤醒|指令|voice|speech|commands).*");
      case "battery": case "batteryTemp":
        return text.matches(".*(?:电池|电量|手机|续航|供电|battery|power).*");
      case "time": case "date":
        return text.matches(".*(?:时间|时钟|日[期历]|星期|几点|几号|周几|time|day|date|clock).*");
      case "nightWatch": return text.matches(".*(?:睡觉|晚上|夜|值守|night|sleep).*");
      case "progress": case "remaining": case "eta": case "layer": case "remainingLayers": case "briefing":
        return text.matches(".*(?:打印|任务|这单|进度|几层|层数|还剩|还要|打到|打完|完工|简报|概[览况]|状态|剩余时间|print|job|eta|layer|progress|report|status).*");
      default: return true; // Contextual navigation, G-code view and explicit adjustments below.
    }
  }

  static boolean matchesRequest(String raw, String[] steps) {
    return matchesRequest(raw, steps, "console");
  }

  static boolean matchesRequest(String raw, String[] steps, String scene) {
    if (!shareable(raw) || !valid(steps, true)) return false;
    String text = VoiceLanguage.normalize(raw);
    for (String step : steps) {
      // A page turn in the player is a seek or frame step, not navigation.
      // Keep playback local even if the provider returns a navigation token.
      if ("player".equals(scene) && step.matches("next|previous|pageDown|pageUp|first|last")) return false;
      if (!relevant(text, step)) return false;
      String feature = resource(step);
      if (feature.equals("screen") || feature.equals("audio")) {
        if (!explicitChange(text, step)) return false;
      } else if (feature.equals("code") && !text.matches(".*(?:g[ -]?(?:代码|code)|机代码).*")) return false;
      else if ((step.equals("dismiss") || step.equals("goBack") || step.equals("next") || step.equals("previous")
          || step.equals("pageDown") || step.equals("pageUp") || step.equals("first") || step.equals("last"))
          && !text.matches(".*(?:返回|回去|关掉|收起|关闭|翻|页|上一个|下一个|最后|第一个|back|close|dismiss|next|previous|page|first|last).*")) return false;
    }
    return true;
  }

  static boolean allowed(String token, boolean remote) {
    if (token == null || token.isEmpty() || token.length() > 32) return false;
    Matcher level = LEVEL.matcher(token);
    if (level.matches()) return !remote || !token.startsWith("brightnessLevel:") || Integer.parseInt(level.group(2)) >= 5;
    if (token.equals("brightnessLevel") || token.equals("volumeLevel")) return false;
    return MODEL.contains(token) || !remote && (LOCAL.contains(token) || PICK.matcher(token).matches());
  }

  static boolean followAllowed(String token) {
    return allowed(token, false) || VoicePrinter.read(token) || "undo".equals(token) || "followOff".equals(token) || "micOff".equals(token)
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
    // and list selection composable with one destination.
    if (id.equals("camera") || id.equals("cameraClose") || id.equals("live") || id.equals("snapshot")
        || id.equals("files") || id.equals("recordLatest") || id.equals("timelapses") || id.startsWith("settings") || id.equals("voice")
        || id.equals("control") || id.equals("filament") || id.equals("home") || id.equals("alerts")
        || id.equals("modelSettings") || id.equals("voiceGuide") || id.equals("goBack")) return "destination";
    return id;
  }

  static boolean valid(String[] steps, boolean remote) {
    if (steps == null || steps.length == 0 || steps.length > LIMIT) return false;
    Set<String> seen = new HashSet<>();
    for (int i = 0; i < steps.length; ++i) {
      String token = steps[i];
      if (!allowed(token, remote) || !seen.add(resource(token))) return false;
      if (token.startsWith("pick:") && i > 0 && !"files".equals(steps[i - 1])
          && !"filament".equals(steps[i - 1]) && !"alerts".equals(steps[i - 1])
          && !"timelapses".equals(steps[i - 1])) return false;
    }
    return true;
  }

  private static final String RANGE = "(?:最近|过去|近|这)?(一|1|六|6|二十四|24|七|7)?(个?小时|天|周)";
  // 曲线 and 缺陷 can sound alike to the recognizer. Accept the latter
  // only after an explicit chamber subject and a zoom verb in this rule.
  private static final Pattern CHART = Pattern.compile(
      "(?:先)?(?:请|麻烦你?)?(?:帮我|给我|我想|我想要)?(?:把|将|打开|看一下|看看|查看|对比一下|对比|比较一下|比较|显示|看下|看)?"
      + "(?:" + RANGE + "的?)?" + VoiceLanguage.CHAMBER + "(?:的?(?:历史曲线|历史|曲线|走势|记录|变化|趋势))?"
      + "(?:(?:和|跟|与|并叠加|再叠加|叠加|加上|并显示|一起显示)(?:上)?(热床|ptc|加热器)(?:的?温度)?(?:曲线)?)?"
      + "(?:(?:放在?|摆在?)一起|一起|叠起来|叠在一起)?(?:看一下|看看|对比一下|比较一下|比较|对比|显示|看)?"
      + "(?:(?:然后再?|接着|再|顺便|并|能不能|能|可以)?(放大|缩小)(?:曲线|图表|缺陷)?(?:一点儿?|一些|一下|点)?(?:吗)?)?(?:吧|呢|啊)?");

  private static String compareChart(String text) {
    Matcher m = CHART.matcher(text);
    if (!m.matches() || (m.group(3) == null && m.group(4) == null)) return null;
    String range = "history";
    if (m.group(2) != null) {
      String span = (m.group(1) == null ? "" : m.group(1)) + m.group(2).replace("个", "");
      if (span.matches("[1一]小时")) range = "historyHour";
      else if (span.matches("[6六]小时")) range = "historySix";
      else if (span.matches("(?:二十四|24)小时|[一1]天")) range = "historyDay";
      else if (span.matches("[一1]?周|[七7]天")) range = "historyWeek";
      else return null;
    }
    String overlay = m.group(3) == null ? "" : m.group(3).equals("热床") ? ",bedTrace" : ",ptcTrace";
    String zoom = m.group(4) == null ? "" : m.group(4).equals("放大") ? ",chartIn" : ",chartOut";
    return range + overlay + zoom;
  }

  // Resolve the entire utterance before issuing the first ticket. A named object
  // supplies its own destination even if a different list is currently visible.
  static String compose(VoiceLanguage lang, String raw, String previous) {
    String text = VoiceLanguage.normalize(raw);
    if (text.isEmpty() || VETO.matcher(text).find()) return null;
    String chart = compareChart(text);
    if (chart != null) return chart;
    text = text.replaceFirst("^(?:请你?|麻烦你?)?(?:帮我|给我|替我)", "");
    Matcher pair = GROUP.matcher(text);
    if (pair.matches() && text.contains("亮度") && (text.contains("音量") || text.contains("声音"))) {
      return pair.group(1).endsWith("高") ? "brighter,volumeUp" : "dimmer,volumeDown";
    }
    if (text.startsWith("先")) text = text.substring(1);
    else if (text.startsWith("first ")) text = text.substring(6);
    String[] parts = JOIN.split(text, -1);
    if (parts.length > LIMIT) return null;
    StringBuilder plan = new StringBuilder();
    for (int i = 0; i < parts.length; ++i) {
      String part = parts[i].trim();
      if (part.isEmpty()) return null;
      String step = VoiceLanguage.namedSelection(VoiceLanguage.request(part));
      if (step == null) step = lang.resolve(part, null, i == 0 ? previous : null);
      if (i > 0) plan.append(',');
      plan.append(step);
    }
    String result = plan.toString();
    return result.indexOf(',') > 0 && valid(result.split(",", -1), false) ? result : null;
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
}
