package com.wolf359.lcarsrelay;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Arrays;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import okhttp3.Request;
import okhttp3.WebSocket;
import okio.ByteString;

/** JVM-only fixture. Bind the fixed loopback address before allowing any connection. */
public final class ControlLinkTest {
  private static final class FakeWebSocket implements WebSocket {
    final LinkedBlockingQueue<ByteString> sent = new LinkedBlockingQueue<>();
    volatile boolean disconnected;
    volatile long queued;
    public Request request() { return null; }
    public long queueSize() { return queued; }
    public boolean send(String text) { throw new AssertionError("unexpected text"); }
    public boolean send(ByteString bytes) { return sent.add(bytes); }
    public boolean close(int code, String reason) { disconnected = true; return true; }
    public void cancel() { disconnected = true; }

    void expect(ByteString message) throws Exception {
      check(message.equals(sent.poll(5, TimeUnit.SECONDS)), "missing or misrouted relay message");
      check(!disconnected, "publisher closed");
    }

    void quiet() throws Exception {
      check(sent.poll(100, TimeUnit.MILLISECONDS) == null, "unexpected relay message");
      check(!disconnected, "publisher closed");
    }
  }

  private static void check(boolean condition, String why) {
    if (!condition) throw new AssertionError(why);
  }

  private static byte[] bytes(int size, int value) {
    byte[] data = new byte[size];
    Arrays.fill(data, (byte) value);
    return data;
  }

  private static ByteString frame(int code, int id, int size) {
    byte[] data = bytes(17 + size, id + code);
    data[0] = (byte) code;
    Arrays.fill(data, 1, 17, (byte) id);
    return ByteString.of(data);
  }

  private static Socket begin(ServerSocket server, ControlLink link, FakeWebSocket ws, int id) throws Exception {
    check(link.handle(ws, frame(1, id, 0)), "begin rejected");
    Socket peer = server.accept();
    peer.setSoTimeout(5000);
    return peer;
  }

  private static void challenge(Socket peer, FakeWebSocket ws, int id) throws Exception {
    peer.getOutputStream().write(bytes(16, id + 1));
    ws.expect(frame(1, id, 16));
  }

  private static void request(Socket peer, ControlLink link, FakeWebSocket ws, int id) throws Exception {
    check(link.handle(ws, frame(2, id, 80)), "request rejected");
    check(!link.handle(ws, frame(2, id, 80)), "duplicate accepted");
    DataInputStream input = new DataInputStream(peer.getInputStream());
    check(input.readInt() == 80, "request length");
    byte[] sealed = new byte[80];
    input.readFully(sealed);
    check(Arrays.equals(sealed, bytes(80, id + 2)), "request bytes");
  }

  private static void complete(Socket peer, ControlLink link, FakeWebSocket ws, int id) throws Exception {
    request(peer, link, ws, id);
    DataOutputStream output = new DataOutputStream(peer.getOutputStream());
    output.writeInt(128);
    output.write(bytes(128, id + 2));
    output.flush();
    ws.expect(frame(2, id, 128));
    check(peer.getInputStream().read() == -1, "completed socket leaked");
    check(!link.handle(ws, frame(2, id, 80)), "late request accepted");
  }

  private static void legacy(ServerSocket server) throws Exception {
    ControlLink link = new ControlLink();
    FakeWebSocket ws = new FakeWebSocket();
    link.negotiate(null);
    try (Socket a = begin(server, link, ws, 1); Socket b = begin(server, link, ws, 2)) {
      check(!link.handle(ws, frame(1, 1, 0)), "duplicate id accepted");
      check(!link.handle(ws, frame(2, 1, 80)), "premature request accepted");
      check(!link.handle(ws, frame(3, 2, 0)), "unnegotiated cancel accepted");
      challenge(a, ws, 1);
      challenge(b, ws, 2);
      check(!link.handle(ws, frame(2, 2, 27)), "short request accepted");
      check(!link.handle(ws, frame(2, 2, 8193)), "oversized request accepted");
      complete(b, link, ws, 2);
      check(a.getInputStream().read() == -1, "unanswered challenge leaked");
      check(!link.handle(ws, frame(2, 1, 80)), "expired request accepted");
      ws.quiet();
      try (Socket next = begin(server, link, ws, 3)) {
        challenge(next, ws, 3);
        complete(next, link, ws, 3);
      }
    } finally { link.close(); }
  }

