package com.wolf359.lcarsrelay;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import okhttp3.WebSocket;
import okio.ByteString;

/** Forward one authenticated chamber transaction per request id. The relay never sees
 * plaintext: it only carries the challenge and the AES-GCM frame to 127.0.0.1:8891. */
final class ControlLink {
  private static final int PORT = 8891;
  private static final int ID_SIZE = 16;
  private static final int REQUEST_MAX = 8192;
  private static final int RESPONSE_MAX = 2 * 1024 * 1024;

  private static final class Transaction {
    final Socket socket = new Socket();
    final CompletableFuture<byte[]> request = new CompletableFuture<>();
    final CompletableFuture<Void> ready = new CompletableFuture<>();
    boolean used;
  }

  private final ExecutorService workers = Executors.newFixedThreadPool(4);
  private final ConcurrentHashMap<ByteString, Transaction> transactions = new ConcurrentHashMap<>();
  private volatile boolean closed;

  boolean handle(WebSocket socket, ByteString message) {
    if (closed || message.size() < 1 + ID_SIZE) return false;
    byte code = message.getByte(0);
    ByteString id = message.substring(1, 1 + ID_SIZE);
    if (code == 1) {
      if (message.size() != 1 + ID_SIZE || transactions.containsKey(id)) return false;
      Transaction transaction = new Transaction();
      transactions.put(id, transaction);
      workers.execute(() -> begin(socket, id, transaction));
      return true;
    }
    if (code != 2 || message.size() < 1 + ID_SIZE + 28 || message.size() > 1 + ID_SIZE + REQUEST_MAX) return false;
    Transaction transaction = transactions.get(id);
    if (transaction == null || transaction.used || !transaction.request.complete(message.substring(1 + ID_SIZE).toByteArray())) return false;
    transaction.used = true;
    workers.execute(() -> {
      try {
        transaction.ready.get(4, TimeUnit.SECONDS);
        finish(socket, id, transaction, transaction.request.get(4, TimeUnit.SECONDS));
      } catch (Exception error) {
        close(id, transaction);
        socket.close(1011, "chamber timeout");
      }
    });
    return true;
  }

  private void begin(WebSocket socket, ByteString id, Transaction transaction) {
    try {
      transaction.socket.connect(new InetSocketAddress("127.0.0.1", PORT), 2500);
      transaction.socket.setSoTimeout(9000);
      transaction.socket.setTcpNoDelay(true);
      byte[] question = new byte[16];
      new DataInputStream(transaction.socket.getInputStream()).readFully(question);
      byte[] reply = new byte[1 + ID_SIZE + question.length];
      reply[0] = 1;
      System.arraycopy(id.toByteArray(), 0, reply, 1, ID_SIZE);
      System.arraycopy(question, 0, reply, 1 + ID_SIZE, question.length);
      if (!socket.send(ByteString.of(reply))) throw new IOException();
      transaction.ready.complete(null);
    } catch (Exception error) {
      transaction.ready.completeExceptionally(error);
      close(id, transaction);
      socket.close(1011, "chamber unavailable");
    }
  }

  private void finish(WebSocket socket, ByteString id, Transaction transaction, byte[] sealed) {
    try {
      DataOutputStream output = new DataOutputStream(transaction.socket.getOutputStream());
      output.writeInt(sealed.length);
      output.write(sealed);
      output.flush();
      DataInputStream input = new DataInputStream(transaction.socket.getInputStream());
      int length = input.readInt();
      if (length < 28 || length > RESPONSE_MAX) throw new IOException();
      byte[] response = new byte[length];
      input.readFully(response);
      byte[] reply = new byte[1 + ID_SIZE + response.length];
      reply[0] = 2;
      System.arraycopy(id.toByteArray(), 0, reply, 1, ID_SIZE);
      System.arraycopy(response, 0, reply, 1 + ID_SIZE, response.length);
      if (!socket.send(ByteString.of(reply))) throw new IOException();
    } catch (Exception error) {
      socket.close(1011, "chamber failed");
    } finally {
      close(id, transaction);
    }
  }

  private void close(ByteString id, Transaction transaction) {
    transactions.remove(id, transaction);
    try { transaction.socket.close(); } catch (IOException ignored) {}
  }

  void close() {
    closed = true;
    workers.shutdownNow();
    for (Transaction transaction : transactions.values()) {
      try { transaction.socket.close(); } catch (IOException ignored) {}
    }
    transactions.clear();
  }
}
