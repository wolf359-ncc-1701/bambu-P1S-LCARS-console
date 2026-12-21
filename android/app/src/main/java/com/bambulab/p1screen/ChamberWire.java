package com.bambulab.p1screen;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** One request per socket. Only authenticated plaintext is passed to the console.
 * A new server challenge binds the request to this connection. Each response is
 * additionally bound to the request nonce. No phone clock or stored counter. */
final class ChamberWire {
  static final int PORT = 8891;
  static final int KEY_SIZE = 32;
  static final int QUESTION_SIZE = 16;
  static final int NONCE_SIZE = 12;
  static final int REQUEST_MAX = 8192;
  static final int RESPONSE_MAX = 2 * 1024 * 1024;
  private static final SecureRandom RANDOM = new SecureRandom();

  static byte[] random(int count) {
    byte[] value = new byte[count];
    RANDOM.nextBytes(value);
    return value;
  }

  static boolean privateIPv4(InetAddress ip) {
    return ip instanceof Inet4Address && ip.isSiteLocalAddress();
  }

  static byte[] read(DataInputStream input, int max) throws IOException {
    int size = input.readInt();
    if (size < NONCE_SIZE + 16 || size > max) throw new IOException("frame");
    byte[] data = new byte[size];
    input.readFully(data);
    return data;
  }

  static void send(DataOutputStream output, byte[] data) throws IOException {
    if (data.length > RESPONSE_MAX) throw new IOException("frame");
    output.writeInt(data.length);
    output.write(data);
    output.flush();
  }

  private static Cipher cipher(int mode, byte[] key, byte[] nonce, byte[] question,
                               byte[] request) throws GeneralSecurityException {
    if (key.length != KEY_SIZE || question.length != QUESTION_SIZE) throw new GeneralSecurityException();
    Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
    c.init(mode, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce, 0, NONCE_SIZE));
    c.updateAAD((request == null ? "LCARS-G7/1/request" : "LCARS-G7/1/reply").getBytes(StandardCharsets.UTF_8));
    c.updateAAD(question);
    if (request != null) c.updateAAD(request, 0, NONCE_SIZE);
    return c;
  }

  static byte[] open(byte[] key, byte[] question, byte[] sealed, byte[] request)
      throws GeneralSecurityException {
    if (sealed.length < NONCE_SIZE + 16) throw new GeneralSecurityException();
    Cipher c = cipher(Cipher.DECRYPT_MODE, key, sealed, question, request);
    return c.doFinal(sealed, NONCE_SIZE, sealed.length - NONCE_SIZE);
  }

  static byte[] seal(byte[] key, byte[] question, byte[] data, byte[] request)
      throws GeneralSecurityException {
    byte[] nonce = random(NONCE_SIZE);
    Cipher c = cipher(Cipher.ENCRYPT_MODE, key, nonce, question, request);
    byte[] sealed = new byte[NONCE_SIZE + c.getOutputSize(data.length)];
    System.arraycopy(nonce, 0, sealed, 0, NONCE_SIZE);
    c.doFinal(data, 0, data.length, sealed, NONCE_SIZE);
    return sealed;
  }

  private ChamberWire() {}
}
