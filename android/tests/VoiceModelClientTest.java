package com.bambulab.p1screen;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Objects;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.zip.GZIPOutputStream;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;

import okhttp3.Dispatcher;
import okhttp3.OkHttpClient;
import okhttp3.Protocol;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/** Desktop JVM test with Android JSON and Os.rename adapters. No device or credentials. */
public final class VoiceModelClientTest {
  private static final String OK = "{\"choices\":[{\"message\":{\"role\":\"assistant\","
      + "\"content\":\"答复\"},\"finish_reason\":\"stop\"}],\"usage\":{\"tokens\":2}}";
  private static final String BASE = "https://fake.invalid/gateway/v1";
  private static final String FIRST = "synthetic-A-0123456789";
  private static final String SECOND = "synthetic-B-9876543210";
  private final Dispatcher dispatcher = new Dispatcher();
  private final AtomicReference<Request> captured = new AtomicReference<>();
  private final AtomicInteger hits = new AtomicInteger();
  private final CountDownLatch waiting = new CountDownLatch(1);
  private final CountDownLatch release = new CountDownLatch(1);
  private volatile String body;
  private volatile String method, path, authorization, contentType;
  private volatile String reply = OK;
  private volatile int status = 200;
  private volatile boolean gzip;

  private static void eq(Object expected, Object actual) {
    if (!Objects.equals(expected, actual)) throw new AssertionError("unexpected value");
  }

  private static void fail(VoiceModelClient client, String code) throws Exception {
    try {
      client.chat("system", "user");
      throw new AssertionError("expected " + code);
    } catch (VoiceModelClient.Failure failure) {
      eq(code, failure.code);
      eq(code, failure.getMessage());
      eq(null, failure.getCause());
    }
  }

  private static void urls() throws Exception {
    for (String url : new String[] {
        "", "ftp://127.0.0.1", "http://localhost", "http://192.168.1.2.invalid", "http://8.8.8.8",
        "http://0.0.0.0", "http://169.254.169.254", "http://172.15.2.3", "http://172.32.0.1",
        "http://192.169.0.1", "http://127.1", "http://2130706433", "http://0177.0.0.1",
        "http://10.000.0.1", "http://10.0.0.256", "http://[::]", "http://[::ffff:127.0.0.1]",
        "http://[2001:db8::1]", "http://[fe80::1%25eth0]", "https://user:pass@fake.invalid",
        "https://@fake.invalid", "https://fake.invalid/?", "https://fake.invalid/#", "https://fake.invalid?a=b",
        "https://fake.invalid:0", "https://fake.invalid:65536", "https://fake.invalid:",
        "https:///fake.invalid", "https://fake.invalid\\@example.org", "https://fake.invalid/\r\nheader",
        "https://fake.invalid/a/../v1", "https://fake.invalid/a/%2e%2e/b", "https://fake.invalid/a//v1"
    }) {
      try {
        VoiceModelEndpoint.parse(url);
        throw new AssertionError("accepted " + url);
      } catch (VoiceModelClient.Failure e) {
        eq("invalid_url", e.code);
      }
    }
    for (String host : new String[] {"127.0.0.2", "10.0.0.1", "172.16.0.1", "172.31.255.254",
        "192.168.1.1", "[::1]", "[fd01::2]", "[fc00::1]"}) {
      eq("http://" + host + ":8080/v1/chat/completions",
          VoiceModelEndpoint.parse("http://" + host + ":8080").target.toString());
    }
    for (String suffix : new String[] {"", "/", "/chat/completions", "/chat/completions/"}) {
      eq(BASE + "/chat/completions", VoiceModelEndpoint.parse(BASE + suffix).target.toString());
    }
    eq("https://fake.invalid/custom/chat/completions",
        VoiceModelEndpoint.parse("https://fake.invalid/custom").target.toString());
  }

  private OkHttpClient.Builder builder() {
    return new OkHttpClient.Builder().dispatcher(dispatcher).dns(host -> {
      throw new UnknownHostException("external DNS forbidden");
    });
  }

