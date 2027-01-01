package com.wolf359.lcarsrelay;

/** Publisher retry policy. Called only on the service main thread.
 * No tags, tokens, host addresses or printer data enter the policy. */
final class UplinkRecovery {
    static final int DIRECT_ONLY = -1;
    static final int STOP = -2;
    static final int PULSE_MS = 12000;
    static final int SILENT_MS = 26000;
    private int failures;
    private boolean blocked;
    private long serverDelayUntil;
    private long nextAttempt;

    boolean blocked() { return blocked; }
    int failures() { return failures; }
    void connected() {
        if (blocked) return;
        failures=0;
        nextAttempt=serverDelayUntil=0;
    }
    static boolean stale(long now,long pong) {
        return now-pong >= SILENT_MS;
    }
    static boolean terminal(int code) {
        return code==401 || code==403 || code==409 || (code>=300 && code<400);
    }
    int failed(int code, boolean provisioned, long now, String retryAfter) {
        if (blocked || terminal(code)) {
            blocked=true;
            return provisioned ? DIRECT_ONLY : STOP;
        }
        failures=Math.min(8,failures+1);
        // During a network flap try quickly, then periodically while offline.
        int seconds=Math.min(20,1 << failures);
        if (code==429 || code==503 && retryAfter!=null) {
            if (retryAfter!=null && retryAfter.matches("[0-9]{1,6}")) {
                seconds=Math.max(seconds,Integer.parseInt(retryAfter));
            } else seconds=Math.max(seconds,60);
            serverDelayUntil=now+seconds*1000L;
        }
        nextAttempt=now+seconds*1000L;
        return seconds;
    }
    boolean accelerate(long now) {
        // Only shorten a pending transport retry. Leave server throttling,
        // a live socket, a newly scheduled retry and a user stop alone.
        if (blocked || now<serverDelayUntil || nextAttempt<=now+1000L) return false;
        nextAttempt=now+1000L;
        return true;
    }
}
