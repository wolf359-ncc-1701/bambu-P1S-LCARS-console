package com.bambulab.p1screen;

import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Offline, one utterance per turn. The caller supplies the recent action and owns its expiry. */
final class VoiceLanguage {
  private static final String UNKNOWN = "unknown", CANCEL = "cancel";

  // The lamp and all VoiceTurn.leavesConsole actions require the final two-stream vote.
  private static final Set<String> GUARDED = new HashSet<>(Arrays.asList(
      "lightOn", "lightOff", "phoneSettings", "wifiSettings", "bluetoothSettings",
      "volumeSettings", "displaySettings", "batterySettings", "clockApp", "calculator", "phoneCamera"));
  private static final Set<String> READ_ONLY = new HashSet<>(Arrays.asList(
      "progress", "remaining", "temperature", "bed", "chamber", "history", "filament", "alerts",
      "battery", "batteryTemp", "time", "date", "briefing", "diagnose", "thermalReport",
      "nightWatch", "eta", "layer", "remainingLayers", "historyHour", "historySix", "historyDay",
      "historyWeek", "timelapses", "settingsChamber", "voiceGuide",
      "settingsDisplay", "settingsDevice", "settingsNetwork", "settingsSoftware", "settingsDiagnostics",
      "settingsStandby", "settingsModes", "codeOpen", "codeClose"));
  private static final Set<String> LOCAL = new HashSet<>(Arrays.asList(
      "home", "progress", "remaining", "control", "temperature", "bed", "fans", "speed",
      "chamber", "history", "filament", "files", "alerts", "settings", "battery", "batteryTemp",
      "voice", "camera", "cameraClose", "live", "snapshot", "standby", "wake", "brighter", "dimmer",
      "autoBright", "lowBright", "midBright", "fullBright", "volumeUp", "volumeDown", "mute",
      "unmute", "mediaPlay", "mediaPause", "mediaNext", "mediaPrevious", "time", "date", "micOff",
      "cuesOn", "cuesOff", "replyOn", "replyOff", "briefing", "diagnose", "thermalReport",
      "nightWatch", "eta", "layer", "remainingLayers", "historyHour", "historySix", "historyDay",
      "historyWeek", "undo", "goBack", "dismiss", CANCEL,
      "next", "previous", "pageDown",
      "pageUp", "first", "last", "refreshView", "codeOpen",
      "codeClose", "cameraSmall", "timelapses", "recordLatest", "recordPlay", "recordPause",
      "recordForward", "recordBack", "recordClose", "chartIn", "chartOut",
      "chartEarlier", "chartLater", "chartLatest", "bedTrace", "bedHide",
      "ptcTrace", "ptcHide", "settingsDevice", "settingsNetwork", "settingsChamber",
      "settingsSoftware", "settingsDiagnostics", "settingsDisplay", "settingsStandby", "settingsModes",
      "voiceGuide", "modelSettings", "followOn", "followOff", "wakeUp",
      "wakeDown", "wakeDefault", "stopRequest", "endTurn" ));

  static boolean executable(String key) {
    return key != null && !CANCEL.equals(key) && !"endTurn".equals(key)
        && (LOCAL.contains(key) || VoiceParameters.physical(key) || VoicePrinter.executable(key)
        || "chamberTarget".equals(key) || GUARDED.contains(key) || fileToken(key)
        || key.matches("(?:brightnessLevel|volumeLevel|wakeLevel):(?:0|[1-9][0-9]?|100)|pick:[1-9][0-9]?"));
  }

  private final Map<String, String> catalog = new HashMap<>();
  // Exact bilingual report examples qualify for local routing after final
  // recognition. Keeping them separate avoids changing parsing or endpointing.
  private final Set<String> reportPhrases = new HashSet<>();

  // Only reversible navigation and complete questions may take a shorter
  // endpoint. The general printer report parser also accepts substrings,
  // so qualify those reports with a whole-utterance pattern here.
  private static final Pattern QUICK_REPORT = Pattern.compile(
      "(?:(?:现在|当前)?(?:正在打印什么|打印的是什么|用的什么耗材|正在用什么耗材|"
      + "(?:打印速度|料箱湿度|机箱风扇|辅助风扇|部件风扇|零件风扇|三个风扇|风扇|"
      + "(?:喷嘴|喷头|热床|仓温|舱温)(?:的?目标)?(?:温度)?)"
      + "(?:现在)?(?:是|各开了|开了|有)?(?:多少度?|几度|几档)|[一二三四1-4]号料槽还剩多少)|"
      + "(?:what is|whats) (?:printing|the print speed|the current filament|the ams humidity))");

  String quickAction(String raw) {
    String text = normalize(raw);
    if (text.isEmpty() || text.length() > 48 || VETO.matcher(text).find() || CORRECTION.matcher(text).find()) return null;
    String id = resolve(raw, null, null);
    if (VoicePrinter.read(id)) return QUICK_REPORT.matcher(query(request(text))).matches() ? id : null;
    if (READ_ONLY.contains(id) || NAVIGATION.contains(id) || "home".equals(id)
        || "camera".equals(id) || "cameraClose".equals(id) || "settings".equals(id)
        || "chamberTarget".equals(id)) return id;
    return null;
  }

  // A chart destination is often the first half of a spoken plan. The
  // streaming decoder may still be holding "然后" even after a stable pause.
  static boolean canEndEarly(String readback, int quietMs) {
    return readback != null && quietMs >= 680 && !CHART_CONTEXT.contains(readback);
  }

  // This is a routing decision on the final transcript, never an authorization
  // to dispatch. No keyword-only rescue, unresolved slot, pronoun or sequence.
  boolean direct(String raw, String action) {
    if (!executable(action) || raw == null || raw.isEmpty() || raw.length() > 96) return false;
    if (VoicePrinter.write(action)) return action.equals(VoicePrinter.parse(raw));
    if (VoiceParameters.physical(action)) {
      // Sound-alike nouns, corrections and question particles keep the second pass.
      if (VoiceParameters.veto(raw) || VoiceParameters.question(raw)
          || raw.matches(".*(?:[苍沧参餐][温问瘟]|[仓舱]瘟|[吊钓掉射]到).*")) return false;
      return action.equals(VoiceParameters.parse(raw));
    }
    String text = normalize(raw);
    if (VoicePrinter.read(action) && reportPhrases.contains(text)) return action.equals(VoicePrinter.parse(raw));
    // This complete command means unmute. A bare 取消 or a longer veto still wins.
    if ("unmute".equals(action) && "取消静音".equals(text)) return action.equals(resolve(raw, null, null));
    if (text.isEmpty() || CORRECTION.matcher(text).find() || VETO.matcher(text).find()) return false;
    if (VoicePrinter.read(action)) return action.equals(quickAction(raw));
    return action.equals(resolve(raw, null, null));
  }

