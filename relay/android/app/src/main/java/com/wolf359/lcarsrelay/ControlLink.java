package com.wolf359.lcarsrelay;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import okhttp3.WebSocket;
import okio.ByteString;

/** One link per publisher connection. Only opaque challenge and sealed bytes cross the relay. */
final class ControlLink {
  static final String CAPABILITY = "X-LCARS-Control";
  static final String CANCEL = "cancel-v1";
  private static final int PORT = 8891;
  private static final int LIMIT = 4;
  private static final int HEADER = 17;
  private static final int REQUEST_MAX = 8192;
  private static final int RESPONSE_MAX = 2 * 1024 * 1024;
  private static final int REQUEST_WAIT_MS = 3000; // G7's challenge read timeout

  private static final class Transaction {
    final Socket local = new Socket();
    final CompletableFuture<byte[]> request = new CompletableFuture<>();
    ScheduledFuture<?> timeout;
    boolean challenged;
  }

  private final ThreadPoolExecutor workers = new ThreadPoolExecutor(LIMIT, LIMIT, 0, TimeUnit.SECONDS,
      new ArrayBlockingQueue<>(LIMIT));
  private final ScheduledThreadPoolExecutor watchdog = new ScheduledThreadPoolExecutor(1);
  private final Map<ByteString, Transaction> transactions = new HashMap<>();
  private boolean closed;
  private boolean cancellation;

  ControlLink() {
    watchdog.setRemoveOnCancelPolicy(true);
  }

  synchronized void negotiate(String accepted) {
    cancellation = CANCEL.equals(accepted);
  }

  synchronized boolean handle(WebSocket socket, ByteString message) {
    if (closed || message.size() < HEADER) return false;
    byte code = message.getByte(0);
    ByteString id = message.substring(1, HEADER);
    Transaction current = transactions.get(id);
    if (code == 1) {
      if (message.size() != HEADER || current != null) return false;
      if (transactions.size() >= LIMIT || workers.getQueue().remainingCapacity() == 0) {
        abort(socket, id);
        return false;
      }
      Transaction transaction = new Transaction();
      transactions.put(id, transaction);
      // Bound the whole exchange, including stalled writes and trickle reads.
      transaction.timeout = watchdog.schedule(() -> finish(socket, id, transaction, null), 15, TimeUnit.SECONDS);
      workers.execute(() -> exchange(socket, id, transaction));
      return true;
    }
    if (current == null) return false;
    if (code == 3 && cancellation && message.size() == HEADER) {
      release(id, current);
      return true;
    }
    if (code != 2 || message.size() < HEADER + 28 || message.size() > HEADER + REQUEST_MAX ||
        !current.challenged || current.request.isDone()) return false;
    return current.request.complete(message.substring(HEADER).toByteArray());
  }

  private static ByteString frame(int code, ByteString id, byte[] payload) {
    byte[] bytes = new byte[HEADER + payload.length];
    bytes[0] = (byte) code;
    System.arraycopy(id.toByteArray(), 0, bytes, 1, HEADER - 1);
    System.arraycopy(payload, 0, bytes, HEADER, payload.length);
    return ByteString.of(bytes);
  }

  private void exchange(WebSocket socket, ByteString id, Transaction tx) {
    ByteString reply = null;
    try {
      Socket local = tx.local;
      local.connect(new InetSocketAddress("127.0.0.1", PORT), 2500);
      local.setSoTimeout(3000);
      local.setTcpNoDelay(true);
      DataInputStream input = new DataInputStream(local.getInputStream());
      byte[] challenge = new byte[16];
      input.readFully(challenge);
      synchronized (this) {
        if (transactions.get(id) != tx || !send(socket, frame(1, id, challenge))) return;
        tx.challenged = true;
      }
      byte[] sealed = tx.request.get(REQUEST_WAIT_MS, TimeUnit.MILLISECONDS);
      DataOutputStream output = new DataOutputStream(local.getOutputStream());
      output.writeInt(sealed.length);
      output.write(sealed);
      output.flush();
      local.setSoTimeout(12000);
      int length = input.readInt();
      if (length < 28 || length > RESPONSE_MAX) throw new IOException();
      byte[] response = new byte[length];
      input.readFully(response);
      reply = frame(2, id, response);
    } catch (Exception ignored) {
      // A local EOF, timeout or cancellation must never tear down the camera WebSocket.
    } finally {
      finish(socket, id, tx, reply);
    }
  }

  private static boolean send(WebSocket socket, ByteString bytes) {
    // Leave space for an in-flight JPEG below OkHttp's outgoing queue limit.
    return socket.queueSize() <= 8 * 1024 * 1024 && socket.send(bytes);
  }

  private void abort(WebSocket socket, ByteString id) {
    if (cancellation) send(socket, frame(3, id, new byte[0]));
  }

  private synchronized void finish(WebSocket socket, ByteString id, Transaction tx, ByteString reply) {
    if (transactions.get(id) != tx) return;
    release(id, tx);
    if (reply == null || !send(socket, reply)) abort(socket, id);
  }

  private void release(ByteString id, Transaction tx) {
    transactions.remove(id);
    tx.timeout.cancel(false);
    tx.request.cancel(false);
    try { tx.local.close(); } catch (IOException ignored) {}
  }

  synchronized void close() {
    closed = true;
    for (ByteString id : transactions.keySet().toArray(new ByteString[0])) release(id, transactions.get(id));
    workers.shutdownNow();
    watchdog.shutdownNow();
  }
}
