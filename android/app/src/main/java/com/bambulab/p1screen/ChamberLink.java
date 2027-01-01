package com.bambulab.p1screen;

import android.content.Context;
import android.os.SystemClock;
import android.util.AtomicFile;
import android.util.Base64;

import org.json.JSONObject;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/** Minimal peer of the iOS chamber client. No HTTP, general proxy, printer credentials,
 * arbitrary MQTT or WebView APIs. Disabled until a private key has been provisioned. */
final class ChamberLink {
  interface Console {
    String receive(String input, long expires, byte[] generation) throws Exception;
  }

  private final AtomicFile file;
  private final File sharing;
  private final File companion;
  private final Console console;
  private final ChamberLogStore logs;
  private final Semaphore slots = new Semaphore(4);
  private final Semaphore history = new Semaphore(1);
  private final ScheduledThreadPoolExecutor watchdog = new ScheduledThreadPoolExecutor(1);
  private volatile ServerSocket listener;
  private volatile byte[] key;
  private volatile byte[] invitation;
  private volatile long until;
  private volatile boolean closed;

  ChamberLink(Context context, ChamberLogStore logs, Console console) {
    this.logs = logs;
    this.console = console;
    this.companion = new File(context.getNoBackupFilesDir(), "lcars-team.sync");
    this.sharing = new File(context.getNoBackupFilesDir(), "lcars-g7.sync");
    this.file = new AtomicFile(new File(context.getNoBackupFilesDir(), "lcars-g7.key"));
    watchdog.setRemoveOnCancelPolicy(true);
    try {
      byte[] saved = Base64.decode(file.readFully(), Base64.NO_WRAP);
      if (saved.length == ChamberWire.KEY_SIZE) {
        key = saved;
        new Thread(() -> {
          try { listen(); } catch (IOException ignored) {}
        }, "g7-listen").start();
      }
    } catch (Exception ignored) { /* No key on first install. Heating never depends on LAN. */ }
  }

  private static String base64(byte[] value) {
    return Base64.encodeToString(value, Base64.NO_WRAP);
  }

  static String address() {
    try {
      for (NetworkInterface net : Collections.list(NetworkInterface.getNetworkInterfaces())) {
        if (!net.isUp() || !net.getName().startsWith("wlan")) continue;
        for (InetAddress ip : Collections.list(net.getInetAddresses())) {
          if (ChamberWire.privateIPv4(ip)) return ip.getHostAddress();
        }
      }
    } catch (Exception ignored) {}
    return "";
  }

  private static boolean localPeer(Socket socket) {
    InetAddress from = socket.getInetAddress();
    InetAddress to = socket.getLocalAddress();
    // The local ADB forward can exercise the same authenticated path for diagnostics.
    if (from.isLoopbackAddress() && to.isLoopbackAddress()) return true;
    return ChamberWire.privateIPv4(from) && ChamberWire.privateIPv4(to)
        && to.getHostAddress().equals(address());
  }

  boolean current(byte[] generation) {
    return !closed && generation != null && key == generation;
  }

  synchronized boolean enabled() {
    return key != null && listener != null && !listener.isClosed();
  }

  synchronized JSONObject invite(boolean rotate) throws Exception {
    String ip = address();
    if (ip.isEmpty() || closed) throw new IOException();
    if (rotate || key == null) {
      byte[] next = ChamberWire.random(ChamberWire.KEY_SIZE);
      FileOutputStream out = file.startWrite();
      try {
        out.write(Base64.encode(next, Base64.NO_WRAP));
        file.finishWrite(out);
      } catch (IOException failure) {
        file.failWrite(out);
        throw failure;
      }
      key = next;
      revokeSharedAccess();
    }
    listen();
    byte[] code = ChamberWire.random(ChamberWire.KEY_SIZE);
    until = SystemClock.elapsedRealtime() + 90000;
    invitation = code;
    watchdog.schedule(() -> expire(code), 90, TimeUnit.SECONDS);
    // Only a short-lived, one-use invitation may reach the local QR renderer.
    return new JSONObject().put("type", "LCARS-G7/1").put("host", ip).put("pair", base64(code));
  }

  boolean inviting() {
    return invitation != null && SystemClock.elapsedRealtime() < until;
  }

