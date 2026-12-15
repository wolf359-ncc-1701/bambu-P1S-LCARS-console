package com.bambulab.p1screen;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.os.SystemClock;
import android.provider.AlarmClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.KeyEvent;

/** Only called for the exact, pending recognition. No arbitrary intent, key code or shell bridge. */
final class VoiceActions {
  private final Activity activity;
  private int previousVolume;
  private final VoiceVolume volume = new VoiceVolume();
  private int percent = -1;
  private boolean opened;

  VoiceActions(Activity activity) { this.activity = activity; }

  boolean openedActivity() { return opened; }
  int volumePercent() { return percent; }

  private boolean open(Intent intent) {
    KeyguardManager lock = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
    if (lock != null && lock.isKeyguardLocked()) return false;
    activity.startActivity(intent);
    opened = true;
    return true;
  }

  private boolean media(AudioManager audio, int key) {
    audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, key));
    audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, key));
    return true;
  }

  private boolean adjust(AudioManager audio, String id) {
    if (audio == null || audio.isVolumeFixed()) return false;
    int stream = AudioManager.STREAM_MUSIC;
    int max = audio.getStreamMaxVolume(stream);
    if (max < 1) return false;
    int from = audio.getStreamVolume(stream);
    int target;
    switch (id) {
      case "volumeUp": target = Math.min(max, from + 1); break;
      case "volumeDown": target = Math.max(0, from - 1); break;
      case "mute":
        if (from > 0) previousVolume = from;
        target = 0;
        break;
      case "unmute":
        target = from == 0 ? Math.min(max, Math.max(1, previousVolume)) : from;
        break;
      case "undo":
        target = volume.undo(from, max, SystemClock.elapsedRealtime());
        break;
      default: target = VoiceVolume.step(VoiceVolume.parse(id), max);
    }
    volume.clear();
    if (target < 0 || target > max) return false;
    if (from != target) audio.setStreamVolume(stream, target, 0);
    int to = audio.getStreamVolume(stream);
    if (to != target) return false;
    percent = Math.round(to * 100f / max);
    if (!id.equals("undo")) volume.remember(from, to, max, SystemClock.elapsedRealtime());
    return true;
  }

  boolean run(String id, int reading) {
    opened = false;
    percent = -1;
    try {
      AudioManager audio = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
      if (id.startsWith("volumeLevel:")) return adjust(audio, id);
      if (id.startsWith("brightnessLevel:")) volume.clear();
      switch (id) {
        case "volumeUp": case "volumeDown": case "mute": case "unmute":
          return adjust(audio, id);
        case "undo":
          if (reading < 0) return adjust(audio, id);
          // Vue already restored a brightness adjustment.
          volume.clear();
          return true;
        case "autoBright": case "lowBright": case "midBright": case "fullBright": case "brighter": case "dimmer":
          volume.clear();
          return true;
        case "mediaPlay": return audio != null && media(audio, KeyEvent.KEYCODE_MEDIA_PLAY);
        case "mediaPause": return audio != null && media(audio, KeyEvent.KEYCODE_MEDIA_PAUSE);
        case "mediaPrevious": return audio != null && media(audio, KeyEvent.KEYCODE_MEDIA_PREVIOUS);
        case "mediaNext": return audio != null && media(audio, KeyEvent.KEYCODE_MEDIA_NEXT);
        case "phoneSettings": return open(new Intent(Settings.ACTION_SETTINGS));
        case "wifiSettings": return open(new Intent(Settings.ACTION_WIFI_SETTINGS));
        case "bluetoothSettings": return open(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
        case "volumeSettings": return open(new Intent(Settings.ACTION_SOUND_SETTINGS));
        case "displaySettings": return open(new Intent(Settings.ACTION_DISPLAY_SETTINGS));
        case "batterySettings": return open(new Intent(Intent.ACTION_POWER_USAGE_SUMMARY));
        case "clockApp": return open(new Intent(AlarmClock.ACTION_SHOW_ALARMS));
        case "calculator": return open(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_CALCULATOR));
        case "phoneCamera": return open(new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA));
        default: return true; // local page action already completed in Vue
      }
    } catch (RuntimeException unsupported) {
      return false;
    }
  }
}
