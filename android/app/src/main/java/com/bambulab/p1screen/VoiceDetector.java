package com.bambulab.p1screen;

import android.content.res.AssetManager;
import com.k2fsa.sherpa.onnx.KeywordSpotter;
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig;
import com.k2fsa.sherpa.onnx.KeywordSpotterResult;
import com.k2fsa.sherpa.onnx.OnlineModelConfig;
import com.k2fsa.sherpa.onnx.OnlineStream;
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig;

/** Audio worker only. Wake detection and the larger command search never run concurrently. */
final class VoiceDetector implements AutoCloseable {
  private static final float[] SILENCE = new float[VoiceTurn.FRAME];
  interface Captions { void update(String text, int level); }
  private final VoiceTurn turn = new VoiceTurn();
  private final VoiceTurn.Onset onset = new VoiceTurn.Onset();
  private final KeywordSpotter wake;
  private final VoiceWake words;
  private final VoiceFastWake fast;
  private int sensitivity = VoiceWake.DEFAULT;
  private String wakeKeywords;
  private VoiceWake.Filter wakeFilter = new VoiceWake.Filter(sensitivity);
  private final KeywordSpotter commands;
  private final VoiceTranscriber speech;
  private final Captions captions;
  private String displayed = "";
  private int shownLevel;
  private OnlineStream stream;
  private OnlineStream alternate;
  private boolean listening;
  private boolean continuation;
  private String proposal, finalText, pendingValue;
  private int finalQuiet;
  private String checkedPartial, quick;

  VoiceLanguage language() { return speech == null ? null : speech.language(); }
  String finalText() { return finalText; }
  String pendingValue() { return pendingValue; }
  int finalQuiet() { return finalQuiet; }
  private int frames;
  private int tailSamples;

  VoiceDetector(AssetManager assets) {
    this(assets, (text, level) -> {});
  }

  VoiceDetector(AssetManager assets, Captions captions) {
    this.captions = captions;
    try {
      words = new VoiceWake(assets.open("voice/wake.txt"));
    } catch (java.io.IOException invalid) {
      throw new IllegalStateException("Cannot load wake words", invalid);
    }
    VoiceFastWake extra;
    try {
      extra = new VoiceFastWake(assets.open("voice/fast-wake.bin"));
    } catch (java.io.IOException unavailable) {
      extra = null; // Older installations can still use the bilingual spotter.
    }
    fast = extra;
    wakeKeywords = words.keywords(sensitivity);
    wake = build(assets, true);
    try {
      commands = build(assets, false);
    } catch (RuntimeException | LinkageError failure) {
      wake.release();
      throw failure;
    }
    VoiceTranscriber transcriber = null;
    try {
      transcriber = new VoiceTranscriber(assets);
    } catch (java.io.IOException | org.json.JSONException | RuntimeException | LinkageError unavailable) {
      // An old/incomplete asset pack must not make the basic, local KWS unusable.
    }
    speech = transcriber;
    reset();
  }

  boolean hasSpeech() { return speech != null; }

  /** A short local answer after a result. Start completely fresh, without replaying the chime. */
  void beginAnswer() {
    if (speech == null) throw new IllegalStateException("no transcriber");
    reset();
    stream.release();
    stream = commands.createStream("");
    alternate = commands.createStream("");
    turn.begin();
    tailSamples = VoiceTurn.SHIFT;
    alternate.acceptWaveform(new float[tailSamples], VoiceTurn.RATE);
    speech.start(null);
    listening = continuation = true;
  }

  String takeProposal() {
    String text = proposal;
    proposal = null;
    return text;
  }

