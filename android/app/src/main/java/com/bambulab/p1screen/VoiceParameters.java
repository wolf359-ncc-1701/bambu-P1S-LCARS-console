package com.bambulab.p1screen;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A target is a typed slot, never a suggested page. Temperatures travel as
 * tenths of a degree, separate from percentages. Nothing here calls hardware.
 * Only a whole, explicit, single-turn command can construct a heater ticket.
 */
final class VoiceParameters {
  private VoiceParameters() {}

  static final int MIN = 200, MAX = 550;
  private static final String NOUN = "(?:[仓舱苍沧][温瘟]|[参餐][温问瘟]|[仓舱]内温度|恒温|机箱温度|腔体温度)";
  private static final Pattern CHAMBER = Pattern.compile(NOUN + "|chamber");
  private static final String HEADER = "(?:请|麻烦)?(?:帮我|给我)?(?:把|将)?";
  private static final String SET = "(?:调整到|调整为|加热到|加热至|设置到|设置为|设置成|设定为|设定到|设为|设到|设成|调到|调至|调为|升到|降到|开到|吊到|钓到|掉到|射到|调成|改到|改成|改为|保持在|控制在|定在|到|为)";
  private static final String NUMBER = "([0-9]{1,2}|[一二三四五六七八九十]{1,3})(?:[.点]([0-9零一二三四五六七八九]))?";
  private static final Pattern TARGET = Pattern.compile(HEADER + "(?:打开|开启|启动|设置|设定|保持|调节|调整)?"
      + NOUN + "(?:目标温度|目标|温度|恒温)?(" + SET + ")?" + NUMBER + "(摄氏度|度|°c?|℃)?");
  private static final Pattern TARGET_EN = Pattern.compile(
      "(?:please )?(?:(?:set|keep|change|adjust|hold|maintain|heat|turn on) )?(?:the )?chamber(?: temperature| target| heater)?"
      + "( to| at| on)? ([a-z-]+(?: [a-z]+)?|[0-9]{1,2})(?:(?:\\.| point )([0-9]|one|two|three|four|five|six|seven|eight|nine|zero))?"
      + "( ?(?:degrees?(?: celsius| c)?|celsius|°c?|℃|c))?");
  private static final Pattern STOP = Pattern.compile(HEADER
      + "(?:关闭|关掉|停止|关了|结束|关)(?:[仓舱]温(?:加热|恒温|控制)?|恒温(?:控制|加热)?|[仓舱]内加热)"
      + "|(?:把|将)?(?:[仓舱]温|恒温)(?:关掉|关闭|停掉)|(?:please )?(?:turn off|stop|disable) (?:the )?chamber (?:heater|heating|hold)");
  private static final Pattern END_JOB = Pattern.compile(
      "(?:这单|本次|当前任务)?(?:打印)?(?:完成|结束|打完|打印完)(?:了)?(?:后|以后|之后|时)?(?:自动|记得)?(?:帮我)?(?:把)?"
      + "(?:(?:关掉|关闭|停止|关)(?:[仓舱]温(?:恒温|加热)?|恒温)|(?:[仓舱]温|恒温)(?:关掉|关闭|停掉))"
      + "|(?:turn off|stop) (?:the )?chamber (?:heater|heating|hold) (?:after printing|when (?:the )?print (?:ends|finishes))");
  private static final Pattern STOP_LATER = Pattern.compile(
      "([0-9一二三四五六七八九十两]{1,3}|半)(?:个)?(分钟|小时)(?:之|以)?后(?:自动)?(?:关掉|关闭|停止|关)(?:[仓舱]温|恒温)"
      + "|(?:turn off|stop) (?:the )?chamber (?:heater|heating|hold) in ([a-z0-9 -]{1,18}) (minutes?|hours?)");
  private static final Pattern QUESTION = Pattern.compile(
      "[?？]|吗|么|嘛|呢|是不是|是[否不]|现在|当前|多少|几度|请问|有没|能否|可以|了吗|了没|有没有|到没到|正常|为什么|怎么|"
      + "(?:^| )(?:can|could|would|is|has|have|did|what|how|when|why|does|will|should)(?: |$)");
  private static final Pattern THERMAL = Pattern.compile("[仓舱苍沧][温瘟内]|[参餐][温问瘟]|恒温|机箱温度|腔体温度|加热|热床|喷嘴|chamber|heater|temperature|degrees?|℃|°");
  private static final Pattern STOP_WORD = Pattern.compile(
      "别|不|没|取消|算了|如果|假设|假如|要是|禁止|请勿|暂缓|改口|等等|或者|还是|可能|再说|(?:^| )(?:not|no|dont|never|if|unless|cancel|instead|or|wait|maybe)(?: |$)");