  private static void isolation(ServerSocket server) throws Exception {
    ControlLink link = new ControlLink();
    FakeWebSocket ws = new FakeWebSocket();
    link.negotiate(ControlLink.CANCEL);
    try (Socket a = begin(server, link, ws, 4); Socket b = begin(server, link, ws, 5);
         Socket c = begin(server, link, ws, 6); Socket d = begin(server, link, ws, 7)) {
      check(!link.handle(ws, frame(1, 8, 0)), "fifth transaction accepted");
      ws.expect(frame(3, 8, 0));
      challenge(b, ws, 5);
      challenge(c, ws, 6);
      request(c, link, ws, 6);
      for (int id = 4; id <= 6; id++) {
        check(link.handle(ws, frame(3, id, 0)), "cancel rejected");
        check(!link.handle(ws, frame(3, id, 0)), "stale cancel accepted");
      }
      for (Socket peer : new Socket[]{a,b,c}) check(peer.getInputStream().read() == -1, "cancel leaked");
      challenge(d, ws, 7);
      complete(d, link, ws, 7);
      try (Socket bad = begin(server, link, ws, 8)) {
        challenge(bad, ws, 8);
        request(bad, link, ws, 8);
        new DataOutputStream(bad.getOutputStream()).writeInt(2 * 1024 * 1024 + 1);
        ws.expect(frame(3, 8, 0));
        check(bad.getInputStream().read() == -1, "bad response leaked");
      }
      try (Socket eof = begin(server, link, ws, 9)) {
        eof.shutdownOutput();
        ws.expect(frame(3, 9, 0));
      }
      try (Socket slow = begin(server, link, ws, 10)) {
        ws.queued = 14 * 1024 * 1024;
        slow.getOutputStream().write(bytes(16, 1));
        check(slow.getInputStream().read() == -1, "backpressure leaked");
        ws.quiet();
        ws.queued = 0;
      }
      try (Socket stalled = begin(server, link, ws, 14)) {
        challenge(stalled, ws, 14);
        request(stalled, link, ws, 14);
        // With no Worker cancellation, even a truncated response must eventually release its slot.
        new DataOutputStream(stalled.getOutputStream()).writeInt(64);
        stalled.setSoTimeout(18000);
        check(stalled.getInputStream().read() == -1, "reply timeout leaked");
        ws.expect(frame(3, 14, 0));
      }
      try (Socket next = begin(server, link, ws, 11)) {
        challenge(next, ws, 11);
        complete(next, link, ws, 11);
      }
    } finally { link.close(); }
  }

  private static void reconnect(ServerSocket server) throws Exception {
    FakeWebSocket old = new FakeWebSocket(), fresh = new FakeWebSocket();
    ControlLink link = new ControlLink(), replacement = new ControlLink();
    link.negotiate(ControlLink.CANCEL);
    try (Socket a = begin(server, link, old, 12); Socket b = begin(server, link, old, 13)) {
      challenge(a, old, 12);
      challenge(b, old, 13);
      request(b, link, old, 13);
      link.close();
      check(a.getInputStream().read() == -1 && b.getInputStream().read() == -1, "lost session leaked");
      check(!link.handle(old, frame(1, 12, 0)), "closed link reopened");
      try (Socket next = begin(server, replacement, fresh, 12)) {
        challenge(next, fresh, 12);
        complete(next, replacement, fresh, 12);
      }
      old.quiet();
    } finally { link.close(); replacement.close(); }
  }

  public static void main(String[] args) throws Exception {
    try (ServerSocket listener = new ServerSocket(8891, 4, java.net.InetAddress.getByName("127.0.0.1"))) {
      listener.setSoTimeout(3000);
      legacy(listener);
      isolation(listener);
      reconnect(listener);
    }
    System.out.println("PASS chamber framing, limits, cancellation, timeout, failure isolation and reconnect");
  }
}