  synchronized void expire(byte[] code) {
    if (code == null || code == invitation) invitation = null;
  }

  private synchronized String exchange(byte[] code, byte[] generation) throws Exception {
    if (code != invitation || code == null || until < SystemClock.elapsedRealtime() || !current(generation))
      throw new IOException();
    invitation = null;
    return new JSONObject().put("key", base64(generation)).toString();
  }

  synchronized void disable() {
    stop();
    file.delete();
    revokeSharedAccess();
  }

  synchronized void close() {
    closed = true;
    stop();
    watchdog.shutdownNow();
  }

  // Optional cloud-device access is explicitly provisioned on the host. It never
  // grants permission to issue keys or select another printer or thermostat.
  private void revokeSharedAccess() {
    // Even an undeletable old record is invalidated by the new generation.
    new AtomicFile(sharing).delete();
    new AtomicFile(companion).delete();
  }

  private JSONObject sharedAccess(byte[] generation) {
    if (!current(generation) || !sharing.isFile() || sharing.length() > 1024) return null;
    try {
      byte[] bytes = new AtomicFile(sharing).readFully();
      JSONObject config = new JSONObject(new String(bytes, StandardCharsets.UTF_8));
      if (!MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(generation),
          Base64.decode(config.getString("generation"), Base64.NO_WRAP)) ||
          !config.getString("serial").matches("[a-zA-Z0-9_-]{4,64}") ||
          !config.getString("mac").matches("([0-9A-F]{2}:){5}[0-9A-F]{2}")) return null;
      return config;
    } catch (Exception ignored) { return null; }
  }

  private void stop() {
    key = invitation = null;
    ServerSocket server = listener;
    listener = null;
    if (server != null) try { server.close(); } catch (IOException ignored) {}
  }

  private synchronized void listen() throws IOException {
    if (closed || key == null || enabled()) return;
    ServerSocket server = new ServerSocket();
    try {
      server.setReuseAddress(true);
      server.bind(new InetSocketAddress("0.0.0.0", ChamberWire.PORT), 5);
    } catch (IOException e) { server.close(); throw e; }
    listener = server;
    new Thread(() -> accept(server), "g7-chamber").start();
  }

  private void accept(ServerSocket server) {
    try {
      while (listener == server && !closed) {
        Socket socket = server.accept();
        if (!localPeer(socket) || !slots.tryAcquire()) {
          release(socket);
          continue;
        }
        new Thread(() -> {
          try { serve(socket); } catch (Exception ignored) {
            // Network and authentication failures never dump payloads or credentials to logcat.
          } finally {
            release(socket);
            slots.release();
          }
        }, "g7-peer").start();
      }
    } catch (IOException ignored) {
    } finally {
      try { server.close(); } catch (IOException ignored) {}
    }
  }

  private static void release(Socket socket) {
    try { socket.close(); } catch (IOException ignored) {}
  }

  // A separate, G7-only link key, provisioned outside both APKs. The public
  // relay, LAN pairing keys and the team APK cannot open this privileged lane.
  private byte[] localKey(byte[] generation) throws Exception {
    if (!companion.isFile() || companion.length() > 512) return null;
    JSONObject cfg = new JSONObject(new String(new AtomicFile(companion).readFully(), StandardCharsets.UTF_8));
    if (!MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(generation),
        Base64.decode(cfg.getString("generation"), Base64.NO_WRAP))) return null;
    byte[] value = Base64.decode(cfg.getString("key"), Base64.NO_WRAP);
    return value.length == ChamberWire.KEY_SIZE ? value : null;
  }

  private String queryTeam(JSONObject request, long expires, byte[] generation) throws Exception {
    String result = console.receive(request.toString(), expires, generation);
    if (result == null || result.isEmpty()) return null;
    String ticket = new JSONObject(result).optString("pending");
    if (ticket.isEmpty()) return result;
    if (!ticket.matches("[0-9a-f]{32}")) return null;
    // Await exactly this receipt. Never repeat a command on timeout.
    String poll = new JSONObject().put("op", "team").put("binding", request.getJSONObject("binding"))
        .put("call", "result").put("ticket", ticket).toString();
    while (current(generation) && SystemClock.elapsedRealtime() < expires - 100) {
      Thread.sleep(85);
      result = console.receive(poll, expires, generation);
      if (result == null || result.isEmpty()) return null;
      if (!new JSONObject(result).has("pending")) return result;
    }
    return new JSONObject().put("ok", false).put("error", "unconfirmed").toString();
  }

  private void serve(Socket socket) throws Exception {
    byte[] generation = key;
    if (!current(generation)) return;
    socket.setTcpNoDelay(true);
    socket.setSoTimeout(3000);
    java.util.concurrent.Future<?> timeout = watchdog.schedule(() -> release(socket), 15, TimeUnit.SECONDS);
    try {
      DataOutputStream out = new DataOutputStream(socket.getOutputStream());
      byte[] question = ChamberWire.random(ChamberWire.QUESTION_SIZE);
      long expires = SystemClock.elapsedRealtime() + 3200;
      out.write(question);
      out.flush();
      byte[] sealed = ChamberWire.read(new DataInputStream(socket.getInputStream()), ChamberWire.REQUEST_MAX);
      byte[] secret = generation;
      byte[] plain = null;
      boolean team = false;
      JSONObject scope = null;
      try { plain = ChamberWire.open(secret, question, sealed, null); }
      catch (GeneralSecurityException e) {
        scope = sharedAccess(generation);
        if (scope != null) {
          secret = Base64.decode(scope.getString("key"), Base64.NO_WRAP);
          try { plain = ChamberWire.open(secret, question, sealed, null); }
          catch (GeneralSecurityException ignored) {
            if (socket.getInetAddress().isLoopbackAddress() && socket.getLocalAddress().isLoopbackAddress()) {
              byte[] local = localKey(generation);
              if (local != null) {
                try {
                  plain = ChamberWire.open(local, question, sealed, null);
                  secret = local;
                  team = true;
                } catch (GeneralSecurityException badKey) { /* Try a pending invitation below. */ }
              }
            }
            if (!team) scope = null;
          }
        }
        if (plain == null) {
          secret = invitation;
          if (secret == null || SystemClock.elapsedRealtime() > until) return;
          plain = ChamberWire.open(secret, question, sealed, null);
        }
      }
      JSONObject request = new JSONObject(new String(plain, StandardCharsets.UTF_8));
      if (!current(generation) || SystemClock.elapsedRealtime() > expires) return;
      String op = request.getString("op");
      if (team != "team".equals(op)) return;
      String result;
      request.remove("binding");
      if (scope != null) {
        JSONObject binding = new JSONObject().put("serial", scope.getString("serial")).put("mac", scope.getString("mac"));
        request.put("binding", binding);
        if ("files".equals(op) || "history".equals(op)) {
          String check = new JSONObject().put("op", "scope").put("binding", binding).toString();
          if (!"ok".equals(console.receive(check, expires, generation))) return;
        }
      }
      if (team) {
        if (scope == null || !MessageDigest.isEqual(secret, localKey(generation))) return;
        result = queryTeam(request, expires, generation);
      } else if (secret != generation && scope == null) {
        if (!"pair".equals(op)) return;
        result = exchange(secret, generation);
      } else if ("state".equals(op) || "control".equals(op) || "progress".equals(op)) {
        result = console.receive(request.toString(), expires, generation);
        if ("state".equals(op) && request.optBoolean("probe") && result != null && !result.isEmpty()) {
          result = new JSONObject(result).put("address", address()).toString();
        }
      } else if ("files".equals(op)) {
        result = logs.listFilesJson();
      } else if ("history".equals(op) && history.tryAcquire()) {
        try {
          String date = request.has("date") ? request.getString("date") : null;
          if (date != null && !ChamberLogStore.DATE_RE.matcher(date).matches()) return;
          Long from = request.has("from") ? request.getLong("from") : null;
          Long to = request.has("to") ? request.getLong("to") : null;
          result = logs.queryJson(date, from, to, request.optInt("max", 480));
        } finally { history.release(); }
      } else return;
      if (!current(generation) || result == null || result.isEmpty()) return;
      byte[] reply = ChamberWire.seal(secret, question, result.getBytes(StandardCharsets.UTF_8), sealed);
      ChamberWire.send(out, reply);
    } finally { timeout.cancel(false); }
  }
}