  void add(String id, String phrase) {
    if (VoicePrinter.read(id) || "trayInfo".equals(id)) {
      String report = normalize(phrase);
      if (!report.isEmpty()) reportPhrases.add(report);
      return;
    }
    // Numeric examples in natural.json go through the same range-checked grammar as novel values.
    if (!LOCAL.contains(id) && !GUARDED.contains(id)) return;
    String text = normalize(phrase);
    if (text.isEmpty()) return;
    String old = catalog.get(text);
    catalog.put(text, old == null || id.equals(old) ? id : UNKNOWN);
  }

  private static boolean letter(char c) {
    return c >= 'a' && c <= 'z';
  }

  private static boolean digit(char c) {
    return c >= '0' && c <= '9';
  }

  // Keep English word boundaries. Never erase a sign, a decimal point or an unknown character
  // to salvage a valid command from a longer string.
  static String normalize(String input) {
    if (input == null || input.length() > 160) return "";
    StringBuilder out = new StringBuilder(input.length());
    boolean space = false;
    char last = 0, separator = 0;
    for (int i = 0; i < input.length(); i++) {
      char c = input.charAt(i);
      if (c >= '！' && c <= '～') c -= 0xfee0;
      if (c >= 'A' && c <= 'Z') c += 'a' - 'A';
      if (Character.isWhitespace(c)) { space = true; continue; }
      if (",.!?。、".indexOf(c) >= 0) {
        separator = separator == 0 ? c : '.';
        space = true;
        continue;
      }
      if ((c == '\'' || c == '’') && letter(last)) continue;
      if (!letter(c) && !digit(c) && (c < '一' || c > '鿿') && c != '%' && c != '-') return "";
      if (separator != 0) {
        // Treat a comma directly after the wake word as a clause boundary, e.g.
        // “电脑，一小时仓温”. Keep rejecting separators inside a numeric value.
        boolean boundary = separator == ',' && (last == '对' || last == '是'
            || "电脑".contentEquals(out) || "computer".contentEquals(out));
        if (!boundary && (digit(c) || "零一二三四五六七八九十百两".indexOf(c) >= 0)) return "";
        if (letter(last) && letter(c) && number(out.substring(out.lastIndexOf(" ") + 1)) >= 0) return "";
      }
      if (space && last != 0 && (letter(c) || letter(last) || digit(c) && digit(last))) {
        out.append(' ');
      }
      out.append(c);
      last = c;
      space = false;
      separator = 0;
    }
    String text = out.toString();
    if (text.startsWith("电脑")) text = text.substring(2).trim();
    else if (text.startsWith("computer ")) text = text.substring(9);
    return text;
  }

  private static final Pattern VETO = Pattern.compile(
      "不要|不用|不必|不准|不许|不想|不需要|别|禁止|没有让|没让|没叫|算了|算啦|取消|停止打印|暂停打印"
      + "|(?:^| )(?:no|not|dont|never|cancel|stop printing|stop the print|never mind)(?: |$)");
  private static final Pattern STOP_REQUEST = Pattern.compile(
      "(?:停止|终止|中止)(?:当前|本次)?打印|(?:stop|abort) (?:printing|(?:the |this )?(?:print|print job))");
  private static final Pattern CORRECTION = Pattern.compile(
      "不对(?:应该是|我是说|是)?|不是是|说错了是?|算了| (?:no )?i mean | i meant |[不部]队是?");

  String resolve(String transcript, String keyword, String previous) {
    if (CANCEL.equals(keyword) || "veto".equals(keyword)) return CANCEL;
    String printer = VoicePrinter.parse(transcript);
    if (printer != null) {
      if (VoicePrinter.write(printer) && keyword != null) return CANCEL;
      return printer;
    }
    String parameter = VoiceParameters.parse(transcript);
    if (parameter != null) {
      if (VoiceParameters.physical(parameter) && keyword != null) return CANCEL;
      return parameter;
    }
    if (VoiceParameters.evidence(transcript) != null || VoicePrinter.evidence(transcript) != null)
      return keyword == null ? UNKNOWN : CANCEL;
    if (VoiceParameters.blockFallback(transcript)) return CANCEL;
    String text = normalize(transcript);
    if (text.isEmpty()) return UNKNOWN;
    // This is only a request for the existing touch-only dialog. It may
    // never be corrected, composed, confirmed or dispatched by a model.
    if (STOP_REQUEST.matcher(text).matches()) return keyword == null ? "stopRequest" : CANCEL;
    Matcher correction = CORRECTION.matcher(text);
    String action = correction.find() ? correct(text, correction) : single(text, previous);
    // One weak acoustic negative can occur inside 热不热 or 快进十秒. Limit the
    // seek exception to the full literal, never a correction, alias, or playback start.
    if ("uncertain".equals(keyword)) {
      if ("recordForward".equals(action) && ("快进十秒".equals(text) || "快进10秒".equals(text))) return action;
      return READ_ONLY.contains(action) ? action : CANCEL;
    }
    if (UNKNOWN.equals(action) || CANCEL.equals(action)) return action;
    if (GUARDED.contains(action)) return action.equals(keyword) ? action : CANCEL;
    // An Android-settings keyword can be the suffix of the longer console
    // destination. Only the in-app view may win this exact disagreement.
    if ("displaySettings".equals(keyword) && "settingsDisplay".equals(action) &&
        "打开显示设置".equals(text)) return action;
    if (keyword != null && !keyword.isEmpty() && !action.equals(keyword)
        && !("brightnessLevel".equals(keyword) && action.startsWith("brightnessLevel:"))
        && !("volumeLevel".equals(keyword) && action.startsWith("volumeLevel:"))) return CANCEL;
    return action;
  }

  private String single(String text, String previous) {
    if (VETO.matcher(text).find() && !text.equals("取消静音") && !text.equals("取消提示音")
        && !text.equals("取消语音回复")) return CANCEL;
    if (text.matches("(?:我|我们|打印|这单|这次打印)?(?:还需要|还得|还要|剩下)(?:多久|多长时间|多少时间)(?:才能|能|可以)?(?:打完|完成|结束)?")) return "remaining";
    String action = catalog.get(text);
    if ("stopRequest".equals(action)) return CANCEL;
    // The transcriber writes 舱灯 for 仓灯. Keep exact word boundaries and
    // require the same dual acoustic vote as the original spelling.
    if (action == null && text.endsWith("舱灯")) action = catalog.get(text.replace("舱灯", "仓灯"));
    // English singular forms are common in the streaming decoder.
    if (action == null && (text.endsWith(" setting") || text.endsWith(" control") ||
        text.equals("show alert") || text.equals("show alarm"))) action = catalog.get(text + "s");
    return action == null ? local(text, previous) : action;
  }