  private VoiceModelClient fake(VoiceModelStore store) {
    // Return before DNS or sockets. Inspect the actual HTTPS request built by the client.
    return new VoiceModelClient(store, builder().addInterceptor(chain -> {
      captured.set(chain.request());
      return new Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1)
          .code(200).message("OK").body(ResponseBody.create(reply, null)).build();
    }));
  }

  private void config(File directory, VoiceModelStore store) throws Exception {
    VoiceModelClient c = fake(store);
    eq(false, c.settings().getBoolean("enabled"));
    eq(true, c.settings().getBoolean("available"));
    fail(c, "disabled");
    eq("invalid_model", c.save(true, BASE, " ", FIRST, false));
    eq("invalid_key", c.save(true, BASE, "m", "bad\r\nkey", false));
    eq("key_conflict", c.save(true, BASE, "m", FIRST, true));
    eq("http_key", c.save(true, "http://127.0.0.1", "m", FIRST, false));
    eq("", c.save(true, BASE, "m", FIRST, false));
    eq(7, c.settings().length());
    eq(true, c.settings().getBoolean("hasKey"));
    eq(false, c.settings().toString().contains(FIRST));
    File file = new File(directory, "voice-model.bin");
    byte[] record = Files.readAllBytes(file.toPath());
    eq(false, new String(record, StandardCharsets.ISO_8859_1).contains(FIRST));
    eq("", c.save(false, BASE + "/chat/completions/", "next", " \u3000 ", false));
    fail(c, "disabled");
    eq(null, captured.get());
    eq("", c.save(true, BASE, "next", null, false));
    eq("key_endpoint", c.save(true, BASE + "/different", "m", "", false));
    eq("key_endpoint", c.save(true, BASE.replace("invalid/", "invalid:444/"), "m", "", false));
    eq("key_endpoint", c.save(true, "https://other.invalid/v1", "m", "", false));
    eq(BASE, c.settings().getString("baseUrl"));
    eq("答复", fake(store).chat("s", "u"));
    eq("Bearer " + FIRST, captured.get().header("Authorization"));
    eq("", c.save(true, BASE, "m", SECOND, false));
    eq("答复", c.chat("s", "u"));
    eq("Bearer " + SECOND, captured.get().header("Authorization"));
    String profile = "deepseek-v4.1-flash_low";
    for (boolean go : new boolean[]{true, false}) {
      eq("", c.save(true, go ? "https://opencode.ai/zen/go/v1" : BASE, profile, SECOND, false));
      eq("答复", c.chat("rules", "Go home"));
      Request r = captured.get();
      okio.Buffer buffer = new okio.Buffer();
      r.body().writeTo(buffer);
      JSONObject payload = new JSONObject(buffer.readUtf8());
      eq(go ? "deepseek-v4.1-flash" : profile, payload.getString("model"));
      eq(profile, c.settings().getString("model"));
      eq(go ? 4 : 3, payload.length());
      if (go) eq("low", payload.getString("reasoning_effort"));
      eq(go, r.header("x-opencode-session") != null);
      eq(go, c.settings().getBoolean("audioAvailable"));
      eq(false, c.settings().getBoolean("dictation"));
      byte[] wav = new byte[6400];
      try { c.transcribe(wav); throw new AssertionError("unapproved audio"); }
      catch (VoiceModelClient.Failure expected) { eq("disabled", expected.code); }
      eq(go ? "" : "disabled", c.dictation(true));
      if (go) {
        eq(true, fake(store).settings().getBoolean("dictation"));
        eq("答复", c.transcribe(wav));
        okio.Buffer audio = new okio.Buffer();
        captured.get().body().writeTo(audio);
        JSONObject body = new JSONObject(audio.readUtf8());
        eq("mimo-v2.6-flash", body.getString("model"));
        eq("input_audio", body.getJSONArray("messages").getJSONObject(0).getJSONArray("content").getJSONObject(1).getString("type"));
        eq(profile, c.settings().getString("model"));
        eq("", c.save(true, "https://opencode.ai/zen/go/v1", profile, SECOND, false));
        eq(false, c.settings().getBoolean("dictation"));
        eq(true, r.header("User-Agent").startsWith("P1S-LCARS-Voice/"));
        eq("答复", c.chat("rules", "Go home"));
        eq(r.header("x-opencode-session"), captured.get().header("x-opencode-session"));
      }
    }
    eq("", c.save(true, BASE, "m", SECOND, false));
    reply = OK.replace("答复", SECOND);
    fail(c, "invalid_response");
    reply = OK;
    eq("", c.save(true, BASE + "/other", "m", FIRST, false));
    eq("答复", c.chat("s", "u"));
    eq("Bearer " + FIRST, captured.get().header("Authorization"));
    eq("", c.save(true, BASE, "m", "", true));
    eq(false, c.settings().getBoolean("hasKey"));
    eq("答复", c.chat("s", "u"));
    eq(null, captured.get().header("Authorization"));

    // A changed endpoint in a copied record must fail authentication before dispatch.
    String changed = new String(record, StandardCharsets.ISO_8859_1).replace("gateway", "another");
    Files.write(file.toPath(), changed.getBytes(StandardCharsets.ISO_8859_1));
    captured.set(null);
    fail(c, "key_unavailable");
    eq(null, captured.get());
    Files.write(file.toPath(), new byte[] {0, 1});
    eq(false, c.settings().getBoolean("available"));
    fail(c, "storage");
    eq("storage", c.save(true, BASE, "m", "", false));
    eq("", c.save(false, "", "", "", true));
    eq(true, c.settings().getBoolean("available"));
    VoiceModelClient legacy = fake(new VoiceModelStore(directory, null));
    eq(false, legacy.settings().getBoolean("available"));
    eq("key_unavailable", legacy.save(true, BASE, "m", FIRST, false));
    eq("", legacy.save(true, "http://127.0.0.1", "m", "", false));
  }

  private void serve(HttpExchange exchange) throws IOException {
    try {
      hits.incrementAndGet();
      path = exchange.getRequestURI().toString();
      method = exchange.getRequestMethod();
      authorization = exchange.getRequestHeaders().getFirst("Authorization");
      contentType = exchange.getRequestHeaders().getFirst("Content-Type");
      body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
      if (status == 302) exchange.getResponseHeaders().add("Location", "/redirect");
      if (status == 503) exchange.getResponseHeaders().add("Retry-After", "0");
      if (status == 0) {
        waiting.countDown();
        try { release.await(5, TimeUnit.SECONDS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return;
      }
      boolean compressed = gzip;
      if (compressed) exchange.getResponseHeaders().add("Content-Encoding", "gzip");
      exchange.sendResponseHeaders(status, 0); // chunked, no length hint
      try (OutputStream out = compressed ? new GZIPOutputStream(exchange.getResponseBody())
                                         : exchange.getResponseBody()) {
        out.write(reply.getBytes(StandardCharsets.UTF_8));
      }
    } finally {
      exchange.close();
    }
  }

  private void transport(VoiceModelStore store) throws Exception {
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext("/", this::serve);
    server.start();
    try {
      VoiceModelClient client = new VoiceModelClient(store, builder());
      String url = "http://127.0.0.1:" + server.getAddress().getPort() + "/gateway/v1/";
      eq("", client.save(true, url, "test-model", "", true));
      try {
        client.chat("s", "\u3000");
        throw new AssertionError("expected invalid_input");
      } catch (VoiceModelClient.Failure failure) {
        eq("invalid_input", failure.code);
      }
      eq(0, hits.get());
      String input = "引号\"\\\n下一行";
      eq("答复", client.chat("rules", input));
      eq("POST", method);
      eq("/gateway/v1/chat/completions", path);
      eq(null, authorization);
      eq("application/json; charset=utf-8", contentType);
      JSONObject json = new JSONObject(body);
      eq(3, json.length());
      eq(false, json.getBoolean("stream"));
      eq("test-model", json.getString("model"));
      JSONArray messages = json.getJSONArray("messages");
      eq(2, messages.length());
      eq("system", messages.getJSONObject(0).getString("role"));
      eq("rules", messages.getJSONObject(0).getString("content"));
      eq("user", messages.getJSONObject(1).getString("role"));
      eq(input, messages.getJSONObject(1).getString("content"));
      for (int code : new int[] {206, 302, 401, 429, 503}) {
        int before = hits.get();
        reply = FIRST;
        status = code;
        fail(client, "http_" + code);
        eq(before + 1, hits.get());
      }
      status = 200;
      for (String malformed : Arrays.asList("{}", "[]", OK + "{}", OK.substring(0, OK.length() - 2),
          OK.replace("\"role\":\"assistant\",", ""), OK.replace("\"答复\"", "null"),
          OK.replace("\"答复\"", "\"a\",\"content\":\"b\""), OK.replace("答复", "\u3000"),
          OK.replace("assistant", "user"), OK.replace("\"答复\"", "123"), OK.replace("\"答复\"", "[]"),
          OK.replace("答复", "  "), OK.replace("stop", "tool_calls"), OK.replace("stop", "content_filter"),
          OK.replace(",\"finish_reason\":\"stop\"", ""))) {
        reply = malformed;
        fail(client, "invalid_response");
      }
      reply = OK.replace("stop", "length");
      fail(client, "truncated");
      reply = OK.replace("答复", "x".repeat(4097));
      fail(client, "too_large");
      reply = "x".repeat(65537);
      fail(client, "too_large");
      gzip = true;
      fail(client, "too_large");
      gzip = false;

      status = 0;
      Thread stop = new Thread(() -> {
        try {
          if (waiting.await(4, TimeUnit.SECONDS)) client.cancel();
        } catch (InterruptedException e) {
          Thread.currentThread().interrupt();
        }
      });
      stop.start();
      fail(client, "cancelled");
      stop.join(5000);
      release.countDown();
      status = 200;
      reply = OK;
      client.cancel();
      eq("答复", client.chat("s", "u"));
    } finally {
      release.countDown();
      server.stop(0);
    }
  }

  private void timeout(VoiceModelStore store, boolean audio) throws Exception {
    CountDownLatch blocked = new CountDownLatch(1);
    VoiceModelClient client = new VoiceModelClient(store, builder().dns(host -> {
      try { blocked.await(12, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
      throw new UnknownHostException();
    }));
    if (audio) {
      eq("", client.save(true, "https://opencode.ai/zen/go/v1", "m", FIRST, false));
      eq("", client.dictation(true));
    } else {
      eq("", client.save(true, BASE, "m", "", true));
    }
    long start = System.nanoTime();
    try {
      if (audio) {
        try { client.transcribe(new byte[6400]); throw new AssertionError("late dictation accepted"); }
        catch (VoiceModelClient.Failure expected) { eq("timeout", expected.code); }
      } else fail(client, "timeout");
      long ms = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
      eq(true, audio ? ms >= 4000 && ms < 6500 : ms >= 6000 && ms < 10000);
      System.out.println((audio ? "Audio" : "Text") + " blocked DNS deadline: " + ms + " ms");
    } finally {
      blocked.countDown();
    }
  }

  public static void main(String[] args) throws Exception {
    urls();
    File dir = Files.createTempDirectory("voice-model-test-").toFile();
    SecretKey key = KeyGenerator.getInstance("AES").generateKey();
    VoiceModelStore store = new VoiceModelStore(dir, create -> key);
    VoiceModelClientTest test = new VoiceModelClientTest();
    try {
      test.config(dir, store);
      test.transport(store);
      test.timeout(store, false);
      test.timeout(store, true);
      System.out.println("VoiceModelClientTest passed");
    } finally {
      test.dispatcher.executorService().shutdownNow();
      Files.deleteIfExists(new File(dir, "voice-model.bin").toPath());
      Files.deleteIfExists(dir.toPath());
    }
  }
}
