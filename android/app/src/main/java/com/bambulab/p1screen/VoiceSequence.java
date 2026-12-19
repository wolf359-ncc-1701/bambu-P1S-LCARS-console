package com.bambulab.p1screen;

/** Main-thread queue. Each step still requires its own short-lived VoiceSession ticket. */
final class VoiceSequence {
  private String[] plan;
  private int index;
  private long deadline;
  private boolean remote, shown, reviewed;
  private int reviewId;

  void clear() {
    plan = null;
    index = 0;
    deadline = 0;
    remote = shown = reviewed = false;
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

  boolean propose(String[] candidate, long now) {
    clear();
    if (!VoicePlan.valid(candidate, true)) return false;
    plan = candidate.clone();
    remote = true;
    reviewId = reviewId == Integer.MAX_VALUE ? 1 : reviewId + 1;
    deadline = now + 9000;
    return true;
  }

  int reviewId() { return reviewId; }

  // Rendering a preview only arms a fresh local answer window. It never approves a step.
  boolean displayed(int id, long now) {
    if (!remote || shown || plan == null || id != reviewId || now >= deadline) return false;
    shown = true;
    return true;
  }

  boolean approve(long now) {
    if (!remote || !shown || reviewed || plan == null || now >= deadline) return false;
    reviewed = true;
    deadline = now + 7500;
    return true;
  }

  String current(long now) {
    if (plan == null || remote && !reviewed || now >= deadline || index >= plan.length) return null;
    return plan[index];
  }

  boolean advance() {
    if (plan == null || index + 1 >= plan.length || remote && !reviewed) return false;
    index++;
    return true;
  }

  boolean remote() { return remote; }
  int step() { return plan == null ? 0 : index + 1; }
  int count() { return plan == null ? 0 : plan.length; }
  String[] review() { return remote && !reviewed && plan != null ? plan.clone() : new String[0]; }
}
