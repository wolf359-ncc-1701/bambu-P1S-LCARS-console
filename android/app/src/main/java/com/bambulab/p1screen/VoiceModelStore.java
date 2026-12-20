package com.bambulab.p1screen;

import android.annotation.TargetApi;
import android.content.Context;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.system.ErrnoException;
import android.system.Os;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

import okhttp3.Request;

/** One private, non-backed-up record. A failed save must not mix endpoints and secrets. */
final class VoiceModelStore {
  private static final int VERSION = 1;
  private static final int IV_BYTES = 12;
  private static final int MAX_KEY = 4096;
  private final File file;
  private final Keys keys;

  interface Keys {
    SecretKey get(boolean create) throws GeneralSecurityException, IOException;
  }

  @TargetApi(23)
  private static final class AndroidKeys implements Keys {
    private static final String ALIAS = "p1screen.voice.model.v1";

    @Override public SecretKey get(boolean create) throws GeneralSecurityException, IOException {
      KeyStore store = KeyStore.getInstance("AndroidKeyStore");
      store.load(null);
      SecretKey key = (SecretKey) store.getKey(ALIAS, null);
      if (key != null) return key;
      if (!create) throw new GeneralSecurityException();
      KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
      generator.init(new KeyGenParameterSpec.Builder(ALIAS,
          KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setKeySize(256).build());
      return generator.generateKey();
    }
  }

  static final class Config {
    final boolean enabled, dictation;
    final String baseUrl, model;
    private final byte[] sealed;

    private Config(boolean enabled, String baseUrl, String model, byte[] sealed) {
      this(enabled, baseUrl, model, sealed, false);
    }

    private Config(boolean enabled, String baseUrl, String model, byte[] sealed, boolean dictation) {
      this.enabled = enabled;
      this.dictation = dictation;
      this.baseUrl = baseUrl;
      this.model = model;
      this.sealed = sealed;
    }

    boolean hasKey() { return sealed.length != 0; }
  }

  VoiceModelStore(Context context) {
    this(context.getNoBackupFilesDir(), Build.VERSION.SDK_INT >= 23 ? new AndroidKeys() : null);
  }

  VoiceModelStore(File directory, Keys keys) {
    file = directory == null ? null : new File(directory, "voice-model.bin");
    this.keys = keys;
  }

  boolean available() { return file != null && keys != null; }

  Config read() throws VoiceModelClient.Failure {
    if (file == null) throw new VoiceModelClient.Failure("storage");
    try {
      if (!file.exists()) return new Config(false, "", "", new byte[0]);
      try (DataInputStream in = new DataInputStream(new FileInputStream(file))) {
        int version = in.readInt();
        if (version != VERSION && version != 2) throw new IOException();
        int flag = in.readUnsignedByte();
        if (flag > 1) throw new IOException();
        String base = in.readUTF(), model = in.readUTF();
        int size = in.readUnsignedShort();
        if (size > IV_BYTES + MAX_KEY + 16 || (size != 0 && size <= IV_BYTES + 16)) throw new IOException();
        byte[] sealed = new byte[size];
        in.readFully(sealed);
        boolean audio = version == 2 && in.readUnsignedByte() == 1;
        if (in.read() != -1) throw new IOException();
        return new Config(flag == 1, base, model, sealed, audio);
      }
    } catch (IOException | RuntimeException e) {
      throw new VoiceModelClient.Failure("storage");
    }
  }

  private void write(Config config) throws VoiceModelClient.Failure {
    File temp = null;
    try {
      temp = File.createTempFile("voice-model-", ".tmp", file.getParentFile());
      try (FileOutputStream stream = new FileOutputStream(temp);
           DataOutputStream out = new DataOutputStream(stream)) {
        out.writeInt(config.dictation ? 2 : VERSION);
        out.writeBoolean(config.enabled);
        out.writeUTF(config.baseUrl);
        out.writeUTF(config.model);
        out.writeShort(config.sealed.length);
        out.write(config.sealed);
        if (config.dictation) out.writeByte(1);
        out.flush();
        stream.getFD().sync();
      }
      // Same-directory rename atomically replaces the record on Android.
      Os.rename(temp.getPath(), file.getPath());
    } catch (ErrnoException | IOException | RuntimeException e) {
      throw new VoiceModelClient.Failure("storage");
    } finally {
      if (temp != null) temp.delete();
    }
  }