  // Some English final phonemes arrive after the streaming cutoff. Only recover
  // these complete phrases when *both* keyword alignments independently agree.
  // No prefix search, numeric edits, external launches, or printer controls.
  static String clipped(String transcript, String agreement) {
    if (agreement == null) return UNKNOWN;
    String action;
    switch (normalize(transcript)) {
      case "time remain": action = "remaining"; break;
      case "show me the print progres": case "print progres": action = "progress"; break;
      case "engineer": action = "control"; break;
      case "chamber temper": case "chamber temperat": action = "chamber"; break;
      case "prince speed": action = "speed"; break;
      case "mute audi": action = "mute"; break;
      case "restore volum": action = "unmute"; break;
      default: return UNKNOWN;
    }
    return action.equals(agreement) ? action : UNKNOWN;
  }

  // Require two independently understood clauses. Never truncate a negative, a dangerous
  // request or an unrecognized prefix just because the speaker said "I mean" afterwards.
  private String correct(String text, Matcher marker) {
    int start = marker.start(), end = marker.end();
    if (start == 0 || end == text.length() || marker.find()) return CANCEL;
    String first = single(text.substring(0, start).trim(), null);
    if (UNKNOWN.equals(first) || CANCEL.equals(first) || GUARDED.contains(first)) return CANCEL;
    String rest = text.substring(end).trim();
    boolean uncertain = text.startsWith("不队", start) || text.startsWith("部队", start);
    if (!uncertain && !text.startsWith("算了", start)) {
      // A changed object can inherit the requested direction, never an arbitrary action.
      int target = DISPLAY.matcher(rest).matches() || "量度".equals(rest) ? SCREEN
          : SOUND.matcher(rest).matches() ? AUDIO : 0;
      if (target != 0) {
        if ("brighter".equals(first) || "volumeUp".equals(first)) return change(target, true);
        if ("dimmer".equals(first) || "volumeDown".equals(first)) return change(target, false);
      }
    }
    String result = single(rest, null);
    if (UNKNOWN.equals(result) && !uncertain && !text.startsWith("算了", start)
        && PRIOR_LEVEL.matcher(first).matches() && !rest.isEmpty()) {
      // Only a complete, range-checked number can replace an earlier explicit value.
      result = level((letter(rest.charAt(0)) ? "set it to " : "调到") + rest, axis(first));
    }
    // An acoustic near-match for 不对 can only redirect a query or return to the home page.
    if (uncertain && !"home".equals(result) && !result.equals(QUESTIONS.match(query(rest)))) return CANCEL;
    return GUARDED.contains(result) || UNKNOWN.equals(result) ? CANCEL : result;
  }

  private static final Pattern REQUEST = Pattern.compile(
      "(?:麻烦你?|请你?|能不能|可不可以|可以)?(?:帮我|给我|让我|我想要?|替我)"
      + "|麻烦你?|请你?|能不能|可不可以|please |i (?:want to |would like to |d like to )|id like to |(?:can|could|would) you (?:please )?");

  static String request(String text) {
    Matcher lead = REQUEST.matcher(text);
    int start = lead.lookingAt() ? lead.end() : 0;
    int end = text.length();
    if (text.endsWith(" please")) end -= 7;
    else if (end > 0 && "啊呀吧呢呗啦嘛哦".indexOf(text.charAt(end - 1)) >= 0) end--;
    return start < end ? text.substring(start, end) : "";
  }

  private String local(String text, String previous) {
    text = request(text);
    String id = catalog.get(text);
    if (id != null) return GUARDED.contains(id) || "stopRequest".equals(id) ? CANCEL : id;
    Matcher path = DESTINATION.matcher(text);
    if (path.matches()) {
      String target = catalog.get(path.group(1));
      if (target != null && NAVIGATION.contains(target)) return target;
    }
    String search = fileByName(text);
    if (search != null) return search;
    String shortcut = handsFree(text);
    if (shortcut != null) return shortcut;
    int context = axis(previous);
    if (UP.matcher(text).matches() || DOWN.matcher(text).matches()) {
      boolean up = UP.matcher(text).matches();
      if (CHART_CONTEXT.contains(previous)) return up ? "chartIn" : "chartOut";
      return change(context, up);
    }
    if (LEFT.matcher(text).matches()) {
      if ("progress".equals(previous) || "battery".equals(previous) || "filament".equals(previous)) return previous;
      if ("remaining".equals(previous) || "eta".equals(previous)) return "remaining";
      if ("layer".equals(previous) || "remainingLayers".equals(previous)) return "remainingLayers";
      // A bare "how much is left?" normally asks about this print. Recent
      // battery, filament or layer questions keep their own subject above.
      return "remaining";
    }
    String value = level(text, context);
    if (!UNKNOWN.equals(value)) return value;
    if (text.isEmpty()) return UNKNOWN;
    if (letter(text.charAt(0))) return ENGLISH.match(text);
    String command = COMMANDS.match(text);
    if (!UNKNOWN.equals(command)) return command;
    return QUESTIONS.match(query(text));
  }

  private static String query(String text) {
    Matcher look = LOOK.matcher(text);
    if (look.lookingAt()) {
      text = text.substring(look.end());
      if (POWER_WORD.matcher(text).matches()) return "电量";
    }
    return text;
  }

  // No substring scoring. Every rule consumes the whole request, including its object.
  private static final class Rule {
    final String id, expression;
    Rule(String id, String expression) {
      this.id = id;
      this.expression = expression;
    }
  }

  // Compile the alternatives once. One matcher per family instead of one per candidate.
  // Each rule owns one capture, so use only non-capturing groups inside the rule itself.
  private static final class Grammar {
    final Pattern pattern;
    final String[] ids;

    Grammar(Rule... rules) {
      ids = new String[rules.length];
      StringBuilder all = new StringBuilder();
      for (int i = 0; i < rules.length; i++) {
        ids[i] = rules[i].id;
        if (i > 0) all.append('|');
        all.append('(').append(rules[i].expression).append(')');
      }
      pattern = Pattern.compile(all.toString());
      if (pattern.matcher("").groupCount() != ids.length) throw new IllegalArgumentException("Nested capture");
    }

    String match(String text) {
      Matcher m = pattern.matcher(text);
      if (m.matches()) {
        for (int i = 0; i < ids.length; i++) if (m.start(i + 1) >= 0) return ids[i];
      }
      return UNKNOWN;
    }
  }

