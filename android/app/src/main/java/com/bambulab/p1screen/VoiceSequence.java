package com.bambulab.p1screen;

/** Only a validated list can issue short-lived, single-use VoiceSession tickets. */
final class VoiceSequence {
  private String[] plan;
  private int index;
  private long deadline;
  private boolean remote;

  void clear() {
    plan = null;
    index = 0;
    deadline = 0;
    remote = false;
  }

  boolean local(String key, boolean continuation, long now) {
    clear();
    if (key == null || key.length() > 100 || key.isEmpty()) return false;
    String[] split = key.split(",", -1);
    if (split.length == 1 && !VoiceLanguage.executable(key)) return false;
    if (split.length > 1 && !VoicePlan.valid(split, false)) return false;
    if (continuation) for (String token : split) if (!VoicePlan.followAllowed(token)) return false;
    plan = split;
    deadline = now + 7500;
    return true;
  }

  boolean fromModel(String[] steps, long now) {
    clear();
    if (!VoicePlan.valid(steps, true)) return false;
    plan = steps.clone();
    remote = true;
    deadline = now + 7500;
    return true;
  }

  String current(long now) {
    if (plan == null || now >= deadline || index >= plan.length) return null;
    return plan[index];
  }

  boolean advance() {
    if (plan == null || index + 1 >= plan.length) return false;
    index++;
    return true;
  }

  boolean remote() { return remote; }
  int step() { return plan == null ? 0 : index + 1; }
  int count() { return plan == null ? 0 : plan.length; }
  String[] steps() { return plan == null ? new String[0] : plan.clone(); }
}
