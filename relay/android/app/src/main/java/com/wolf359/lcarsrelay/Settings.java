package com.wolf359.lcarsrelay;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

final class Settings {
    final String ip, code, origin, token, pin;
    final boolean useProxy;
    Settings(String ip, String code, String origin, String token, String pin, boolean useProxy) {
        this.useProxy = useProxy;
        this.ip = ip; this.code = code; this.origin = origin; this.token = token; this.pin = pin;
        if (!Camera.valid(ip, code, origin, token) || !pin.matches("[A-F0-9]{64}")) throw new IllegalArgumentException();
    }
    private static final String NAME = "lcars.relay.key";
    private static SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(NAME)) return (SecretKey)store.getKey(NAME, null);
        KeyGenerator generator = KeyGenerator.getInstance("AES","AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
    void save(Context context) throws Exception {
        if (TeamGate.file(context).exists()) {
            Settings old = read(context);
            if (old == null || !old.pin.equals(pin) || !old.code.equals(code) || !old.ip.equals(ip))
                TeamGate.revoke(context);
        }
        String json = new JSONObject().put("ip", ip).put("code", code).put("origin",origin)
            .put("token",token).put("pin",pin).put("proxy",useProxy).toString();
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key());
        byte[] data = c.doFinal(json.getBytes(StandardCharsets.UTF_8));
        if (!context.getSharedPreferences("camera",0).edit()
            .putString("iv", Base64.encodeToString(c.getIV(),Base64.NO_WRAP))
            .putString("data", Base64.encodeToString(data,Base64.NO_WRAP)).commit()) throw new java.io.IOException();
    }
    static Settings read(Context context) throws Exception {
        android.content.SharedPreferences s = context.getSharedPreferences("camera",0);
        if (!s.contains("data")) return null;
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(s.getString("iv",""),Base64.NO_WRAP)));
        JSONObject json = new JSONObject(new String(c.doFinal(Base64.decode(s.getString("data",""), Base64.NO_WRAP)), StandardCharsets.UTF_8));
        return new Settings(json.getString("ip"), json.getString("code"), json.getString("origin"), json.getString("token"), json.getString("pin"), json.optBoolean("proxy",false));
    }
    static void forget(Context context) throws Exception {
        TeamGate.revoke(context);
        if (!context.getSharedPreferences("camera",0).edit().clear().commit()) throw new java.io.IOException();
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        if (keys.containsAlias(NAME)) keys.deleteEntry(NAME);
    }
}