  // Strip navigation verbs only when the *entire* remaining object names
  // a known view. A partial name must never become a click or a device action.
  private static final Set<String> NAVIGATION = new HashSet<>(Arrays.asList(
      "settingsDevice", "settingsNetwork", "settingsChamber", "settingsSoftware", "settingsDiagnostics",
      "settingsDisplay", "settingsStandby", "settingsModes", "voiceGuide", "modelSettings", "voice",
      "history", "historyHour", "historySix", "historyDay", "historyWeek", "alerts", "timelapses",
      "fans", "speed", "files", "control", "filament", "thermalReport", "briefing", "battery", "layer"));
  private static final Pattern DESTINATION = Pattern.compile(
      "(?:(?:直接)?(?:进入|转到|[带代]我去|打开|显示|调出|跳转到|跳到|去|看下|看看|看一下|查看|切换到|切到|切回|返回)"
      + "(?:控制台的?|设置(?:里|里面|中)的?)?|(?:open|show|view|switch to|go to|take me to) (?:the )?)"
      + "(.{2,36}?)(?:页面|界面|这一页| screen| page)?");
  private static final Pattern LOOK = Pattern.compile(
      "看[看砍]|看一下|看一看|看下|查看一下|查看|看|查一下|查询|查查|调出|显示一下|显示|告诉我|问一下|知道");
  // Confusable syllables are scoped to their noun or operation. In particular none of
  // these substitutions can change a lamp or a phone command in the catalog.
  private static final Pattern POWER_WORD = Pattern.compile("(?:手机|电池)?[电店][量亮两]");
  static final String CHAMBER = "(?:[仓舱苍沧参餐][温瘟]|[仓舱]内温度|[仓舱]里(?:面)?的温度)";
  private static final String HISTORY = "(?:的)?(?:" + CHAMBER
      + "|温度|参问)(?:的)?(?:历史|曲线?|历史曲线|趋势|变化|历史变化|走势|怎么样|如何|波动大[吗马]?)?";
  private static final String PERIOD = "(?:最近|过去|近|最新|这)?";
  private static final String NOW = "(?:(?:现在|当前|目前)的?)?";
  private static final String JOB = "(?:这单|这个任务|这次(?:打印)?|这一单|这个模型|打印机|打印任务|打印)?";
  private static final String FINISH = "(?:打印完|打完|完成|结束|完工|打印完成|完成打印|好|拿到)";
  private static final String HEAT = "(?:现在)?的?(?:温度(?:是?多少度?|怎么样|如何)?|有?(?:多少度|几度|多热|热不热))";
  private static final Grammar QUESTIONS = new Grammar(
    new Rule("remaining", NOW + JOB + "(?:大概|估计|预计)?(?:还(?:需要|要|得|能有|剩下?|需|有)?)?"
        + "(?:再)?(?:等|跑|打印?)?(?:多久|多长时间|多少时间|几分钟|多少分钟|多少个小时|几个小时)"
        + "(?:(?:才|就)?(?:能|可以|会)?" + FINISH + ")?了?|剩余时间"),
    new Rule("progress", NOW + "(?:已经)?" + JOB
        + "(?:(?:打印?|大)到哪[里儿]?|打印?[得的]怎么样|打印?了(?:百分之)?多少|"
        + "任务完成多[少上]|完成了?(?:百分之)?多少|进度(?:是多少|怎么样|如何)?|打印进度)了?"),
    new Rule("eta", JOB + "(?:算算|算一下|大概|估计|预计)?(?:几点钟?|什么时候|啥时候)"
        + "(?:才)?(?:能|可以|会)?" + FINISH + "(?:了)?|预计(?:完成|结束)时间"),
    new Rule("layer", "(?:现在|当前)?(?:已经)?(?:打印?到|是)?(?:第几|几|哪一?)层了?|当前层数"),
    new Rule("remainingLayers", "(?:现在)?还(?:剩下?|有)(?:几|多少)层(?:没打印?|要打印?)?|剩余层数"),
    new Rule("thermalReport", NOW + "(?:(?:各个|各处|所有|全部|整体)的?温度(?:怎么样|如何)?"
        + "|温度(?:现在)?(?:怎么样|如何|情况|多少|总[览揽])了?)|现在多少度"),
    new Rule("temperature", NOW + "(?:喷嘴|喷头|喝嘴|和嘴)" + HEAT),
    new Rule("bed", NOW + "(?:热床|这床|热板|打印床)" + HEAT),
    new Rule("chamber", NOW + CHAMBER + "(?:现在)?(?:是?多少度?|怎么样|高吗)?|"
        + NOW + "(?:参观|三温|汤温)(?:现在)?(?:是?多少度|几度)|"
        + "(?:[仓舱](?:内|里(?:面)?)|箱子里(?:面)?|机箱里)" + HEAT),
    new Rule("history", "(?:" + CHAMBER + "|温度|参问)的?(?:历史(?:变化|曲线|记录)?|曲线|趋势|走势|变化)|历史曲线"),
    new Rule("historyHour", PERIOD + "(?:一|1)个?小时" + HISTORY),
    new Rule("historySix", PERIOD + "(?:六|6)个?小时" + HISTORY),
    new Rule("historyDay", PERIOD + "(?:一天|1天|全天|二十四个?小时|24个?小时)" + HISTORY),
    new Rule("historyWeek", PERIOD + "(?:一周|1周|这周|本周|七天|7天|一个星期)" + HISTORY),
    new Rule("battery", "(?:手机电池|手机|电池|电量)(?:电量)?(?:还剩下?|还有)多少(?:电量?|了)?|"
        + "(?:还剩下?|还有)多少电量?|(?:手机|电池)?电量(?:是多少|多少)?"),
    new Rule("batteryTemp", NOW + "(?:手机电池|电池|手机)" + HEAT),
    new Rule("filament", "(?:耗材|料)(?:还够吗|够不够|还剩下?多少|还有多少)?|还(?:有|剩)多少(?:料|耗材)"),
    new Rule("alerts", "(?:有没有|有)(?:报错|报警|异常报警|警报)吗?|(?:刚才|最近)?的?(?:报警|警报|报错)记录"),
    new Rule("briefing", "(?:来|给我)?(?:个|一份|一个)?(?:[舰剑]桥|状态)?简报|"
        + "汇报(?:一下)?(?:目前的|现在的|当前的)?(?:情况|状态|态势)|全局状态|整体情况|系统概览"),
    new Rule("diagnose", "(?:这是|刚才|现在)?(?:怎么回事|怎么了|出什么事了|什么情况|有问题吗|有异常吗)"),
    new Rule("voiceGuide", "(?:我|这里|你)?(?:都)?(?:能|可以)(?:说(?:些)?什么|做什么|干什么|干嘛)"
        + "|教我怎么用语音|(?:都)?支持(?:哪些|什么)(?:语音)?指令|语音帮助"),
    new Rule("voice", "语音(?:指令|设置)|与音设置"),
    new Rule("time", "(?:现在|当前)几点钟?了?|现在的时间|当前时间"),
    new Rule("date", "今天是?(?:星期几|周几|几月几号|几号)|今天的日期")
  );

