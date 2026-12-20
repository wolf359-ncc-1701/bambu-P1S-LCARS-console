package com.bambulab.p1screen;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.SoundPool;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Pinned cues. No Web Audio gesture requirement, random pitch, remote speech or cloud fallback. */
final class VoiceFeedback implements AutoCloseable {
  interface Suppression { void hold(long ms); }
  private final Handler handler = new Handler(Looper.getMainLooper());
  private final Suppression suppress;
  private final SoundPool pool;
  private final Set<Integer> loaded = new HashSet<>();
  private final int wake, accept, deny, affirmative, library, unable;
  private TextToSpeech tts;
  private boolean localSpeech;
  private boolean closed;
  private int sequence;

  VoiceFeedback(Context context, Suppression suppression) {
    suppress = suppression;
    pool = new SoundPool.Builder().setMaxStreams(2).setAudioAttributes(new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build();
    pool.setOnLoadCompleteListener((p, id, status) -> { if (status == 0) loaded.add(id); });
    wake = load(context, "web/sfx/computerbeep_54.mp3");
    accept = load(context, "web/sfx/computerbeep_55.mp3");
    deny = load(context, "web/sfx/denybeep3.mp3");
    affirmative = load(context, "voice/affirmative.mp3");
    library = load(context, "web/sfx/accessinglibrarycomputerdata_clean.mp3");
    unable = load(context, "web/sfx/unabletocomply.mp3");
  }

  private int load(Context context, String path) {
    try (AssetFileDescriptor fd = context.getAssets().openFd(path)) {
      return pool.load(fd, 1);
    } catch (IOException missing) { return 0; }
  }

  // Optional numeric readings use an explicitly installed offline US voice. Original mode
  // never initializes this engine or substitutes a system voice for a missing recording.
  void prepareReadouts(Context context) {
    if (tts != null || closed) return;
    try {
      tts = new TextToSpeech(context.getApplicationContext(), status -> handler.post(() -> {
        if (closed || tts == null || status != TextToSpeech.SUCCESS) return;
        try {
          Set<Voice> voices = tts.getVoices();
          if (voices == null) return;
          for (Voice v : voices) {
            if (v.isNetworkConnectionRequired() || !Locale.US.equals(v.getLocale())) continue;
            if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
            if (tts.setVoice(v) == TextToSpeech.SUCCESS) {
              localSpeech = true;
              tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                public void onStart(String id) {}
                public void onDone(String id) { done(id); }
                public void onError(String id) { done(id); }
                private void done(String id) {
                  handler.post(() -> {
                    if (!closed && Integer.toString(sequence).equals(id)) suppress.hold(250);
                  });
                }
              });
              break;
            }
          }
        } catch (RuntimeException unavailable) { localSpeech = false; }
      }));
    } catch (RuntimeException unavailable) { localSpeech = false; }
  }

  static String numericText(String id, int value) {
    switch (id) {
      case "time": return new SimpleDateFormat("h:mm a", Locale.US).format(new Date());
      case "date": return new SimpleDateFormat("EEEE, MMMM d", Locale.US).format(new Date());
      case "chamber": return value >= 0 && value <= 120 ? "Chamber, " + value + " degrees Celsius." : null;
      case "temperature": return value >= 0 && value <= 500 ? "Nozzle, " + value + " degrees Celsius." : null;
      case "bed": return value >= 0 && value <= 150 ? "Print bed, " + value + " degrees Celsius." : null;
      case "nozzleTarget": return value >= 0 && value <= 300 ? "Nozzle target, " + value + " degrees Celsius." : null;
      case "bedTarget": return value >= 0 && value <= 100 ? "Bed target, " + value + " degrees Celsius." : null;
      case "speedStatus": return value >= 50 && value <= 166 ? "Print speed, " + value + " percent." : null;
      case "partFanStatus": case "auxFanStatus": case "chamberFanStatus":
        String fan = "partFanStatus".equals(id) ? "Part" : "auxFanStatus".equals(id) ? "Auxiliary" : "Chamber";
        return value >= 0 && value <= 100 ? fan + " fan, " + value + " percent." : null;
      case "amsHumidity": return value >= 0 && value <= 100 ? "A M S humidity, " + value + " percent." : null;
      case "materialStatus": return value >= 0 && value <= 100 ? "Filament remaining, " + value + " percent." : null;
      case "batteryTemp": return value >= 0 && value <= 100 ? "Battery, " + value + " degrees Celsius." : null;
      case "battery": return value >= 0 && value <= 100 ? "Battery, " + value + " percent." : null;
      case "progress": return value >= 0 && value <= 100 ? "Print, " + value + " percent complete." : null;
      case "remaining": return value >= 0 && value <= 100000 ? value + " minutes remaining." : null;
        case "eta": return value >= 0 && value <= 100000 ? "Estimated completion, " +
            new SimpleDateFormat("EEE h:mm a", Locale.US).format(new Date(System.currentTimeMillis() + value * 60000L)) : null;
        case "layer": return value >= 0 && value <= 100000 ? "Layer " + value + "." : null;
        case "remainingLayers": return value >= 0 && value <= 100000 ? value +
            (value == 1 ? " layer remaining." : " layers remaining.") : null;
      default: return null;
    }
  }

  private void play(int sound, float gain) {
    if (!closed && loaded.contains(sound)) pool.play(sound, gain, gain, 1, 0, 1f);
  }

  void activated(boolean cues) {
    if (cues) play(wake, .40f);
  }

  void result(String id, boolean ok, int value, boolean cues, boolean replies, boolean readouts) {
    final int current = ++sequence;
    if (cues) play(ok ? accept : deny, .38f);
    if (!replies) {
      suppress.hold(cues ? 730 : 220);
      return;
    }
    int delay = cues ? (ok ? 645 : 485) : 0;
    boolean files = ok && id.equals("files");
    String text = ok && readouts && localSpeech ? numericText(id, value) : null;
    suppress.hold(delay + (text != null ? 7000 : !ok ? 1590 : files ? 2440 : 1280));
    handler.postDelayed(() -> {
      if (closed || current != sequence) return;
      if (text != null && tts != null) {
        try {
          if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, Integer.toString(current)) == TextToSpeech.SUCCESS) return;
        } catch (RuntimeException unavailable) { /* use original acknowledgement */ }
      }
      play(!ok ? unable : files ? library : affirmative, .55f);
    }, delay);
  }

  void cancel() {
    sequence++;
    handler.removeCallbacksAndMessages(null);
    if (tts != null) tts.stop();
    pool.autoPause();
  }

  // Only used for explicit app launches. A short cue plus the fixed affirmative
  // fits in two seconds. No voice recognition or numeric readouts continue here.
  void finishLaunch() {
    handler.postDelayed(this::close, 2000);
  }

  @Override public void close() {
    if (closed) return;
    closed = true;
    cancel();
    if (tts != null) tts.shutdown();
    tts = null;
    pool.release();
  }
}
