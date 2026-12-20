package com.bambulab.p1screen;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;

/** Native RAM only. This object has no access to the local wake/look-back buffer. */
final class VoiceClip {
  private static final int HEADER = 44;
  private byte[] bytes;
  private int length;

  void start() {
    clear();
    bytes = new byte[HEADER + VoiceTurn.MAX_MS * (VoiceTurn.RATE / 1000) * 2];
    length = HEADER;
  }

  void append(short[] pcm) {
    if (bytes == null) return;
    if (pcm.length > (bytes.length - length) / 2) { clear(); return; }
    for (short sample : pcm) {
      bytes[length++] = (byte) sample;
      bytes[length++] = (byte) (sample >> 8);
    }
  }

  byte[] finish(int quietMs) {
    if (bytes == null) return null;
    try {
      // Keep 240 ms of right context, including soft Mandarin question particles.
      int size = length - Math.max(0, quietMs - 240) * (VoiceTurn.RATE / 1000) * 2;
      if (size < HEADER + VoiceTurn.RATE / 5) return null;
      ByteBuffer header = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
      header.putInt(0x46464952).putInt(size - 8).putInt(0x45564157).putInt(0x20746d66)
          .putInt(16).putShort((short) 1).putShort((short) 1)
          .putInt(VoiceTurn.RATE).putInt(VoiceTurn.RATE * 2).putShort((short) 2)
          .putShort((short) 16).putInt(0x61746164).putInt(size - HEADER);
      return Arrays.copyOf(bytes, size);
    } finally { clear(); }
  }

  void clear() {
    if (bytes != null) Arrays.fill(bytes, (byte) 0);
    bytes = null;
    length = 0;
  }
}