  private static final String STEP = "(?:一点点|一些|一点儿?|一档|点儿?|点点)";
  private static final String SCREEN_NOUN = "(?:屏幕亮度|屏幕|亮度)";
  private static final String AUDIO_NOUN = "(?:媒体音量|音量|声音)";
  private static final String MODIFY = "(?:能不能|可以)?(?:再|稍微|给我)?(?:再)?";
  private static final String TOO = "(?:实在)?(?:太|有点|有些|有点儿|过于)";
  private static final Grammar COMMANDS = new Grammar(
    new Rule("brighter", "(?:把)?" + SCREEN_NOUN + MODIFY + "(?:调亮|调高|提高)" + STEP + "?"
        + "|(?:调量|吊亮|掉亮|调亮|照亮)屏幕?"
        + "|把?(?:屏幕)?亮度" + MODIFY + "调大" + STEP + "?"
        + "|" + MODIFY + "(?:调亮|调量|提高|调高)" + SCREEN_NOUN + STEP + "?"
        + "|(?:调高|提高)" + STEP + "亮度"
        + "|(?:屏幕|亮度)?" + MODIFY + "(?:调)?亮" + STEP
        + "|(?:这个)?" + SCREEN_NOUN + TOO + "暗了?|(?:屏幕)?太暗了?(?:我)?看不清楚?"),
    new Rule("dimmer", "(?:把)?" + SCREEN_NOUN + MODIFY + "(?:调暗|调低|降低)" + STEP + "?"
        + "|调按屏幕?"
        + "|把?(?:屏幕)?亮度" + MODIFY + "调小" + STEP + "?"
        + "|" + MODIFY + "(?:调暗|降低|调低)" + SCREEN_NOUN + STEP + "?"
        + "|(?:调低|降低)" + STEP + "亮度"
        + "|(?:屏幕|亮度)?" + MODIFY + "(?:调)?暗" + STEP
        + "|(?:屏幕|亮度|稍微)(?:再)?按" + STEP
        + "|(?:这个)?" + SCREEN_NOUN + TOO + "(?:亮|刺眼)了?"),
    new Rule("volumeUp", "(?:把)?" + AUDIO_NOUN + MODIFY + "(?:调高|提高|调大|增大|放大|开大|加大)" + STEP + "?"
        + "|" + MODIFY + "(?:调高|提高|调大|增大|加大)" + AUDIO_NOUN + STEP + "?"
        + "|(?:调高|调大|提高)" + STEP + AUDIO_NOUN
        + "|(?:" + AUDIO_NOUN + MODIFY + "(?:高|大)|(?:再)?大声)" + STEP
        + "|" + AUDIO_NOUN + "(?:" + TOO + "小了?|小了点)(?:我?听不清楚?)?|我?听不清楚?"),
    new Rule("volumeDown", "(?:把)?" + AUDIO_NOUN + MODIFY + "(?:调低|降低|调小|减小|放小|开小)" + STEP + "?"
        + "|" + MODIFY + "(?:调低|降低|调小|减小)" + AUDIO_NOUN + STEP + "?"
        + "|(?:调低|调小|降低)" + STEP + AUDIO_NOUN
        + "|(?:" + AUDIO_NOUN + MODIFY + "(?:小|低)|(?:再)?小声)" + STEP
        + "|" + AUDIO_NOUN + TOO + "大了?|太吵了?(?:小声" + STEP + ")?"),
    new Rule("home", "(?:回到|返回|切回|切换到|回|显示|打开)(?:主界面|主屏幕?|主页|首页)|接回主屏幕"),
    new Rule("goBack", "(?:回到|返回|切回|退回)?(?:刚才那个页面|上个页面|上一页|刚才那页)|退回去"),
    new Rule("nightWatch", "(?:我)?(?:要|准备|想)?睡觉?了|(?:切换到|切到|进入|开启|打开|开)?"
        + "(?:夜班模式|夜间[值职指][守手]|值守模式|夜间看板)"),
    new Rule("camera", "把(?:摄像头|相机|监控画面)(?:给我)?打开|(?:打开|调出|切换到)(?:打印机的?)?(?:摄像头|监控画面|监控|相机)"
        + "|(?:看看|看一下|看一看|看下|查看|看|调出|显示)(?:里面|(?:打印机|[仓舱])里(?:面)?的?(?:画面|情况)?"
        + "|(?:监控|实时监控)?画面|[它他]打印?[得的]怎么样了?|摄像头)"),
    new Rule("cameraClose", "把(?:摄像头|画面|监控)(?:给我)?(?:关掉|关闭|收起来|收起)|(?:收起|关闭|关掉|隐藏)(?:摄像头|监控|画面)"),
    new Rule("live", "(?:切换[到成城]|切到|用|打开)?实时(?:画面|模式|视频)"),
    new Rule("snapshot", "(?:切换[到成城]|切到|用|打开)?(?:定时|静态)?抓拍(?:模式)?"),
    new Rule("undo", "(?:撤销|撤回|还原|恢复)(?:刚才|上次|上一步)的?(?:调整|亮度|音量)|撤销调整|撤销")
  );

