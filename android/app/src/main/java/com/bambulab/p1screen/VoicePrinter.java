package com.bambulab.p1screen;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Whole utterances only. These tokens are local capabilities, never strings
 * to forward to MQTT. Keep the bounds in sync with voice/printer.ts.
 */
final class VoicePrinter {
  private VoicePrinter() {}

  private static final Set<String> WRITES = new HashSet<>(Arrays.asList(
      "pausePrint", "resumePrint", "speedUp", "speedDown", "axesHome", "extrude", "retract", "unloadTray"));
  private static final Set<String> REPORTS = new HashSet<>(Arrays.asList(
      "nozzleTarget", "bedTarget", "partFanStatus", "auxFanStatus", "chamberFanStatus", "fanStatus",
      "speedStatus", "materialStatus", "amsOverview", "amsHumidity", "printerSignal", "lightStatus",
      "storageStatus", "jobName"));
  private static final Pattern PARAM = Pattern.compile(
      "(nozzleSet|bedSet|partFanSet|auxFanSet|chamberFanSet|speedSet|move[XYZ]|loadTray|scanTray|trayInfo):(0|-?[1-9][0-9]{0,2})");

  static boolean executable(String key) {
    if (key == null) return false;
    if (WRITES.contains(key) || REPORTS.contains(key)) return true;
    Matcher m = PARAM.matcher(key);
    if (!m.matches()) return false;
    int n = Integer.parseInt(m.group(2));
    switch (m.group(1)) {
      case "nozzleSet": return n >= 0 && n <= 300;
      case "bedSet": return n >= 0 && n <= 100;
      case "partFanSet": case "auxFanSet": case "chamberFanSet": return n >= 0 && n <= 100;
      case "speedSet": return n >= 1 && n <= 4;
      case "moveX": case "moveY": case "moveZ": return Math.abs(n) == 1 || Math.abs(n) == 10;
      // 1..4 is an unqualified slot on a single AMS. A1..D4 use 101..116.
      case "loadTray": case "scanTray": case "trayInfo": return n >= 1 && n <= 4 || n >= 101 && n <= 116;
      default: return false;
    }
  }

  static boolean write(String key) {
    return executable(key) && !REPORTS.contains(key) && !key.startsWith("trayInfo:");
  }

  static boolean read(String key) {
    return REPORTS.contains(key) || key != null && key.startsWith("trayInfo:") && executable(key);
  }

  private static String slot(String id, int n) {
    String token = id + ":" + n;
    return executable(token) ? token : "cancel";
  }

