package com.bambulab.p1screen;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.res.AssetManager;
import android.os.Bundle;
import android.os.Debug;
import android.os.SystemClock;
import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.DataInputStream;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;

/**
 * Run the production JNI detector against test-only PCM. No Activity, RECORD_AUDIO,
 * VoiceControls, printer or network. Only the instrumented APK carries the fixtures.
 * Each line of cases.tsv: filename, comma-separated expected events, end of wake in ms,
 * end of command in ms. Samples are 16 kHz mono signed little-endian PCM16.
 */
public final class VoiceReplay extends Instrumentation {
  // Count changes, not level-only updates. Keep the actual text out of test reports.
  private static final class Captions implements VoiceDetector.Captions {
    int changes;
    int level;
    String last = "";
    @Override public void update(String text, int meter) {
      if (!text.isEmpty() && !last.equals(text)) changes++;
      last = text;
      level = Math.max(level, meter);
    }
    void reset() {
      changes = level = 0;
      last = "";
    }
  }

  @Override public void onCreate(Bundle arguments) {
    super.onCreate(arguments);
    start();
  }

  @Override public void onStart() {
    Bundle result = new Bundle();
    int count = 0, passed = 0;
    StringBuilder report = new StringBuilder();
    AssetManager clips = getContext().getAssets();
    Captions captions = new Captions();
    long basePss = Debug.getPss();
    long start = SystemClock.elapsedRealtime();
    try (VoiceDetector detector = new VoiceDetector(getTargetContext().getAssets(), captions);
         BufferedReader list = new BufferedReader(new InputStreamReader(clips.open("cases.tsv"), "UTF-8"))) {
      result.putLong("initMs", SystemClock.elapsedRealtime() - start);
      result.putBoolean("hasSpeech", detector.hasSpeech());
      long maxPss = Debug.getPss();
      float[] block = new float[VoiceTurn.FRAME];
      byte[] bytes = new byte[block.length * 2];
      String row;
      long audioMs = 0, workUs = 0, maxUs = 0;
      while ((row = list.readLine()) != null) {
        if (row.trim().isEmpty() || row.startsWith("#")) continue;
        String[] fields = row.split("\t");
        detector.reset();
        captions.reset();
        List<String> events = new ArrayList<>();
        List<Integer> offsets = new ArrayList<>();
        int pos = 0;
        int partials = 0;
        long caseUs = 0, maxLagUs = 0, lagUs = 0;
        List<Long> costs = new ArrayList<>();
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(clips.open(fields[0])))) {
          while (in.available() >= bytes.length) {
            in.readFully(bytes);
            pos += 20;
            for (int i = 0; i < block.length; i++) {
              block[i] = (short) ((bytes[2*i] & 255) | (bytes[2*i+1] << 8)) / 32768f;
            }
            int seen = captions.changes;
            long before = System.nanoTime();
            String key = detector.accept(block);
            long cost = (System.nanoTime() - before) / 1000;
            audioMs += 20;
            workUs += cost;
            caseUs += cost;
            maxUs = Math.max(maxUs, cost);
            // Predict the queue if 20 ms blocks arrive in real time. A mean
            // below 1x alone would conceal a large stall at a sentence boundary.
            lagUs = Math.max(0L, lagUs - 20000L) + cost;
            maxLagUs = Math.max(lagUs, maxLagUs);
            if (key != null) {
              partials = seen;
              events.add(key);
              offsets.add(pos - Integer.parseInt(fields["computer".equals(key) ? 2 : 3]));
              costs.add(lagUs / 1000);
            }
          }
        }
        String got = android.text.TextUtils.join(",", events);
        count++;
        // A fifth field is optional. Require a changing partial *before* the
        // final decision for fixtures that are long enough for live captions.
        boolean good = got.equals(fields[1]) && (fields.length < 5
            || (detector.hasSpeech() && partials >= Integer.parseInt(fields[4]) && captions.level > 0));
        if (good) passed++;
        maxPss = Math.max(maxPss, Debug.getPss());
        report.append('\n').append(good ? "ok " : "FAIL ").append(fields[0]).append(": ")
            .append(got).append(" offsetMs=").append(offsets).append(" computeMs=").append(costs)
            .append(" totalMs=").append(caseUs / 1000).append('/').append(pos)
            .append(" maxLagMs=").append(maxLagUs / 1000).append(" partials=").append(partials)
            .append(" level=").append(captions.level);
      }
      result.putLong("pcmMs", audioMs);
      result.putLong("detectorMs", workUs / 1000);
      result.putLong("slowestBlockUs", maxUs);
      result.putLong("sampledPssDeltaKb", maxPss - basePss);
    } catch (Throwable e) {
      report.append(" ERROR ").append(e);
      result.putString("error", String.valueOf(e));
    }
    result.putString("stream", report.append('\n').toString());
    result.putString("passes", passed + "/" + count);
    finish(count > 0 && passed == count && !result.containsKey("error")
        ? Activity.RESULT_OK : Activity.RESULT_CANCELED, result);
  }
}