  private static final String LITTLE = "(?: a little| a bit| slightly)?";
  private static final String AMOUNT = "(?:a little |a bit |slightly )?";
  private static final String SCREEN_IS = "(?:(?:the |my |this )?(?:screen|display) is |its )";
  private static final String ASK = "(?:(?:show(?: me)?|tell me|whats|what is) )?(?:the )?";
  private static final String EN_HISTORY = ASK + "(?:chamber (?:temperature )?|temperature )history";
  private static final String EN_RANGE = EN_HISTORY + " (?:for|over) (?:the )?(?:last )?";
  private static final Grammar ENGLISH = new Grammar(
    new Rule("brighter", SCREEN_IS + "too (?:dark|dim)|(?:make (?:it|the screen) )?" + AMOUNT + "brighter"
        + "|(?:turn (?:the )?brightness up|increase (?:the )?brightness)" + LITTLE),
    new Rule("dimmer", SCREEN_IS + "too bright|(?:make (?:it|the screen) )?" + AMOUNT + "(?:dimmer|darker)"
        + "|(?:turn (?:the )?brightness down|lower (?:the )?brightness)" + LITTLE),
    new Rule("volumeUp", "i can barely hear (?:you|it)|(?:the volume is |its )too quiet|"
        + "(?:turn (?:the )?volume up|turn up (?:the )?volume|(?:raise|increase) (?:the )?volume)" + LITTLE
        + "|(?:make it )?" + AMOUNT + "louder"),
    new Rule("volumeDown", "(?:the volume is |its )too loud|"
        + "(?:turn (?:the )?volume down|turn down (?:the )?volume|(?:lower|decrease) (?:the )?volume)" + LITTLE
        + "|(?:make it )?" + AMOUNT + "quieter"),
    new Rule("remaining", "(?:know |tell me )?how (?:much time|long) (?:do we have |is )?(?:left|remaining)(?: on the print)?"
        + "|(?:know |tell me )?how (?:much longer|long) (?:does (?:this|the|my) print (?:need|have left)|"
        + "will (?:this|the|my) print take|do (?:i|we) (?:still )?have to wait)"
        + "|(?:know |tell me )?how long (?:until|till) (?:the print|my print|it) (?:is (?:done|finish(?:ed)?)|finishes)|time (?:left|remaining)"),
    new Rule("progress", "(?:show (?:me )?|whats |what is )?(?:the )?(?:print |printing )?progress|how far along is the print"),
    new Rule("eta", "when will (?:the print|it) (?:finish|be done)|what time will (?:it|the print) (?:finish|be done)"),
    new Rule("layer", "(?:what|which) layer (?:are we|is it) on|current layer"),
    new Rule("remainingLayers", "(?:how many layers (?:are )?|layers )(?:left|remaining)"),
    new Rule("thermalReport", "(?:show (?:me )?)?all (?:the )?temperatures|how hot is it|temperature report"),
    new Rule("temperature", ASK + "nozzle temperature|how hot is the nozzle|show temperature"),
    new Rule("bed", ASK + "(?:print )?bed temperature|how hot is the (?:print )?bed"),
    new Rule("chamber", ASK + "chamber temperature|how hot is (?:it in )?the chamber"),
    new Rule("history", EN_HISTORY),
    new Rule("historyHour", EN_RANGE + "(?:one |an |1 )?hour"),
    new Rule("historySix", EN_RANGE + "(?:six|6) hours"),
    new Rule("historyDay", EN_RANGE + "(?:(?:a |one )?day|(?:24|twenty[ -]four) hours)"),
    new Rule("historyWeek", EN_RANGE + "(?:(?:a |one )?week|(?:seven|7) days)"),
    new Rule("briefing", "(?:give me|show me) (?:a |the )?(?:status report|briefing|overview)|brief me"),
    new Rule("diagnose", "what(?:s| is) wrong|what happened|any problems"),
    new Rule("camera", "(?:show (?:me )?|open |view )(?:the )?(?:printer )?camera"),
    new Rule("cameraClose", "(?:close|hide) (?:the )?(?:printer )?camera"),
    new Rule("live", "(?:switch to|use) (?:the )?live (?:view|camera|mode)"),
    new Rule("snapshot", "(?:switch to|use) (?:the )?snapshot mode"),
    new Rule("home", "(?:go back to|return to|show) (?:the )?(?:main|home) screen"),
    new Rule("nightWatch", "(?:switch to|enter|start) (?:night watch|night shift)(?: mode)?"),
    new Rule("battery", "how much battery (?:is |do we have )?left|" + ASK + "battery level"),
    new Rule("batteryTemp", ASK + "(?:battery|phone) temperature|how hot is the battery"),
    new Rule("filament", "how much filament (?:is |do we have )?left|" + ASK + "filament(?: status)?"),
    new Rule("alerts", "(?:are there )?any (?:alerts|warnings|errors)|show (?:me )?(?:the )?alerts"),
    new Rule("voice", "(?:(?:open|show|go to) (?:the )?)?voice (?:settings?|controls?)"),
    new Rule("voiceGuide", "what can i (?:say|do here)|what commands (?:can i use|do you support)|show (?:me the commands|options?)"),
    new Rule("time", "what time is it(?: now)?|tell me the time"),
    new Rule("date", "what day is it(?: today)?|what(?:s| is) (?:todays|the) date"),
    new Rule("undo", "undo (?:the |my )?(?:last )?(?:adjustment|change)")
  );

  private static final Set<String> CHART_CONTEXT = new HashSet<>(Arrays.asList(
      "history", "historyHour", "historySix", "historyDay", "historyWeek", "chartIn", "chartOut",
      "chartEarlier", "chartLater", "chartLatest", "bedTrace", "bedHide", "ptcTrace", "ptcHide"));
  private static final int SCREEN = 1, AUDIO = 2;
  private static final Pattern UP = Pattern.compile(
      "(?:再|在|稍微)?(?:调|调得)?(?:大|高|多)" + STEP
      + "|(?:再)?(?:调高|调大|提高)|(?:a little |a bit )?(?:higher|more|bigger)|turn it up");
  private static final Pattern DOWN = Pattern.compile(
      "(?:再|稍微)?(?:调|调得)?(?:小|低|少)" + STEP
      + "|(?:再)?(?:调低|调小|降低)|(?:a little |a bit )?(?:lower|less|smaller)|turn it down");
  private static final Pattern LEFT = Pattern.compile(
      "(?:现在)?还(?:剩下?|有)多少了?|剩下多少|how much (?:is |do we have )?left");

  private static String change(int target, boolean up) {
    if (target == SCREEN) return up ? "brighter" : "dimmer";
    if (target == AUDIO) return up ? "volumeUp" : "volumeDown";
    return UNKNOWN;
  }

  private static final Pattern PRIOR_LEVEL = Pattern.compile("(brightnessLevel|volumeLevel):(?:0|[1-9][0-9]?|100)");

  private static int axis(String previous) {
    if (previous == null || previous.length() > 20) return 0;
    switch (previous) {
      case "brighter": case "dimmer": case "autoBright": case "lowBright": case "midBright":
      case "fullBright": return SCREEN;
      case "volumeUp": case "volumeDown": case "mute": case "unmute": return AUDIO;
      default:
        if (!PRIOR_LEVEL.matcher(previous).matches()) return 0;
        return previous.startsWith("volumeLevel:") ? AUDIO : SCREEN;
    }
  }

  private static final Pattern ZH_LEVEL = Pattern.compile(
      "(?:把|将)?(?:(屏幕亮度|亮度|屏幕)|(媒体音量|音量|声音))?(?:再|给我)?"
      + "(调到|调成|调至|设置为|设置成|设置到|设为|设成|设到|改到|改成|开到|降到|升到|到|掉到|射成|射程)?"
      + "(百分之)?([0-9零一二三四五六七八九十百两]{1,4})(成|%)?");
  private static final Pattern EN_LEVEL = Pattern.compile(
      "(?:(?:set|change|adjust|turn) )?(?:the )?(?:((?:screen |display )?brightness)"
      + "|((?:media )?volume|sound)|it) (?:(to|at) )?"
      + "([a-z]{3,9}(?:[ -][a-z]{3,7})??|[0-9]{1,3})( percent| ?%)?");
  private static final String[] SMALL = {"zero", "one", "two", "three", "four", "five", "six",
      "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
      "sixteen", "seventeen", "eighteen", "nineteen"};
  private static final String[] TENS = {"twenty", "thirty", "forty", "fifty", "sixty",
      "seventy", "eighty", "ninety"};
  private static final String DIGITS = "零一二三四五六七八九";