  static boolean physical(String token) {
    if (token == null) return false;
    if (token.equals("chamberOff") || token.equals("chamberAfter")) return true;
    if (token.matches("chamberSet:[2-5][0-9]{2}")) return Integer.parseInt(token.substring(11)) <= MAX;
    return token.matches("chamberStopIn:[1-9][0-9]{0,2}") && Integer.parseInt(token.substring(14)) <= 720;
  }

  static boolean veto(String raw) {
    return raw != null && STOP_WORD.matcher(raw.toLowerCase(Locale.ROOT).replace("'", "").replace("’","")).find();
  }

  static boolean question(String raw) {
    return raw != null && QUESTION.matcher(raw.toLowerCase(Locale.ROOT).replaceFirst("^当前任务", "")).find();
  }

  static boolean thermal(String raw) {
    return raw != null && THERMAL.matcher(raw.toLowerCase(Locale.ROOT)).find();
  }

  // Narrow ASR evidence for a second, independent observation of the same
  // target. These spellings are never valid local requests on their own.
  static String evidence(String raw) {
    // A single "不对" can be a correction. Both complete target phrases
    // must still parse, and any other veto disqualifies the observation.
    if (raw == null || raw.length() > 96 || veto(raw.replaceFirst("不对", "")) || question(raw)) return null;
    String heard = raw.toLowerCase(Locale.ROOT)
        .replaceFirst("^(?:早|老)餐温", "仓温")
        .replaceFirst("^(?:underset|computers set) the chamber ", "set the chamber ")
        .replaceFirst("参观|三温|汤温|苍坤", "仓温");
    if (heard.equals(raw.toLowerCase(Locale.ROOT))) return null;
    String id = parse(heard);
    return id != null && id.startsWith("chamberSet:") ? id : null;
  }

  // Keep malformed temperatures out of fuzzy navigation, follow-ups and text planning.
  static boolean blockFallback(String raw) {
    if (raw == null || !thermal(raw)) return false;
    String s = raw.toLowerCase(Locale.ROOT);
    if (s.matches(".*(?:[0-9零一二三四五六七八九十百千万两半]|twenty|thirty|forty|fifty|sixty|hundred)[ .点0-9]*(?:摄氏|华氏)?(?:度|°|℃|℉|%|degrees?|celsius|fahrenheit|[cf]\\b).*")) return true;
    return s.matches(".*(?:仓温|舱温|恒温|chamber|heater|加热).*(?:调到|设到|设为|设置为|改到|改成|加热到|百分之|[+-][0-9]|[0-9]+$).*")
        || s.matches(".*(?:开启|关闭|停止|启动|turn on|start|stop|turn off)(?:the | )?(?:仓温|舱温|恒温|加热|chamber heat(?:er|ing))$");
  }

  // Only a complete same-unit repair. Bare cancellation and cross-domain changes never inherit the heater.
  private static final Pattern REPAIR = Pattern.compile(
      "(.+?)[, ]*(?:不对|说错了|错了|no wait|actually)[, ]*(?:改成|改为|改到|make it )?([^,]+)");
  private static String repair(String s) {
    Matcher m = REPAIR.matcher(s);
    if (!m.matches()) return null;
    String before = m.group(1).trim(), after = m.group(2).trim();
    if (veto(before) || veto(after) || question(s)) return "cancel";
    boolean english = before.contains("chamber");
    Matcher first = (english ? TARGET_EN : TARGET).matcher(before);
    if (!first.matches() || VoiceLanguage.number(first.group(2)) < 0) return "cancel";
    String candidate = (english ? "set chamber to " : "仓温调到") + after;
    Matcher replacement = (english ? TARGET_EN : TARGET).matcher(candidate);
    if (!replacement.matches()) {
      replacement = (english ? TARGET_EN : TARGET).matcher(after);
      if (!replacement.matches()) return "cancel";
    }
    return target(replacement);
  }