  private static KeywordSpotter build(AssetManager assets, boolean wake) {
    OnlineTransducerModelConfig transducer = new OnlineTransducerModelConfig();
    transducer.setEncoder("voice/encoder.onnx");
    transducer.setDecoder("voice/decoder.onnx");
    transducer.setJoiner("voice/joiner.onnx");
    OnlineModelConfig model = new OnlineModelConfig();
    model.setTransducer(transducer);
    model.setTokens("voice/tokens.txt");
    model.setProvider("cpu");
    model.setNumThreads(1);
    model.setDebug(false);
    KeywordSpotterConfig config = new KeywordSpotterConfig();
    config.setModelConfig(model);
    config.setKeywordsFile(wake ? "voice/wake-ignore.txt" : "voice/commands.txt");
    config.setKeywordsScore(wake ? 1.2f : 2.1f);
    config.setKeywordsThreshold(wake ? .40f : .09f);
    config.setMaxActivePaths(wake ? 4 : 8);
    config.setNumTrailingBlanks(1);
    return new KeywordSpotter(assets, config);
  }

  // Capture thread only. Swap the small search stream, never the microphone, models or
  // an in-progress command. During a turn, reset() picks up the change at the next wake.
  void setWakeSensitivity(int percent) {
    if (sensitivity == percent) return;
    sensitivity = VoiceWake.clamp(percent);
    wakeKeywords = words.keywords(sensitivity);
    wakeFilter = new VoiceWake.Filter(sensitivity);
    if (!listening) reset();
  }

  void reset() {
    if (speech != null) speech.reset();
    displayed = "";
    shownLevel = 0;
    if (stream != null) stream.release();
    if (alternate != null) alternate.release();
    alternate = null;
    wakeFilter.reset();
    if (fast != null) fast.reset();
    stream = wake.createStream(wakeKeywords);
    listening = false;
    continuation = false;
    proposal = finalText = pendingValue = null;
    finalQuiet = 0;
    checkedPartial = quick = null;
    frames = 0;
    onset.clear();
    turn.clear();
  }

  String accept(float[] samples) {
    return accept(samples, null);
  }

  String accept(float[] samples, String previous) {
    proposal = null;
    if (!listening) {
      turn.remember(samples);
      String quick = fast == null ? null : fast.accept(samples, sensitivity);
      stream.acceptWaveform(wakeFilter.apply(samples), VoiceTurn.RATE);
      while (wake.isReady(stream)) {
        wake.decode(stream);
        String keyword = wake.getResult(stream).getKeyword().trim();
        if (VoiceTurn.wakeSamples(keyword) > 0) return beginCommand(keyword, false);
        if (!keyword.isEmpty()) wake.reset(stream);
      }
      if (quick != null) return beginCommand(quick, true);
      // Bound an all-day stream, retaining an overlap at the rollover.
      if (++frames >= 15000) {
        float[] prefix = turn.begin();
        reset();
        stream.acceptWaveform(wakeFilter.apply(prefix), VoiceTurn.RATE);
      }
      return null;
    }
    turn.observe(samples);
    decodeCommands(samples);
    if (speech != null) {
      return transcribe(samples, previous);
    }
    String decision = turn.decision();
    if (decision != null) reset();
    return decision;
  }

  private String beginCommand(String keyword, boolean early) {
    stream.release();
    stream = commands.createStream("");
    // Two alignments share the same model. Only local decoders receive history.
    alternate = commands.createStream("");
    float[] prefix = turn.begin();
    boolean chinese = "diannao".equals(keyword);
    tailSamples = early ? (chinese ? 6 : 10) * VoiceTurn.FRAME : VoiceTurn.wakeSamples(keyword);
    int start = prefix.length - tailSamples;
    stream.acceptWaveform(java.util.Arrays.copyOfRange(prefix, start + VoiceTurn.SHIFT, prefix.length), VoiceTurn.RATE);
    alternate.acceptWaveform(start == 0 ? prefix : java.util.Arrays.copyOfRange(prefix, start, prefix.length), VoiceTurn.RATE);
    if (speech != null) {
      // A fast hit may precede the final syllable. Replaying a whole wake
      // window gives the local ASR the initial consonant of a joined command.
      // The veto streams above keep their original, shorter alignments.
      int overlap = (chinese ? 12 : 19) * VoiceTurn.FRAME;
      if (early) onset.start(prefix, chinese);
      speech.start(early ? null : java.util.Arrays.copyOfRange(prefix, prefix.length - overlap, prefix.length));
    }
    listening = true;
    return "computer";
  }