  private static final String NOZZLE = "(?:喷嘴|喷头|热端|挤出头|nozzle|hot ?end)";
  private static final String BED = "(?:热床|热板|底板|打印床|打印平台|加热床|(?:heated |heat ?|print )?bed|build plate)";
  private static final String HEATER = "(" + NOZZLE + "|" + BED + ")";
  private static final String SET = "(?:调到|调至|调成|调为|调节到|调整到|调整为|设到|设成|设定到|设定为|设置到|设置为|设置成|设为|改为|改成|改到|升到|升至|降至|降到|预热到|预热至|加热至|加热到|开到|切到|切换至|切换到|变成|保持在|到|为)";
  private static final String ZNUM = "[0-9]{1,3}|[零一二三四五六七八九十百两]{1,5}";
  private static final String ENUM = "[0-9]{1,3}|[a-z]+(?:[ -][a-z]+){0,4}?";
  private static final String PART = "(?:(?:零?部件|零件|模型|工件|打印件|成型|部件冷却|冷却|零件冷却|模型冷却)风扇|part(?: cooling)? fan|cooling fan)";
  private static final String AUX = "(?:(?:辅助|辅助冷却|侧面|侧边|侧)风扇|aux(?:iliary)?(?: cooling| part cooling)? fan)";
  private static final String EXHAUST = "(?:(?:[仓舱]内|[仓舱]室|[仓舱]体|[仓舱]|腔体|机箱|排气|排风)风扇|排风扇|排气扇|(?:chamber|exhaust|enclosure) fan)";
  private static final String FAN = "(" + PART + "|" + AUX + "|" + EXHAUST + ")";
  private static final String ON = "(?:打开|开启|启动|开|拉满|开满|全开|开到最大|开到全速)";
  private static final String OFF = "(?:关掉|关闭|停止|关了|关|停掉|关上)";
  private static final String MODE = "(?:静音|安静|静默|标准|正常|普通|运动|高速|狂暴|疯狂|超高速|silent|quiet|standard|normal|sport|ludicrous)";
  private static final String ZSPEED = "(?:打印机?的?(?:速度|速率|速度模式|模式)|打印机|打印|速度档位|速度模式|速度)";
  private static final Pattern SUBJECT = Pattern.compile(
      "喷[头嘴]|热端|热床|加热床|打印床|热板|打印平台|底板|风扇|排气扇|排风扇|打印|正在打|这次打|速度模式|哪卷料|[速快慢].*档|(?:静音|标准|运动|狂暴)模式|"
      + "归零|回零|回原点|轴|[a-d][1-4一二三四]|[一二三四1-4]槽|耗材|料槽|料箱|料盘|料卷|湿度|进料|退料|挤出|回抽|存储卡|内存卡|sd卡|[仓舱]灯|灯光|ams|风[尚上]|"
      + "\\b(?:nozzle|hot ?end|bed|heatbed|plate|fans?|printing|printer|print|mode|filaments?|axes|axis|slot|extrude|retract|light|sd card|move|humidity|speed|speeds)\\b");
  private static final Pattern MUTATION = Pattern.compile(
      "设为|设到|调[至成为到高速低]|改成|改为|开到|切到|切换|降到|升到|预热|加热|暂停打印|恢复打印|继续打印|快一|慢一|"
      + "挤出|进料|退料|回抽|回零|归零|移动|装载|加载|卸载|扫描|百分之|[0-9零一二三四五六七八九十百两](?:度|成|档)|[%°℃℉]|"
      + "\\b(?:set|adjust|heat|increase|decrease|move|load|unload|pause|resume|continue|extrude|retract|percent|degrees?)\\b");
  private static final Pattern ASK = Pattern.compile(
      "\\?|吗|呢|么|嘛|多少|几个?|几度|几档|多高|多热|多快|什么|哪|如何|怎样|怎么样|是否|有没有|了没|到没到|能否|可以|请问|查[看询]|看[看下]|告诉我|现在|当前|"
      + "\\b(?:what|whats|what's|can|could|how|is|are|has|have|did|does|should|would|why|check|show|report|tell)\\b");
  private static final Pattern NEGATIVE = Pattern.compile(
      "不|别|禁止|取消|并非|暂缓|没让|没叫|不要|不用|算了|停一下再|如果|假设|要是|否则|或者|还是|然后|接着|同时|等会|等下|以后|之后|"
      + "\\b(?:not|never|don'?t|no|cancel|if|unless|maybe|then|instead|or|later|wait|after|before)\\b");

  // This check gates the text planner, not audio dictation. Avoid routing
  // an incomplete printer setting to the closest-looking navigation action.
  static boolean changing(String raw) {
    if (raw == null) return false;
    String s = raw.toLowerCase(Locale.ROOT);
    return SUBJECT.matcher(s).find() && MUTATION.matcher(s).find()
        && !s.matches(".*(?:音量|亮度|volume|brightness).*")
        && !s.matches(".*(?:历史|曲线|叠加|history|trace).*");
  }

  // A few reproducible Mandarin acoustic confusions. These are evidence
  // for an independent, fully parsed cloud transcript only. Never guess
  // numbers, a missing fan name, a unit, polarity or an entire actuator.
  static String evidence(String raw) {
    if (raw == null || raw.length() > 96 || VoiceParameters.veto(raw) || VoiceParameters.question(raw)
        || ASK.matcher(raw).find() || NEGATIVE.matcher(raw).find()) return null;
    String repaired = raw.replaceFirst("^这个?床", "热床")
        .replaceFirst("^(把?热床(?:温度)?)[掉钓吊]到", "$1调到")
        .replaceFirst("^(把?喷[头嘴](?:加热|预热))道", "$1到")
        .replaceFirst("^(把?" + FAN + ")[掉钓吊]到", "$1调到")
        .replaceFirst("^布件(?=风扇|封上|封赏)", "部件")
        .replaceFirst("^(把?(?:部件|零件|模型|冷却|辅助|侧面|机箱|[舱仓]内))(?:封上|峰上|封赏|封扇|封闪|风上|风尚)(?=开|调|设|百分之)", "$1风扇")
        // A sound-alike part name requires both an intact fan noun and a
        // spoken percentage. Do not extend the direct command vocabulary.
        .replaceFirst("^(把?)弓箭(?=风扇(?:调到|开到)?百分之)", "$1工件")
        .replaceFirst("^(把?)仓[时式](?=风扇(?:调到|开到)?百分之)", "$1仓室")
        .replaceFirst("^(排气|排风)上(?=开|调|设)", "$1扇")
        .replaceFirst("^打印速度接到", "打印速度切到");
    if (repaired.equals(raw)) return null;
    String token = parse(repaired);
    if (!write(token)) return null;
    if ((token.startsWith("bedSet:") || token.startsWith("nozzleSet:"))
        && !repaired.matches(".*(?:度|℃|°[cC]?)[。.!]?")) return null;
    return token.matches("(?:bedSet|nozzleSet|partFanSet|auxFanSet|chamberFanSet|speedSet):[1-9][0-9]*") ? token : null;
  }