  static int number(String s) {
    if (digit(s.charAt(0))) {
      if (s.length() > 3 || s.length() > 1 && s.charAt(0) == '0') return -1;
      int n = 0;
      for (int i = 0; i < s.length(); i++) {
        if (!digit(s.charAt(i))) return -1;
        n = 10 * n + s.charAt(i) - '0';
      }
      return n;
    }
    if (letter(s.charAt(0))) {
      if ("one hundred".equals(s)) return 100;
      for (int i = 0; i < SMALL.length; i++) if (s.equals(SMALL[i])) return i;
      for (int i = 0; i < TENS.length; i++) {
        if (!s.startsWith(TENS[i])) continue;
        int n = (i + 2) * 10, length = TENS[i].length();
        if (length == s.length()) return n;
        if (s.charAt(length) != ' ' && s.charAt(length) != '-') return -1;
        String unit = s.substring(length + 1);
        for (int j = 1; j <= 9; j++) if (unit.equals(SMALL[j])) return n + j;
        return -1;
      }
      return -1;
    }
    if ("一百".equals(s)) return 100;
    if ("两".equals(s)) return 2;
    int ten = s.indexOf('十');
    if (ten < 0) return s.length() == 1 ? DIGITS.indexOf(s) : -1;
    if (ten > 1 || s.length() > ten + 2) return -1;
    int tens = ten == 0 ? 1 : DIGITS.indexOf(s.charAt(0));
    if (tens < 1) return -1;
    if (ten + 1 == s.length()) return tens * 10;
    int units = DIGITS.indexOf(s.charAt(ten + 1));
    return units > 0 ? tens * 10 + units : -1;
  }

  private static String level(String text, int context) {
    if (text.isEmpty()) return UNKNOWN;
    boolean english = letter(text.charAt(0));
    Matcher m = (english ? EN_LEVEL : ZH_LEVEL).matcher(text);
    if (!m.matches()) return UNKNOWN;
    int target = m.start(1) >= 0 ? SCREEN : m.start(2) >= 0 ? AUDIO : context;
    if (target == 0) return UNKNOWN;
    String spoken = m.group(english ? 4 : 5);
    int n = number(spoken);
    if (english) {
      if (m.start(3) < 0 && m.start(5) < 0) return UNKNOWN;
    } else {
      boolean unit = m.start(4) >= 0 || m.start(6) >= 0;
      String verb = m.group(3);
      if (verb == null && !unit && (n < 10 || m.start(1) < 0 && m.start(2) < 0)) return UNKNOWN;
      if (m.start(4) >= 0 && m.start(6) >= 0) return CANCEL;
      if (m.start(4) >= 0 && "百".equals(spoken)) n = 100;
      // ASR can drop the final 成 in 调成四成. Do not guess between 4% and 40%.
      if (!unit && n > 0 && n < 10 && !digit(spoken.charAt(0))) return UNKNOWN;
      if ("掉到".equals(verb) || "射成".equals(verb) || "射程".equals(verb)) {
        if (m.start(1) < 0 && m.start(2) < 0) return UNKNOWN;
        if (!unit && !"掉到".equals(verb)) return UNKNOWN;
      }
      if ("成".equals(m.group(6))) n *= 10;
    }
    if (n < 0 || n > 100) return CANCEL;
    return (target == SCREEN ? "brightnessLevel:" : "volumeLevel:") + n;
  }

  // Generic ordinals address the current semantic list only. A named object must
  // retain its destination and is handled by VoicePlan, never as a bare pick.
  private static final String NUM = "[一二三四五六七八九十两0-9]{1,3}";
  private static final String[] ORDINALS = {"first", "second", "third", "fourth", "fifth", "sixth",
      "seventh", "eighth", "ninth", "tenth"};
  private static final String ORDER = "(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)";
  private static final String SELECT = "(?:选中|选择?|打开|查看|看看?|切到|跳到)?";
  private static final String SELECT_EN = "(?:(?:select|choose|pick|open|show(?: me)?|view|go to) )?(?:the )?";
  private static final Pattern ORDINAL = Pattern.compile(
      SELECT + "第(" + NUM + ")(?:个|项|条|段)?|选择?(" + NUM + ")号?"
      + "|" + SELECT_EN + "(?:(?:item|number) ([a-z0-9 -]{1,15})|(" + ORDER + ")(?: one| item)?)");
  private static final Pattern NAMED = Pattern.compile(SELECT + "(?:第(" + NUM + ")"
      + "(个文件|条(?:警报|告警|报警|报错)|段(?:录像|视频|延时摄影)|个录像|卷耗材|个料槽)"
      + "|(?:a ?m ?s ?的?)? ?(?:第(" + NUM + ")(?:个)?(?:料?槽|槽位)|(" + NUM + ")号(?:料?槽|槽位)))");
  private static final String LIST = "(file?|(?:a ?m ?s )?slot|aler[t]?|warning|recording|timelapse)";
  private static final Pattern NAMED_EN = Pattern.compile(SELECT_EN + "(?:(" + ORDER + ") " + LIST
      + "|" + LIST + " (?:number )?([a-z0-9 -]{1,15}))");

  private static int ordinal(String word) {
    int index = Arrays.asList(ORDINALS).indexOf(word);
    return index >= 0 ? index + 1 : number(word);
  }

  static String namedSelection(String text) {
    Matcher m = NAMED.matcher(text);
    String list;
    int n;
    if (m.matches()) {
      String object = m.group(2);
      n = number(m.group(1) != null ? m.group(1) : m.group(3) != null ? m.group(3) : m.group(4));
      if ("个文件".equals(object)) list = "files";
      else if (object != null && object.startsWith("条")) list = "alerts";
      else if (object != null && (object.startsWith("段") || object.equals("个录像"))) list = "timelapses";
      else list = "filament";
    } else {
      m = NAMED_EN.matcher(text);
      if (!m.matches()) return null;
      String object = m.group(2) != null ? m.group(2) : m.group(3);
      n = ordinal(m.group(1) != null ? m.group(1) : m.group(4));
      if ("file".equals(object) || "fil".equals(object)) list = "files";
      else if (object.endsWith("slot")) list = "filament";
      else if (object.startsWith("aler") || object.equals("warning")) list = "alerts";
      else list = "timelapses";
    }
    return n > 0 && n <= 99 ? list + ",pick:" + n : null;
  }

