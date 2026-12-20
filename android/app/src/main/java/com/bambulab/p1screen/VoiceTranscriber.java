package com.bambulab.p1screen;

import android.content.res.AssetManager;
import com.k2fsa.sherpa.onnx.OnlineModelConfig;
import com.k2fsa.sherpa.onnx.OnlineRecognizer;
import com.k2fsa.sherpa.onnx.OnlineRecognizerConfig;
import com.k2fsa.sherpa.onnx.OnlineStream;
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** One local decoder, with a new stream only for the time between wake and endpoint. */
final class VoiceTranscriber implements AutoCloseable {
  private static final String ROOT = "voice/natural/";
  // Flush right context with synthetic silence, not an extra wait on the microphone.
  private static final float[] PAD = new float[VoiceTurn.RATE * 128 / 100];
  private final OnlineRecognizer decoder;
  private final VoiceLanguage language = new VoiceLanguage();
  private OnlineStream stream;
  private String partial = "";
  private boolean wakeOnly;
  private String unresolved;

  VoiceTranscriber(AssetManager assets) throws IOException, JSONException {
    phrases(assets, "voice/commands.json");
    phrases(assets, "voice/natural.json");
    OnlineTransducerModelConfig net = new OnlineTransducerModelConfig();
    net.setEncoder(ROOT + "encoder.int8.onnx");
    net.setDecoder(ROOT + "decoder.onnx");
    net.setJoiner(ROOT + "joiner.int8.onnx");
    OnlineModelConfig model = new OnlineModelConfig();
    model.setTransducer(net);
    model.setTokens(ROOT + "tokens.txt");
    model.setProvider("cpu");
    model.setNumThreads(2);
    model.setDebug(false);
    OnlineRecognizerConfig config = new OnlineRecognizerConfig();
    config.setModelConfig(model);
    config.setEnableEndpoint(false);
    config.setDecodingMethod("greedy_search");
    decoder = new OnlineRecognizer(assets, config);
  }

  private void phrases(AssetManager assets, String path) throws IOException, JSONException {
    StringBuilder content = new StringBuilder();
    try (BufferedReader reader = new BufferedReader(new InputStreamReader(
        assets.open(path), StandardCharsets.UTF_8))) {
      String row;
      while ((row = reader.readLine()) != null) content.append(row);
    }
    JSONObject catalog = new JSONObject(content.toString());
    Iterator<String> keys = catalog.keys();
    while (keys.hasNext()) {
      String id = keys.next();
      JSONArray phrases = catalog.getJSONArray(id);
      for (int i = 0; i < phrases.length(); i++) language.add(id, phrases.getString(i));
    }
  }

  void start(float[] prefix) {
    reset();
    stream = decoder.createStream("");
    // Queue the overlap now, but decode it with the next microphone frame.
    // The wake event, chime and display can start before the first ASR pass.
    if (prefix != null) stream.acceptWaveform(prefix, VoiceTurn.RATE);
  }

  void accept(float[] block) {
    stream.acceptWaveform(block, VoiceTurn.RATE);
    drain();
  }

  private void drain() {
    boolean changed = false;
    while (decoder.isReady(stream)) {
      decoder.decode(stream);
      changed = true;
    }
    if (!changed) return;
    String text = decoder.getResult(stream).getText().trim();
    wakeOnly = text.equalsIgnoreCase("computer") || text.equals("电脑");
    // Keep the replayed wake out of captions, text planning and slot parsing.
    if (text.startsWith("电脑")) text = text.substring(2).trim();
    else if (text.regionMatches(true, 0, "computer ", 0, 9)) text = text.substring(9).trim();
    partial = wakeOnly ? "" : text;
  }

  VoiceLanguage language() { return language; }
  String text() { return partial; }
  boolean wakeOnly() { return wakeOnly; }
  String unresolved() { return unresolved; }

  String finish(VoiceTurn turn, String previous) {
    stream.acceptWaveform(PAD, VoiceTurn.RATE);
    stream.inputFinished();
    drain();
    String vote = turn.vote();
    if (partial.isEmpty()) return "timeout";
    String action = language.resolve(partial, vote, previous);
    if (!"unknown".equals(action) || vote != null) return action;
    String clipped = VoiceLanguage.clipped(partial, turn.agreement());
    if (!"unknown".equals(clipped)) return clipped;
    String plan = VoicePlan.compose(language, partial, previous);
    if (plan != null) return plan;
    // Only the final, non-vetoed text of an explicit wake is eligible for routing.
    // The detector additionally excludes short answers and all continuation windows.
    if (VoicePlan.shareable(partial)) unresolved = partial;
    return "unknown";
  }

  void reset() {
    if (stream != null) stream.release();
    stream = null;
    partial = "";
    wakeOnly = false;
    unresolved = null;
  }

  @Override public void close() {
    reset();
    decoder.release();
  }
}
