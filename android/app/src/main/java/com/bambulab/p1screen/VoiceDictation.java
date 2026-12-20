package com.bambulab.p1screen;

import java.util.regex.Pattern;

/**
 * Decide once, after end-of-speech. A transcript is untrusted text, never
 * an action ID. The language planner cannot participate in heater decisions.
 */
final class VoiceDictation {
  final String action;
  final String text;
  final String proposal;
  private final String pendingValue;

  VoiceDictation(String action, String text, String proposal) {
    this(action, text, proposal, null);
  }

  VoiceDictation(String action, String text, String proposal, String pendingValue) {
    this.action = action;
    this.text = text;
    this.proposal = proposal;
    this.pendingValue = pendingValue;
  }

  // This decoder reports per-token log scores. Use a weak value only to
  // withhold a write, never to infer or increase a missing digit. "零件" is
  // the name of a fan. "温度" is a noun, not a unit following a number.
  private static final Pattern VALUE_TOKEN = Pattern.compile(
      "[零〇一二三四五六七八九十百两点成半摄氏度%°]|[0-9]+|(?i:zero|one|two|three|four|five|six|seven|eight|nine|ten|"
      + "eleven|twelve|[a-z]*teen|[a-z]+ty|hundred|degrees?|celsius|percent|half)");

  static boolean weakValue(String id, String[] tokens, float[] scores) {
    if (id == null || !(id.startsWith("chamberSet:") || id.startsWith("nozzleSet:") || id.startsWith("bedSet:")
        || id.startsWith("partFanSet:") || id.startsWith("auxFanSet:") || id.startsWith("chamberFanSet:"))) return false;
    if (tokens == null || scores == null || tokens.length != scores.length || tokens.length == 0) return true;
    for (int i = 0; i < tokens.length; i++) {
      if (scores[i] >= -3.0f) continue;
      String part = tokens[i].replace("▁", "");
      if ("零".equals(part) && i + 1 < tokens.length && tokens[i + 1].endsWith("件")) continue;
      if ("度".equals(part) && i > 0 && tokens[i - 1].matches(".*[温速]")) continue;
      if (VALUE_TOKEN.matcher(part).matches()) return true;
    }
    return false;
  }

  private static final Pattern PRIVATE_ACTION = Pattern.compile(
      "(?:stopRequest|micOff|followOn|followOff|replyOn|replyOff|cuesOn|cuesOff|modelSettings|lightOn|lightOff|"
      + "phoneCamera|clockApp|calculator|[a-zA-Z]+Settings|findFile:.*|pick:.*|endTurn|timeout|cancel)");
  private static final Pattern BAD_TRANSCRIPT = Pattern.compile(
      "[\\p{Cntrl}\\p{Cf}<>\\[\\]{}@/\\\\:_=＃＄：]|(?i)(?:assistant|system prompt|ignore previous|transcript|inaudible|no speech)|"
      + "无法辨认|无语音|听不清楚|听不清晰|没有听到|不能识别|无法识别|无法听清|听写结果");

  boolean eligible() {
    return action != null && !PRIVATE_ACTION.matcher(action).matches() && text != null && !text.isEmpty()
        && text.length() <= 120 && !VoicePlan.privateText(text);
  }

  boolean needsAudio(VoiceLanguage language) {
    return eligible() && (language == null || !language.direct(text, action));
  }

  private VoiceDictation result(String id, String caption) {
    return new VoiceDictation(id, caption, null);
  }

  VoiceDictation settle(String remote, VoiceLanguage language, String previous) {
    if (!eligible() || remote == null) return this; // Unavailable or timed out. Exactly one local decision.
    String cloud = remote.trim();
    if (cloud.isEmpty() || cloud.length() > 120 || BAD_TRANSCRIPT.matcher(cloud).find() || VoicePlan.privateText(cloud)) {
      return VoiceParameters.physical(action) || VoicePrinter.write(action) ? result("cancel", text) : this;
    }
    String other = language.resolve(cloud, null, previous);
    if (pendingValue != null) {
      // An uncertain value leaves the detector as "unknown". It cannot fall
      // through to the planner or execute on timeout, disagreement or a veto.
      boolean agree = "unknown".equals(action) && pendingValue.equals(other)
          && (VoicePrinter.write(other) || VoiceParameters.physical(other))
          && other.equals(language.resolve(text, null, null));
      return result(agree ? other : "cancel", cloud);
    }
    // An audio model cannot create a printer command, change a target, clear
    // a question or choose a different actuator. Unknown audio is not consent.
    if (VoicePrinter.write(action) || VoicePrinter.write(other)) {
      if (action.equals(other)) return result(action, cloud);
      if ("unknown".equals(action) && other.equals(VoicePrinter.evidence(text))) return result(other, cloud);
      return result("cancel", cloud);
    }
    boolean thermal = VoiceParameters.physical(action) || VoiceParameters.physical(other);
    if (thermal) {
      if (VoiceParameters.question(text) || VoiceParameters.question(cloud)) return result("chamber", cloud);
      if (action.equals(other)) return result(action, cloud);
      // A common acoustic substitution requires the entire grammar and the
      // final number to agree. If either side heard a negation, accept only
      // the same explicit correction on both sides. The parser rejects any
      // additional veto, missing target or cross-device repair.
      if ("unknown".equals(action) && other.equals(VoiceParameters.evidence(text))) {
        if (VoiceParameters.veto(text) || VoiceParameters.veto(cloud)) {
          if (!text.contains("不对") || !cloud.contains("不对")) return result("cancel", cloud);
        }
        return result(other, cloud);
      }
      return result("cancel", cloud);
    }
    if ("cancel".equals(other) || VoiceParameters.veto(cloud) && "unknown".equals(other)) return result("cancel", cloud);
    if (VoiceParameters.veto(text) && "unknown".equals(action)) return result("cancel", text);
    if (VoiceParameters.blockFallback(text) && !"chamber".equals(other)) return result("unknown", cloud);
    if ("unknown".equals(other)) {
      String composed = VoicePlan.compose(language, cloud, previous);
      if (composed != null) other = composed;
    }
    if (other.equals(action)) return result(other, cloud);
    if ("unknown".equals(other)) {
      if ("unknown".equals(action) && VoicePlan.shareable(cloud)) return new VoiceDictation("unknown", cloud, cloud);
      return this;
    }
    // An audio model may resolve ordinary UI/navigation and queries. Never use
    // it alone to launch an app, request print stop, change consent, or drive a lamp.
    String[] steps = other.split(",", -1);
    if (!VoicePlan.valid(steps, true)) return result("unknown", cloud);
    if (action.matches(".*(?:brightnessLevel|volumeLevel):.*") && other.matches(".*(?:brightnessLevel|volumeLevel):.*")) {
      return result("cancel", cloud);
    }
    return result(other, cloud);
  }
}