  private static String target(Matcher m) {
    if (m.group(1) == null && m.group(4) == null) return "unknown";
    int whole = VoiceLanguage.number(m.group(2));
    int fraction = m.group(3) == null ? 0 : VoiceLanguage.number(m.group(3));
    if (whole < 0 || fraction < 0 || fraction > 9) return "cancel";
    int ticks = whole * 10 + fraction;
    return ticks >= MIN && ticks <= MAX ? "chamberSet:" + ticks : "cancel";
  }

  static String parse(String raw) {
    if (raw == null || raw.length() > 96) return null;
    // Recognize a small set of acoustic substitutions for a read-only question.
    // A matching request without a question still requires independent evidence.
    if (!thermal(raw)) {
      if (raw.matches("(?:现在)?(?:参观|三温|汤温)(?:到|是)?[0-9一二三四五六七八九十]{1,3}度了?(?:吗|么|嘛|[？?])[？?]?")) return "chamber";
      return null;
    }
    // Normalize width, never delete signs, fractional digits, qualifiers or units.
    String text = java.text.Normalizer.normalize(raw, java.text.Normalizer.Form.NFKC)
        .toLowerCase(Locale.ROOT).trim().replaceFirst("^(?:电脑|computer\\b)[, ]*", "")
        .replaceFirst("[。.!]+$", "").replaceAll("\\s+", " ");
    if (text.matches(".*(?:仓温|舱温|恒温|chamber).*(?:算了|取消|cancel|never mind|scratch that).*")) return "cancel";
    if (text.matches("^[^a-z].*")) text = text.replaceAll("(?<![0-9零一二三四五六七八九十]) | (?![0-9零一二三四五六七八九十])", "");
    boolean chamber = CHAMBER.matcher(text).find();
    String fixed = chamber ? repair(text) : null;
    if (fixed != null) return fixed;
    // 了没 / 了没有 is a question suffix, never a request to turn anything on.
    if (chamber && text.matches(".*(?:度|°c?|摄氏度)了没(?:有)?[?]?") &&
        !veto(text.replaceFirst("了没(?:有)?[?]?$", ""))) return "chamber";
    if (veto(text)) return null;
    if (chamber && text.matches(".*(?:设定值|目标多少|目标是多少|目标温度是多少|目标几度|设了几度|设定多少度|设的是多少度|target).*")
        && !text.matches(".*(?:[0-9一二三四五六七八九十]|twenty|thirty|forty|fifty|sixty).*")) return "chamberTarget";
    boolean ask = question(text);
    if (ask && chamber && text.matches(".*(?:[0-9一二三四五六七八九十]|twenty|thirty|forty|fifty).*(?:度|°|℃|degree|celsius).*")) return "chamber";
    text = text.replaceFirst("[?]+$", "").replaceFirst("(了吗|了没|了么|吗|了没有|没|么|呢)$", "");
    boolean chinese = !text.isEmpty() && text.charAt(0) >= '一';
    if (!ask && END_JOB.matcher(text).matches()) return "chamberAfter";
    if (!ask && STOP.matcher(text).matches()) return "chamberOff";
    Matcher later = STOP_LATER.matcher(text);
    if (!ask && later.matches()) {
      int n = later.group(1) == null ? 3 : 1;
      if ("半".equals(later.group(n))) return "小时".equals(later.group(n+1)) ? "chamberStopIn:30" : "cancel";
      int minutes = VoiceLanguage.number(later.group(n));
      if (later.group(n+1).matches("小时|hours?")) minutes *= 60;
      return minutes >= 1 && minutes <= 720 ? "chamberStopIn:" + minutes : "cancel";
    }
    Matcher m = (chinese ? TARGET : TARGET_EN).matcher(text);
    if (!m.matches() || !chinese && VoiceLanguage.number(m.group(2)) < 0) return null;
    return ask ? "chamber" : target(m);
  }
}
