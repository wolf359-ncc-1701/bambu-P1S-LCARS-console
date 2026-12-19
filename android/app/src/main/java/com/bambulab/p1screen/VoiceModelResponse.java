package com.bambulab.p1screen;

import android.util.JsonReader;
import android.util.JsonToken;

import java.io.EOFException;
import java.io.IOException;
import java.io.StringReader;
import java.net.ProtocolException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

import okhttp3.ResponseBody;
import okio.BufferedSource;

import static com.bambulab.p1screen.VoiceModelClient.Failure;

/** Read only a bounded, complete, non-streamed assistant turn. */
final class VoiceModelResponse {
  private static final int MAX_BYTES = 65536;
  private static final int MAX_CONTENT = 4096;

  static String read(ResponseBody body) throws IOException, Failure {
    if (body == null) throw new Failure("invalid_response");
    BufferedSource source = body.source();
    byte[] bytes;
    try {
      // Includes chunked bodies and OkHttp's transparently decompressed gzip responses.
      if (body.contentLength() > MAX_BYTES || source.request(MAX_BYTES + 1L)) {
        throw new Failure("too_large");
      }
      bytes = source.readByteArray();
    } catch (EOFException | ProtocolException e) {
      throw new Failure("truncated");
    }
    try {
      String text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
      try (JsonReader in = new JsonReader(new StringReader(text))) {
        String result = null;
        in.beginObject();
        while (in.hasNext()) {
          String name = in.nextName();
          if ("choices".equals(name)) {
            if (result != null) throw new Failure("invalid_response");
            in.beginArray();
            if (!in.hasNext()) throw new Failure("invalid_response");
            result = choice(in);
            while (in.hasNext()) in.skipValue();
            in.endArray();
          } else {
            in.skipValue();
          }
        }
        in.endObject();
        if (result == null || in.peek() != JsonToken.END_DOCUMENT) throw new Failure("invalid_response");
        return result;
      }
    } catch (IOException | RuntimeException e) {
      throw new Failure("invalid_response");
    }
  }

  private static String choice(JsonReader in) throws IOException, Failure {
    String content = null, finish = null;
    in.beginObject();
    while (in.hasNext()) {
      switch (in.nextName()) {
        case "finish_reason":
          finish = string(in, finish);
          break;
        case "message":
          if (content != null) throw new Failure("invalid_response");
          content = message(in);
          break;
        default:
          in.skipValue();
      }
    }
    in.endObject();
    if ("length".equals(finish)) throw new Failure("truncated");
    if (!"stop".equals(finish) || content == null) throw new Failure("invalid_response");
    return content;
  }

  private static String message(JsonReader in) throws IOException, Failure {
    String content = null, role = null;
    in.beginObject();
    while (in.hasNext()) {
      switch (in.nextName()) {
        case "role":
          role = string(in, role);
          break;
        case "content":
          content = string(in, content);
          break;
        default:
          in.skipValue();
      }
    }
    in.endObject();
    if (!"assistant".equals(role) || content == null || VoiceModelClient.blank(content)) {
      throw new Failure("invalid_response");
    }
    if (content.length() > MAX_CONTENT) throw new Failure("too_large");
    return content;
  }

  private static String string(JsonReader in, String previous) throws IOException, Failure {
    if (previous != null || in.peek() != JsonToken.STRING) throw new Failure("invalid_response");
    return in.nextString();
  }
}
