package com.bambulab.p1screen;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InterruptedIOException;
import java.net.Proxy;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okio.BufferedSink;

/** Single worker owns settings/save/chat. Only cancel crosses threads. */
final class VoiceModelClient {
  static final class Failure extends Exception {
    private static final long serialVersionUID = 1L;
    final String code;
    Failure(String code) { super(code); this.code = code; }
  }

  static final String AUDIO_MODEL = "mimo-v2.6-flash";
  private static final String GO = "https://opencode.ai/zen/go/v1/chat/completions";
  private static final String TRANSCRIBE = "Transcribe this one short Chinese or English voice command verbatim. "
      + "Output only the original words in the original language. Preserve negation, corrections, numbers and units. "
      + "No explanations or actions. If silent, unclear or not speech, return [inaudible]. "
      + "Possible vocabulary: 仓温, 热床, 喷嘴, 恒温, 部件风扇, 辅助风扇, 机箱风扇, 打印速度, "
      + "静音, 标准, 运动, 狂暴, 料箱, 料槽, 耗材, AMS, G代码. Never fill in missing words or values.";
  private static final int TIMEOUT_MS = 7000;
  // Leave time for the optional text fallback inside the same voice turn.
  private static final int AUDIO_TIMEOUT_MS = 4500;
  private final VoiceModelStore store;
  private final String conversation = java.util.UUID.randomUUID().toString();
  private final OkHttpClient http;
  private final AtomicReference<Exchange> active = new AtomicReference<>();

  VoiceModelClient(Context context) {
    this(new VoiceModelStore(context), new OkHttpClient.Builder());
  }