  // VoiceLanguage.number deliberately recognises at most 100 for UI levels.
  // Never guess the missing digit in colloquial "两百二" or "一百五".
  static int number(String s) {
    if (s == null || s.isEmpty()) return -1;
    if (s.matches("[一二两三]百.*")) {
      int base = (s.charAt(0) == '两' ? 2 : VoiceLanguage.number(s.substring(0, 1))) * 100;
      String tail = s.substring(2);
      if (tail.isEmpty()) return base;
      if (tail.matches("零[一二三四五六七八九]")) return base + VoiceLanguage.number(tail.substring(1));
      if (!tail.matches("[一二三四五六七八九]十[一二三四五六七八九]?")) return -1;
      return base + VoiceLanguage.number(tail);
    }
    if (s.matches("(?:one|two|three) hundred(?: .+)?")) {
      int base = VoiceLanguage.number(s.substring(0, s.indexOf(' '))) * 100;
      String tail = s.substring(s.indexOf("hundred") + 7).replaceFirst("^ (?:and )?", "");
      if (tail.isEmpty()) return base;
      int n = VoiceLanguage.number(tail);
      return n >= 1 && n < 100 && tail.matches("[a-z -]+") ? base + n : -1;
    }
    return VoiceLanguage.number(s);
  }

  private static final Pattern ZTEMP = Pattern.compile(
      "(?:加热|预热|设置|设定|调整|调节|保持)?" + HEATER + "(?:的)?(?:目标温度|目标|温度|加热|预热)?"
      + SET + "?(" + ZNUM + ")(?:摄氏度|度|°c?|℃|c)?");
  private static final Pattern ETEMP = Pattern.compile(
      "(?:set |change |adjust |heat |preheat |cool )?(?:the )?" + HEATER
      + "(?: temperature| target| target temperature| heat)?(?: to| at)? (" + ENUM + ")(?: ?(?:degrees?(?: c(?:elsius)?)?|celsius|°c?|℃|c))?");
  private static final Pattern TEMP_OFF = Pattern.compile(
      OFF + HEATER + "(?:的)?(?:加热|预热|加热器)?|" + HEATER + "(?:的)?(?:加热|预热|加热器)?" + OFF
      + "|(?:turn off|stop|switch off|disable) (?:the )?" + HEATER + "(?: heater| heating)?");
  private static final Pattern FAN_SWITCH = Pattern.compile(
      "(" + ON + "|" + OFF + ")" + FAN + "|" + FAN + "(" + ON + "|" + OFF + ")"
      + "|(?:turn|switch) (on|off) (?:the )?" + FAN + "|(?:turn|switch) (?:the )?" + FAN + " (on|off)");
  private static final Pattern ZFAN = Pattern.compile(
      "(?:打开|开启|调整|设置)?" + FAN + "(?:的)?(?:转速|速度|风量|功率)?(?:" + SET + "|开|调|开至)?"
      + "(?:((?:百分之)?)(" + ZNUM + ")(%|成)?|一半|半速|全速|最大|满速|满功率)");
  private static final Pattern EFAN = Pattern.compile(
      "(?:set |change |adjust |turn )?(?:the )?" + FAN + "(?: speed)?(?: to| at)? "
      + "(?:half(?: speed)?|full(?: speed)?|maximum|(" + ENUM + ") ?(?:percent|%))");
  private static final Pattern MODE_SET = Pattern.compile(
      "(?:(?:把|将)?" + ZSPEED + "的?(?:" + SET + "|切换为|用|开|开启|使用|切|换成)?|"
      + "(?:开启|启用|打开|切换到|切换至|切换为|切到|换到|换成|改成|使用|设为|进入|用)" + ZSPEED + "?)(" + MODE + ")(?:档|模式|速度|打印模式|打印)?"
      + "|(" + MODE + ")(?:打印模式|模式|打印)"
      + "|(?:(?:set|change|switch) (?:the )?(?:print(?:ing)? speed |speed |printer )?(?:to )?|(?:enable|use) )(" + MODE + ")(?: print(?:ing)?)?(?: mode| speed)?");
  private static final Pattern SPEED_VALUE = Pattern.compile(
      "(?:设置|调整)?" + ZSPEED + SET + "?(?:百分之(" + ZNUM + ")|(" + ZNUM + ")%|第?([一二三四1-4])档)"
      + "|(?:set|change) (?:the )?print(?:ing)? speed to (" + ENUM + ") ?(?:percent|%)");
  private static final String TRAY = "(?:ams)?([a-d]?)(?:第)?([一二两三四1-4])(?:号)?(?:料槽|槽位|料盘|槽|号料|号仓)?";
  private static final String TRAY_EN = "(?:ams )?(?:slot |tray )([a-d]?)[ ]?(one|two|three|four|[1-4])";
  private static final Pattern ZTRAY = Pattern.compile(
      "(加载|装载|换到|切换到|进料|读取|重新读取|扫描|查看|查询|看看|看下|从)?" + TRAY
      + "(进料|上料|装料|加载|标签|的标签|的耗材|用的什么料|什么料|是什么料|是什么耗材|还剩多少|剩余多少|的余量|余量|状态)?");
  private static final Pattern ETRAY = Pattern.compile(
      "(load filament from |load |scan |check filament in |check |what is in |show |how much is left in )" + TRAY_EN);
  private static final Pattern ZMOVE = Pattern.compile(
      "(?:移动)?([xyz])轴(?:往|向)?(正|负|加|减|\\+|-)(?:方向|向)?(?:移动|走)?(10|1|十|一)(?:毫米|mm)");
  private static final Pattern EMOVE = Pattern.compile(
      "move ([xyz])(?: axis)? (plus|minus|positive|negative|\\+|-) ?(ten|one|1|10) ?(?:mm|millimeters?|millimetres?)");
  private static final Pattern HTR = Pattern.compile(HEATER);
  private static final Pattern FNS = Pattern.compile(FAN);
  private static final Pattern LEAD = Pattern.compile(
      "^please |^(?:请你?|麻烦你?)?(?:帮我|帮忙|给我|替我)?(?:把|将)?");
  private static final Pattern Z_SPACE = Pattern.compile("(?<![0-9零一二三四五六七八九十百两]) | (?![0-9零一二三四五六七八九十百两])");