  void dictation(boolean on) throws VoiceModelClient.Failure {
    Config old = read();
    if (on && !VoiceModelClient.audioAvailable(old)) throw new VoiceModelClient.Failure("disabled");
    write(new Config(old.enabled, old.baseUrl, old.model, old.sealed, on));
  }

  void save(boolean enabled, String base, String model, String newKey, boolean clear)
      throws VoiceModelClient.Failure {
    base = base == null ? "" : base.trim();
    model = model == null ? "" : model.trim();
    String key = newKey == null || VoiceModelClient.blank(newKey) ? "" : newKey.trim();
    if ((enabled && VoiceModelClient.blank(model)) || model.length() > 256 || model.matches("(?s).*\\p{Cntrl}.*")) {
      throw new VoiceModelClient.Failure("invalid_model");
    }
    if (clear && !key.isEmpty()) throw new VoiceModelClient.Failure("key_conflict");
    if (key.length() > MAX_KEY || !key.matches("[!-~]*")) throw new VoiceModelClient.Failure("invalid_key");

    // Explicit replacement or removal must still work after a corrupt record.
    if (file == null) throw new VoiceModelClient.Failure("storage");
    Config old = key.isEmpty() && !clear ? read() : null;
    boolean keep = old != null && old.hasKey();
    VoiceModelEndpoint endpoint = !enabled && base.isEmpty() && key.isEmpty() && !keep
        ? null : VoiceModelEndpoint.parse(base);
    byte[] sealed = new byte[0];
    if (keep) {
      if (!endpoint.target.equals(VoiceModelEndpoint.parse(old.baseUrl).target)) {
        throw new VoiceModelClient.Failure("key_endpoint");
      }
      sealed = old.sealed;
    }
    if (keep || !key.isEmpty()) {
      if (!endpoint.target.isHttps()) throw new VoiceModelClient.Failure("http_key");
      if (!available()) throw new VoiceModelClient.Failure("key_unavailable");
      if (!keep) sealed = seal(endpoint, key);
    }
    // Changing keys, provider or model, and turning text assistance off revoke audio consent.
    boolean audio = enabled && keep && old.dictation && old.model.equals(model);
    write(new Config(enabled, endpoint == null ? "" : endpoint.baseUrl, model, sealed, audio));
  }

  private byte[] seal(VoiceModelEndpoint endpoint, String key) throws VoiceModelClient.Failure {
    byte[] bytes = key.getBytes(StandardCharsets.US_ASCII);
    try {
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(Cipher.ENCRYPT_MODE, keys.get(true)); // Keystore generates a fresh IV.
      cipher.updateAAD(endpoint.target.toString().getBytes(StandardCharsets.UTF_8));
      byte[] iv = cipher.getIV();
      if (iv.length != IV_BYTES) throw new GeneralSecurityException();
      byte[] ciphertext = cipher.doFinal(bytes);
      byte[] result = Arrays.copyOf(iv, IV_BYTES + ciphertext.length);
      System.arraycopy(ciphertext, 0, result, IV_BYTES, ciphertext.length);
      return result;
    } catch (GeneralSecurityException | IOException | RuntimeException e) {
      throw new VoiceModelClient.Failure("key_unavailable");
    } finally {
      Arrays.fill(bytes, (byte) 0);
    }
  }

  void authorize(Request.Builder request, Config config, VoiceModelEndpoint endpoint)
      throws VoiceModelClient.Failure {
    if (!config.hasKey()) return;
    if (!endpoint.target.isHttps()) throw new VoiceModelClient.Failure("http_key");
    if (!available()) throw new VoiceModelClient.Failure("key_unavailable");
    byte[] bytes = null;
    try {
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(Cipher.DECRYPT_MODE, keys.get(false), new GCMParameterSpec(128, config.sealed, 0, IV_BYTES));
      cipher.updateAAD(endpoint.target.toString().getBytes(StandardCharsets.UTF_8));
      bytes = cipher.doFinal(config.sealed, IV_BYTES, config.sealed.length - IV_BYTES);
      request.header("Authorization", "Bearer " + new String(bytes, StandardCharsets.US_ASCII));
    } catch (GeneralSecurityException | IOException | RuntimeException e) {
      throw new VoiceModelClient.Failure("key_unavailable");
    } finally {
      if (bytes != null) Arrays.fill(bytes, (byte) 0);
    }
  }
}