  private void caption(boolean done) {
    int level = done ? 0 : turn.level();
    String text = speech.text();
    if (text.equals(displayed) && (level == shownLevel || (!done && turn.elapsed() % 100 != 0))) return;
    displayed = text;
    shownLevel = level;
    captions.update(text, level);
  }

  private String transcribe(float[] samples, String previous) {
    float[] localSamples = onset.accept(samples, turn.quietMs());
    if (localSamples != null) speech.accept(localSamples);
    caption(false);
    boolean early = !turn.endOfSpeech(!speech.text().isEmpty() || continuation && speech.wakeOnly(), false,
        speech.text());
    String readback = null;
    if (turn.canFinishQuery()) {
      if (!speech.text().equals(checkedPartial)) {
        checkedPartial = speech.text();
        quick = speech.language().quickAction(checkedPartial);
      }
      readback = quick;
    }
    // Never dispatch the beginning of a sentence cut short by the time limit.
    int quiet = turn.quietMs();
    if (early && !VoiceLanguage.canEndEarly(readback, quiet)) return null;
    String result = turn.late() ? "timeout" : finish(previous, quiet, readback != null);
    // A later word, a veto or a different final interpretation invalidates
    // the short path. It must never turn a partial query into a printer write.
    if (readback != null && (!readback.equals(result) || !readback.equals(speech.language().quickAction(speech.text())))) {
      result = "cancel";
    }
    caption(true);
    if (continuation && speech.wakeOnly() && !turn.late()) {
      // A speaker may deliberately repeat the wake word during a follow-up window.
      beginAnswer();
      continuation = false;
      return "computer";
    }
    String text = !continuation && "unknown".equals(result) ? speech.unresolved() : null;
    String local = continuation ? null : speech.text();
    // Withhold doubtful numeric commands even without a network connection.
    // Only a fresh wake may ask for an independent transcription of the slot.
    String check = speech.weakValue(result) ? result : null;
    if (check != null) result = "unknown";
    reset();
    pendingValue = local == null ? null : check;
    finalQuiet = quiet;
    finalText = local;
    proposal = text;
    return result;
  }

  private void decodeCommands(float[] block) {
    decode(stream, block, 1);
    decode(alternate, block, 2);
    if (speech != null) turn.collectVote();
  }

  private String finish(String previous, int quietMs, boolean readback) {
    // The two keyword streams are offset by 60 ms. A real end of speech can
    // fall between their final chunks. Supply right context to both; never
    // substitute one stream's vote for the other or wait for another utterance.
    if (turn.heardSpeech()) {
      for (int i = 0; i < 15; i++) {
        turn.observe(SILENCE);
        decodeCommands(SILENCE);
      }
    }
    return speech.finish(turn, previous, quietMs, readback);
  }

  private void decode(OnlineStream input, float[] samples, int source) {
    input.acceptWaveform(samples, VoiceTurn.RATE);
    while (commands.isReady(input)) {
      commands.decode(input);
      KeywordSpotterResult result = commands.getResult(input);
      String key = result.getKeyword().trim();
      if (!key.isEmpty()) {
        float[] times = result.getTimestamps();
        // Native timestamps start at the beginning of the replayed wake tail.
        int prefixMs = (tailSamples - (source == 1 ? VoiceTurn.SHIFT : 0)) / (VoiceTurn.RATE / 1000);
        int startMs = times.length == 0 ? -1 : Math.round(times[0] * 1000) - prefixMs;
        turn.hit(key, source, startMs);
        commands.reset(input);
      }
    }
  }

  @Override public void close() {
    turn.clear();
    if (speech != null) speech.close();
    if (stream != null) stream.release();
    if (alternate != null) alternate.release();
    commands.release();
    wake.release();
  }
}