  private static String fan(String name) {
    if (name.matches(PART)) return "partFan";
    return name.matches(AUX) ? "auxFan" : "chamberFan";
  }

  private static String mode(String word) {
    if (word.matches("静音|安静|静默|silent|quiet")) return "speedSet:1";
    if (word.matches("标准|正常|普通|standard|normal")) return "speedSet:2";
    if (word.matches("运动|高速|sport")) return "speedSet:3";
    return "speedSet:4";
  }

  private static String first(Matcher m) {
    for (int i = 1; i <= m.groupCount(); i++) if (m.group(i) != null) return m.group(i);
    throw new IllegalArgumentException("No captured group");
  }

  private static String tray(Matcher m, boolean question) {
    String prefix = m.group(1) == null ? "" : m.group(1).trim(), unit = m.group(2);
    String suffix = m.groupCount() < 4 || m.group(4) == null ? "" : m.group(4);
    int n = number(m.group(3)) + (unit.isEmpty() ? 0 : 100 + 4 * (unit.charAt(0) - 'a'));
    if (prefix.isEmpty() && suffix.isEmpty()) return null; // ordinary list selection
    if (!question) {
      if ((prefix.isEmpty() || prefix.equals("从")) && suffix.matches("进料|上料|装料|加载")
          || suffix.isEmpty() && prefix.matches("加载|装载|换到|切换到|进料|load|load filament from")) return slot("loadTray", n);
      if (prefix.matches("扫描|读取|重新读取|scan") && suffix.matches("(?:的?标签)?")) return slot("scanTray", n);
    }
    return slot("trayInfo", n);
  }

