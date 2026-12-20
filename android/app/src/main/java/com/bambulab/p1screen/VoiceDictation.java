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

  VoiceDictation(String action, String text, String proposal) {
    this.action = action;
    this.text = text;
    this.proposal = proposal;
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