  VoiceModelClient(VoiceModelStore store, OkHttpClient.Builder builder) {
    this.store = store;
    http = builder.proxy(Proxy.NO_PROXY)
        .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false)
        .callTimeout(TIMEOUT_MS, TimeUnit.MILLISECONDS).build();
  }

  // "available" describes BYOK capability. Keyless endpoints also work on API 21/22.
  JSONObject settings() {
    JSONObject result = new JSONObject();
    VoiceModelStore.Config config = null;
    try {
      config = store.read();
    } catch (Failure ignored) {
      // Report unavailable without exposing storage errors to the bridge.
    }
    try {
      result.put("enabled", config != null && config.enabled);
      result.put("baseUrl", config == null ? "" : config.baseUrl);
      result.put("model", config == null ? "" : config.model);
      result.put("hasKey", config != null && config.hasKey());
      result.put("audioAvailable", audioAvailable(config));
      result.put("dictation", audioAvailable(config) && config.dictation);
      result.put("available", config != null && store.available());
    } catch (JSONException impossible) {
      throw new AssertionError();
    }
    return result;
  }

  String save(boolean enabled, String baseUrl, String model, String newKey, boolean clearKey) {
    try {
      store.save(enabled, baseUrl, model, newKey, clearKey);
      return "";
    } catch (Failure e) {
      return e.code;
    }
  }

  void cancel() {
    Exchange current = active.get();
    if (current != null) current.cancel();
  }

  static boolean audioAvailable(VoiceModelStore.Config config) {
    if (config == null || !config.enabled || !config.hasKey()) return false;
    try { return GO.equals(VoiceModelEndpoint.parse(config.baseUrl).target.toString()); }
    catch (Failure invalid) { return false; }
  }

  String dictation(boolean on) {
    try { store.dictation(on); return ""; }
    catch (Failure e) { return e.code; }
  }

  String transcribe(byte[] wav) throws Failure {
    if (wav == null || wav.length < 44 + 3200 || wav.length > 44 + 384000) throw new Failure("invalid_input");
    return request(null, null, wav);
  }

  String chat(String system, String user) throws Failure {
    return request(system, user, null);
  }

  private String request(String system, String user, byte[] wav) throws Failure {
    Exchange exchange = new Exchange(wav == null ? TIMEOUT_MS : AUDIO_TIMEOUT_MS);
    active.set(exchange);
    try {
      VoiceModelStore.Config config = store.read();
      if (!config.enabled) throw new Failure("disabled");
      if (config.model.isEmpty()) throw new Failure("invalid_model");
      VoiceModelEndpoint endpoint = VoiceModelEndpoint.parse(config.baseUrl);
      boolean go = GO.equals(endpoint.target.toString());
      JSONObject body = new JSONObject().put("stream", false);
      if (wav != null) {
        if (!go || !config.dictation || !config.hasKey()) throw new Failure("disabled");
        JSONObject data = new JSONObject().put("format", "wav").put("data", okio.ByteString.of(wav).base64());
        JSONArray parts = new JSONArray()
            .put(new JSONObject().put("type", "text").put("text", TRANSCRIBE))
            .put(new JSONObject().put("type", "input_audio").put("input_audio", data));
        body.put("model", AUDIO_MODEL).put("temperature", 0).put("max_tokens", 120)
            .put("thinking", new JSONObject().put("type", "disabled"))
            .put("messages", new JSONArray().put(new JSONObject().put("role", "user").put("content", parts)));
      } else {
        if (system == null || user == null || system.length() > 16384 || user.length() > 16384
            || blank(user)) throw new Failure("invalid_input");
        JSONArray messages = new JSONArray()
            .put(new JSONObject().put("role", "system").put("content", system))
            .put(new JSONObject().put("role", "user").put("content", user));
        boolean flashLow = go && "deepseek-v4.1-flash_low".equals(config.model);
        body.put("model", flashLow ? "deepseek-v4.1-flash" : config.model).put("messages", messages);
        if (flashLow) body.put("reasoning_effort", "low");
      }
      Request.Builder builder = new Request.Builder().url(endpoint.target).post(new ChatBody(body.toString()));
      if (go) builder.header("User-Agent", "P1S-LCARS-Voice/1.3.55").header("x-opencode-session", conversation);
      store.authorize(builder, config, endpoint);
      Request request = builder.build();
      String result = exchange.run(http.newCall(request));
      String auth = request.header("Authorization");
      if (auth != null && result.contains(auth.substring("Bearer ".length()))) throw new Failure("invalid_response");
      return result;
    } catch (JSONException | RuntimeException e) {
      throw new Failure("request");
    } finally {
      active.compareAndSet(exchange, null);
    }
  }

  static boolean blank(String value) {
    for (int i = 0; i < value.length(); i++) {
      char c = value.charAt(i);
      if (!Character.isWhitespace(c) && !Character.isSpaceChar(c)) return false;
    }
    return true;
  }

  // Also prevent replay on a 503 with Retry-After: 0, independent of connection retries.
  private static final class ChatBody extends RequestBody {
    private final byte[] bytes;

    ChatBody(String json) { bytes = json.getBytes(StandardCharsets.UTF_8); }
    @Override public boolean isOneShot() { return true; }
    @Override public MediaType contentType() { return MediaType.get("application/json; charset=utf-8"); }
    @Override public long contentLength() { return bytes.length; }
    @Override public void writeTo(BufferedSink sink) throws IOException { sink.write(bytes); }
  }

  // A synchronous execute() can remain stuck in platform DNS even after Call.cancel().
  // Bound the worker's wait separately; late callbacks belong only to this exchange.
  private static final class Exchange implements Callback {
    private final long deadline;
    private final CountDownLatch done = new CountDownLatch(1);
    private volatile Call call;
    private volatile boolean cancelled;
    private String result;
    private Failure failure;

    Exchange(int budgetMs) {
      deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(budgetMs);
    }

    void cancel() {
      cancelled = true;
      done.countDown();
      Call current = call;
      if (current != null) current.cancel();
    }

    String run(Call request) throws Failure {
      call = request;
      if (cancelled) throw new Failure("cancelled");
      if (deadline - System.nanoTime() <= 0) throw new Failure("timeout");
      request.enqueue(this);
      try {
        if (!done.await(deadline - System.nanoTime(), TimeUnit.NANOSECONDS)) {
          request.cancel();
          throw new Failure("timeout");
        }
      } catch (InterruptedException e) {
        cancel();
        Thread.currentThread().interrupt();
      }
      if (cancelled) throw new Failure("cancelled");
      if (failure != null) throw failure;
      return result;
    }

    @Override public void onFailure(Call call, IOException e) {
      failure = new Failure(e instanceof InterruptedIOException ? "timeout" : "network");
      done.countDown();
    }

    @Override public void onResponse(Call call, Response response) {
      try (Response reply = response) {
        if (reply.code() != 200) throw new Failure("http_" + reply.code());
        result = VoiceModelResponse.read(reply.body());
      } catch (Failure e) {
        failure = e;
      } catch (IOException e) {
        failure = new Failure(e instanceof InterruptedIOException ? "timeout" : "network");
      } catch (RuntimeException e) {
        failure = new Failure("invalid_response");
      } finally {
        done.countDown();
      }
    }
  }
}