  private static String report(String s) {
    if (s.matches(".*(?:历史|图表|曲线|叠加|设置页面|history|trace|chart|graph|curve).*")) return null;
    if (s.matches(".*(?:喷嘴|喷头|热端|nozzle).*") && s.matches(".*(?:热床|平台|bed).*")) return "thermalReport";
    s = s.replaceAll("风[尚上]", "风扇").replaceFirst("^这个?床", "热床");
    Matcher f = FNS.matcher(s);
    if (f.find()) {
      String id = fan(f.group(1));
      return f.find() ? "fanStatus" : id + "Status";
    }
    if (s.matches(".*(?:风扇|fans?).*")) return "fanStatus";
    if (s.matches(".*(?:打印速度|速度模式|速度档|打印模式|打印机速度|打印模式档位|打印.*档|打印.*模式|print(?:ing)? speed|how fast.*print).*")) return "speedStatus";
    Matcher h = HTR.matcher(s);
    if (h.find() && !s.matches(".*(?:[仓舱]温|chamber).*")) {
      boolean nozzle = h.group(1).matches(NOZZLE);
      if (s.matches(".*(?:目标|设为|设定|设置了?|设了|调了|调到|target|set to|setpoint).*")) return nozzle ? "nozzleTarget" : "bedTarget";
      return nozzle ? "temperature" : "bed";
    }
    return null;
  }

  private static String control(String s, boolean zh) {
    Matcher m = TEMP_OFF.matcher(s);
    if (m.matches()) return first(m).matches(NOZZLE) ? "nozzleSet:0" : "bedSet:0";
    m = (zh ? ZTEMP : ETEMP).matcher(s);
    if (m.matches()) {
      int value = number(m.group(2));
      if (value < 0) return null; // "bed status" and "nozzle temperature" are existing views
      return slot(m.group(1).matches(NOZZLE) ? "nozzleSet" : "bedSet", value);
    }
    m = FAN_SWITCH.matcher(s);
    if (m.matches()) {
      for (int i = 1; i < m.groupCount(); i += 2) {
        if (m.group(i) == null) continue;
        boolean reversed = i == 3 || i == 7;
        String cmd = m.group(reversed ? i + 1 : i);
        return slot(fan(m.group(reversed ? i : i + 1)) + "Set", cmd.matches(ON + "|on") ? 100 : 0);
      }
    }
    m = (zh ? ZFAN : EFAN).matcher(s);
    if (m.matches()) {
      String id = fan(m.group(1)) + "Set";
      if (!zh) return slot(id, m.group(2) != null ? number(m.group(2)) : s.contains("half") ? 50 : 100);
      if (m.group(3) == null) return slot(id, s.matches(".*(?:一半|半速)") ? 50 : 100);
      if (!m.group(2).isEmpty() && m.group(4) != null) return "cancel";
      int n = number(m.group(3));
      // A clipped 六成 / 一半 must not become a request for 6% / 1%.
      if (n < 10 && m.group(2).isEmpty() && m.group(4) == null) return "cancel";
      return slot(id, "成".equals(m.group(4)) ? n * 10 : n);
    }
    m = MODE_SET.matcher(s);
    if (m.matches()) return mode(first(m));
    m = SPEED_VALUE.matcher(s);
    if (m.matches()) {
      if (m.group(3) != null) return slot("speedSet", number(m.group(3)));
      switch (number(first(m))) {
        case 50: return "speedSet:1";
        case 100: return "speedSet:2";
        case 124: return "speedSet:3";
        case 166: return "speedSet:4";
        default: return "cancel"; // never round a percentage to another profile
      }
    }
    if (s.matches("(?:打印(?:速度)?|打印机速度)(?:调|调得|提|加)?快(?:一点儿?|一档)|打印速度(?:调高|提高|升|加)一档|加快一档打印速度|(?:raise|increase) (?:the )?print speed (?:one level|one step)")) return "speedUp";
    if (s.matches("(?:打印(?:速度)?|打印机速度)(?:调|调得|放|减)?慢(?:一点儿?|一档)|打印速度(?:调低|降低|降|减)一档|放慢一档打印速度|(?:reduce|decrease) (?:the )?print speed (?:one level|one step)")) return "speedDown";
    if (s.matches("暂停(?:一下|当前|本次|这次|这一单|这单)?打印(?:任务|一下)?|(?:当前|这次)?打印暂停(?:一下)?|pause (?:printing|(?:the |this )?print(?: job)?)")) return "pausePrint";
    if (s.matches("(?:恢复|继续)(?:当前|本次|这次|这一单|这单)?打印(?:任务)?|(?:resume|continue) (?:printing|(?:the |this )?print(?: job)?)")) return "resumePrint";
    if (s.matches("(?:打印机|喷头)?(?:所有|全部|全|三)?轴?(?:回零|归零|回原点)|home (?:all axes|the printer|the toolhead)")) return "axesHome";
    if (s.matches("(?:喷嘴|喷头)?挤出(?:耗材)?(?:十|10)(?:毫米|mm)|extrude (?:ten|10) (?:mm|millimeters)")) return "extrude";
    if (s.matches("(?:喷嘴|喷头)?回抽(?:耗材)?(?:十|10)(?:毫米|mm)|retract (?:ten|10) (?:mm|millimeters)")) return "retract";
    if (s.matches("退料|(?:退出|卸载|退回|卸下)(?:当前)?耗材|unload (?:the )?filament")) return "unloadTray";
    m = (zh ? ZMOVE : EMOVE).matcher(s);
    if (m.matches()) {
      int step = number(m.group(3)) * (m.group(2).matches("负|减|-|minus|negative") ? -1 : 1);
      return slot("move" + m.group(1).toUpperCase(Locale.ROOT), step);
    }
    return null;
  }