  // A spoken search term is a label for a local list, never a path. Keep it
  // out of the model contract, generic multi-step grammar and stored context.
  // A spoken 叫 often decodes as 脚. Accept it only as the naming verb
  // in 打开叫…的文件. Never substitute characters inside the search term.
  private static final Pattern FIND_FILE = Pattern.compile(
      "(?:打开|查看|预览|找一下|找到|选中|搜索)(?:一下)?(?:名字里有|名字包含|文件名包含|名称里有|名为|叫做?|脚|名称包含)"
      + "([a-z0-9一-鿿 -]{2,38}?)的(?:打印)?文件|(?:打开|查看|预览|查找|搜索)(?:打印)?文件(?:名)? ?([a-z0-9一-鿿 -]{2,38})"
      + "|(?:find|show|open|preview|select) (?:the )?(?:print )?file (?:called |named |containing )?([a-z0-9 -]{2,36})");
  private static final Pattern TERM = Pattern.compile("[a-z0-9一-鿿][a-z0-9一-鿿 -]{0,34}[a-z0-9一-鿿]");
  private static final Pattern NOT_NAME = Pattern.compile(
      "然后|并且|顺便|接着|之后|再(?:打|选|看|放|调|去|开|关)|取消|删除|启动|开始|停止|关机|加热|暂停|"
      + "密码|密钥|第[一二三四五六七八九十两0-9]+|列表|设置|详情|(?:^| )(?:and|then|delete|print|stop|start|cancel|password|key|number)(?: |$)");
  static boolean fileToken(String key) {
    if (key == null || !key.startsWith("findFile:")) return false;
    String name = key.substring(9);
    return TERM.matcher(name).matches() && !NOT_NAME.matcher(name).find() && !VETO.matcher(name).find()
        && !name.matches("[0-9 -]+");
  }
  private static String fileByName(String text) {
    Matcher m = FIND_FILE.matcher(text);
    if (!m.matches()) return null;
    String name = m.group(1) != null ? m.group(1) : m.group(2) != null ? m.group(2) : m.group(3);
    String key = "findFile:" + name.trim();
    return fileToken(key) ? key : UNKNOWN;
  }

  private static final Pattern SENSITIVITY = Pattern.compile("^(?:把|将)?(?:唤醒词?)?灵敏度(.+)$");
  private static final Pattern SENSITIVITY_EN = Pattern.compile("^(?:set |change |adjust )?(?:the )?(?:wake )?sensitivity (.+)$");
  private static final String CODE = "(?:g ?-? ?(?:代码|code)|[机基鸡记句剧]代码)";
  private static final String HOME_CODE = "(?:(?:主页|首页|主屏幕?)(?:上|里)?的?)? ?" + CODE;
  private static final String EN_CODE = "(?:the )?g[ -]?code(?: on (?:the )?home (?:page|screen))?";
  private static final Pattern OPEN_CODE = Pattern.compile(
      "(?:看一下|看看|显示|展开|打开|查看|看|给我看|显示当前|查看当前|调出)?" + HOME_CODE
      + "|(?:把|将)?" + HOME_CODE + " ?(?:展开|打开|显示出来|展开来|调出来)|(?:show|expand|open) " + EN_CODE);
  private static final Pattern CLOSE_CODE = Pattern.compile(
      "(?:收起|关闭|隐藏|折叠)" + HOME_CODE + "|(?:把|将)?" + HOME_CODE
      + " ?(?:收起来?|关掉|关闭|隐藏|折叠(?:起来)?)|(?:hide|collapse|close) " + EN_CODE);
  private static final Pattern CHAMBER_SETTINGS = Pattern.compile(
      "(?:进入|调出|查看|看看|打开|切换到|切到|去)?" + CHAMBER + "的?(?:设置|配置)(?:面板|界面|页面)?");
  private static final Pattern LATEST = Pattern.compile(
      "(?:播放|打开|看看?|回放|调出)(?:本地)?(?:最新|最近)(?:的)?(?:一段|一个)?(?:的)?(?:本地)?(?:已?下载(?:好)?的?)?"
      + "(?:延时(?:摄影|录像|视频)|录像|视频)"
      + "|(?:play|watch|show me) (?:the )?(?:latest|newest|most recent) (?:local |downloaded )?"
      + "(?:recording|video|time ?lapse(?: video)?)");

  private static String handsFree(String text) {
    // Whole-utterance confusions from the on-device bilingual transcriber. Limit these to
    // display, list and player operations. No fuzzy edit distance, number guesses or control verbs.
    switch (text) {
      case "岩石摄影": case "延迟摄影": case "延时摄像": return "timelapses";
      case "参观设置": return "settingsChamber";
      case "现在达到几层了": return "layer";
      case "我们下一个": return "next";
      case "滚到底": case "翻到最下面": return "last";
      case "show co": return "codeOpen";
      case "欢迎回到顶部": return "first";
      case "整开句代码": case "shogi co": return "codeOpen";
      case "hi g co": return "codeClose";
      case "exit full scre": return "cameraSmall";
      case "play record": return "recordPlay";
      case "hideb trace": return "bedHide";
      case "device li": return "settingsDevice";
      case "快腿": case "快腿十秒": case "快退十秒": case "快退10秒": return "recordBack";
      case "快进十秒": case "快进10秒": return "recordForward";
      case "见面设置": return "settingsDisplay";
      case "欢迎收起代码": case "欢迎收起句代码": case "欢迎收起机代码": return "codeClose";
      case "shoji code": return "codeOpen";
      case "hi g code": return "codeClose";
      case "hidebed trace": return "bedHide";
      case "device lis": return "settingsDevice";
      case "refresh lis": return "refreshView";
      case "software vers": return "settingsSoftware";
    }
    Matcher pick = ORDINAL.matcher(text);
    if (pick.matches()) {
      for (int i = 1; i <= pick.groupCount(); i++) {
        if (pick.group(i) == null) continue;
        int n = ordinal(pick.group(i));
        return n > 0 && n <= 99 ? "pick:" + n : UNKNOWN;
      }
    }
    if (OPEN_CODE.matcher(text).matches()) return "codeOpen";
    if (CLOSE_CODE.matcher(text).matches()) return "codeClose";
    if (LATEST.matcher(text.replaceFirst("^(?:本集|本章)(?=播放)", "")).matches()) return "recordLatest";
    if (CHAMBER_SETTINGS.matcher(text).matches()) return "settingsChamber";
    Matcher sensitivity = SENSITIVITY.matcher(text);
    String amount = null;
    if (sensitivity.matches()) amount = level("亮度" + sensitivity.group(1), 0);
    else {
      sensitivity = SENSITIVITY_EN.matcher(text);
      if (sensitivity.matches()) amount = level("brightness " + sensitivity.group(1), 0);
    }
    if (amount != null && amount.startsWith("brightnessLevel:")) return "wakeLevel:" + amount.substring(16);
    return null;
  }

  private static final Pattern DISPLAY = Pattern.compile("(?:屏幕)?亮度|屏幕|(?:screen |display )?brightness|screen|display");
  private static final Pattern SOUND = Pattern.compile("(?:媒体)?音量|声音|(?:media )?volume|sound|audio");
}
