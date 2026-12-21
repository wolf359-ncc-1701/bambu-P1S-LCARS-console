package com.wolf359.lcarsrelay;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Arrays;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.TimeUnit;
import okhttp3.Request;
import okhttp3.WebSocket;
import okio.ByteString;

/** JVM-only fixture for the fixed loopback target and framed chamber bytes. */
public final class ControlLinkTest {
  private static final class FakeWebSocket implements WebSocket {
    final ConcurrentLinkedQueue<ByteString> sent = new ConcurrentLinkedQueue<>();
    public Request request() { return null; }
    public long queueSize() { return 0; }
    public boolean send(String text) { return false; }
    public boolean send(ByteString bytes) { return sent.add(bytes); }
    public boolean close(int code, String reason) { return true; }
    public void cancel() {}
  }

  private static void check(boolean condition, String why) {
    if (!condition) throw new AssertionError(why);
  }

  private static ByteString await(FakeWebSocket socket, int count) throws Exception {
    for (int i = 0; i < 100 && socket.sent.size() < count; i++) TimeUnit.MILLISECONDS.sleep(20);
    check(socket.sent.size() >= count, "missing relay message");
    return Arrays.asList(socket.sent.toArray(new ByteString[0])).get(count - 1);
  }

  private static ByteString join(ByteString... parts) {
    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
    for (ByteString part : parts) out.write(part.toByteArray(), 0, part.size());
    return ByteString.of(out.toByteArray());
  }

  public static void main(String[] args) throws Exception {
    byte[] id = new byte[16], challenge = new byte[16], request = new byte[80], response = new byte[128];
    Arrays.fill(id, (byte) 1);
    Arrays.fill(challenge, (byte) 2);
    Arrays.fill(request, (byte) 3);
    Arrays.fill(response, (byte) 4);
    try (ServerSocket listener = new ServerSocket(8891, 4, java.net.InetAddress.getByName("127.0.0.1"))) {
      Thread peer = new Thread(() -> {
        try (Socket socket = listener.accept()) {
          socket.setSoTimeout(5000);
          DataOutputStream output = new DataOutputStream(socket.getOutputStream());
          output.write(challenge);
          output.flush();
          DataInputStream input = new DataInputStream(socket.getInputStream());
          int length = input.readInt();
          check(length == request.length, "request length");
          byte[] sealed = new byte[length];
          input.readFully(sealed);
          check(Arrays.equals(sealed, request), "request bytes");
          output.writeInt(response.length);
          output.write(response);
          output.flush();
        } catch (Exception error) {
          throw new RuntimeException(error);
        }
      }, "control-peer");
      peer.start();
      ControlLink link = new ControlLink();
      FakeWebSocket socket = new FakeWebSocket();
      ByteString begin = join(ByteString.of(new byte[]{1}), ByteString.of(id));
      ByteString sealed = join(ByteString.of(new byte[]{2}), ByteString.of(id), ByteString.of(request));
      check(link.handle(socket, begin), "begin rejected");
      ByteString question = await(socket, 1);
      check(question.size() == 33 && question.getByte(0) == 1 &&
            question.substring(1, 17).equals(ByteString.of(id)) &&
            question.substring(17).equals(ByteString.of(challenge)), "challenge forwarded");
      check(link.handle(socket, sealed), "request rejected");
      ByteString reply = await(socket, 2);
      check(reply.size() == 145 && reply.getByte(0) == 2 &&
            reply.substring(1, 17).equals(ByteString.of(id)) &&
            reply.substring(17).equals(ByteString.of(response)), "response forwarded");
      check(!link.handle(socket, join(ByteString.of(new byte[]{3}), ByteString.of(id))), "unknown code accepted");
      check(!link.handle(socket, sealed), "duplicate request accepted");
      link.close();
      peer.join(5000);
    }
    System.out.println("PASS fixed loopback chamber challenge, sealed request and response forwarding");
  }
}