  static String parse(String raw) {
    if (raw == null || raw.isEmpty() || raw.length() > 120) return null;
    String s = Normalizer.normalize(raw, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
    if (!SUBJECT.matcher(s).find() && !s.matches(".*这个?床.*")) return null;
    boolean zh = s.matches(".*[一-鿿].*");
    s = s.trim().replaceFirst("^(?:电脑|computer\\b)[, ]*", "").replaceFirst("[。.!]+$", "")
        .replaceAll(" +", " ");
    if (zh) s = Z_SPACE.matcher(s).replaceAll("");
    s = LEAD.matcher(s).replaceFirst("").replaceFirst("(?:一下吧|吧| please)$", "");
    if (NEGATIVE.matcher(s).find() || s.matches(".*(?:文件|录像|麦克风|音量|屏幕|file|recording|volume|screen).*") && !s.contains("打印文件")) return null;
    if (s.matches("查看风扇|show fans|show ams slot .+")) return null;
    // "to have" is a frequent clipped "to half", never a fan status question.
    if (s.matches(".*fan(?: speed)? to have")) return "cancel";
    boolean ask = ASK.matcher(s.replaceFirst("^(暂停|继续|恢复|退出|卸载)当前", "$1")).find();
    String core = s.replaceFirst("[?]+$", "");
    if (!ask) {
      String token = control(core, zh);
      if (token != null) return token;
    }
    Matcher tray = (zh ? ZTRAY : ETRAY).matcher(core);
    if (tray.matches()) {
      String token = tray(tray, ask);
      if (token != null) return token;
    }
    if (core.matches(".*(?:料箱|料仓|料槽|耗材|料香|药香|廖[湘香]|ams).*湿度.*|.*湿度.*(?:料箱|料槽|耗材|ams).*|.*(?:ams humidity|humid.*ams).*")) return "amsHumidity";
    if (core.matches(".*(?:哪些耗材|耗材总览|料槽概览|所有料槽|料箱概览|各个料槽|每个料槽|ams slots|all filaments).*")) return "amsOverview";
    if (core.matches(".*(?:当前耗材|正在用.*料|在用.*料|用的什么耗材|打的什么料|耗材还剩|耗材余量|用的什么料|哪个料槽|哪个料盘|当前料槽|filament is loaded|filament is left|filament.*using|current filament).*")) return "materialStatus";
    if (core.matches(".*(?:打印机.*信号|printer signal|printer wi-?fi).*")) return "printerSignal";
    if (core.matches(".*(?:存储卡|内存卡|sd卡|sd card).*") && !MUTATION.matcher(core).find()) return "storageStatus";
    if (core.matches(".*(?:[仓舱]灯|灯光|chamber light|the light).*") && !core.matches(".*(?:打开|关闭|turn on|turn off).*") && (ask || core.endsWith("状态"))) return "lightStatus";
    if (core.matches(".*(?:打印什么|打印的是?什么|正在打什么|打的是什么|当前打印文件|打印文件名|what(?:'s| is) printing|what are we printing).*")) return "jobName";
    if (ask || core.matches(".*(?:转速|风扇状态|风扇速度|目标温度|设定值|速度档位|当前打印模式|fan speeds?|speed mode| target)$"))
      return report(core);
    return null;
  }
}
