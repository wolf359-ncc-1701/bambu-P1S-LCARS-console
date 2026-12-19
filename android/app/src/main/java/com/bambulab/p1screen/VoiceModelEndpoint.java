package com.bambulab.p1screen;

import java.net.URI;
import java.net.URISyntaxException;

import okhttp3.HttpUrl;

/** Validate the literal input before OkHttp can normalize host or path ambiguities. */
final class VoiceModelEndpoint {
  final String baseUrl;
  final HttpUrl target;

  private VoiceModelEndpoint(String baseUrl, HttpUrl target) {
    this.baseUrl = baseUrl;
    this.target = target;
  }

  static VoiceModelEndpoint parse(String value) throws VoiceModelClient.Failure {
    VoiceModelClient.Failure invalid = new VoiceModelClient.Failure("invalid_url");
    if (value == null || value.length() > 2048) throw invalid;
    try {
      URI uri = new URI(value);
      String authority = uri.getRawAuthority();
      String host = uri.getHost();
      String path = uri.getRawPath();
      if (host == null || authority == null || authority.contains("@") || authority.contains("%")
          || authority.endsWith(":") || uri.getRawQuery() != null || uri.getRawFragment() != null
          || path == null || !path.matches("[a-zA-Z0-9._~+/-]*") || path.contains("//")) throw invalid;
      for (String segment : path.split("/")) {
        if (segment.equals(".") || segment.equals("..")) throw invalid;
      }
      HttpUrl url = HttpUrl.parse(value);
      if (url == null) throw invalid;
      if (!url.isHttps() && !localLiteral(host, url.host())) throw invalid;
      if (path.endsWith("/")) path = path.substring(0, path.length() - 1);
      String base = url.newBuilder().encodedPath(path.isEmpty() ? "/" : path).build().toString();
      if (path.isEmpty()) path = "/v1";
      if (!path.endsWith("/chat/completions")) path += "/chat/completions";
      return new VoiceModelEndpoint(base, url.newBuilder().encodedPath(path).build());
    } catch (URISyntaxException | IllegalArgumentException e) {
      throw invalid;
    }
  }

  private static boolean localLiteral(String raw, String canonical) {
    if (canonical.contains(":")) {
      // OkHttp has already parsed and compressed the IPv6 literal. No zones or mapped IPv4.
      return canonical.equals("::1") || canonical.matches("f[cd][0-9a-f]{2}:.*");
    }
    if (!raw.equals(canonical)) return false;
    String[] parts = raw.split("\\.", -1);
    if (parts.length != 4) return false;
    for (String part : parts) {
      if (!part.matches("0|[1-9][0-9]{0,2}") || Integer.parseInt(part) > 255) return false;
    }
    int a = Integer.parseInt(parts[0]), b = Integer.parseInt(parts[1]);
    return a == 127 || a == 10 || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168);
  }
}
