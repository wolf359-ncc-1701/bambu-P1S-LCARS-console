package com.bambulab.p1screen;

import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;

/**
 * Short-word second opinion for joined utterances. Only wake/ignore labels.
 * One 20 ms log-mel vector at a time. No audio history or per-frame allocations.
 * The normal keyword spotter remains available at every sensitivity.
 */
final class VoiceFastWake {
  private static final int N = 512, BANDS = 24, FRAMES = 32;
  private final float[] x = new float[N], y = new float[N];
  private final float[] cos = new float[N/2], sin = new float[N/2], win = new float[VoiceTurn.FRAME];
  private final int[] rev = new int[N], band = new int[N/2+1];
  private final float[] weight = new float[N/2+1];
  private final float[] mel = new float[BANDS+2], mean = new float[BANDS];
  private final float[] ring = new float[BANDS * FRAMES], input = new float[ring.length];
  private final float[] power = new float[FRAMES];
  private final Network quiet, noisy;
  private int next, seen, streak, last;

  private static final class Layer {
    final int width;
    final float[] w, values, bias;
    Layer(DataInputStream in, int cols, int rows) throws IOException {
      width = cols;
      w = new float[cols * rows];
      values = new float[rows];
      bias = new float[rows];
      for (int i = 0; i < rows; i++) values[i] = in.readFloat();
      for (int i = 0; i < rows; i++) bias[i] = in.readFloat();
      for (int i = 0; i < w.length; i++) w[i] = in.readByte() * values[i / width];
    }
    float[] run(float[] src, boolean relu) {
      int k = 0;
      for (int i = 0; i < values.length; i++) {
        float value = bias[i];
        for (int j = 0; j < width; j++) value += w[k++] * src[j];
        values[i] = relu ? Math.max(0, value) : value;
      }
      return values;
    }
  }

  private static final class Network {
    private final Layer first, second, output;

    Network(DataInputStream in) throws IOException {
      if (in.readInt() != 0x4b575331) throw new IOException("Wake model version");
      first = new Layer(in, BANDS * FRAMES, 64);
      second = new Layer(in, 64, 32);
      output = new Layer(in, 32, 3);
    }

    float[] predict(float[] input) {
      return output.run(second.run(first.run(input, true), true), false);
    }
  }

  VoiceFastWake(InputStream stream) throws IOException {
    try (DataInputStream in = new DataInputStream(new java.io.BufferedInputStream(stream))) {
      quiet = new Network(in);
      noisy = new Network(in);
      if (in.read() != -1) throw new IOException("Wake model size");
    }
    for (int i = 0; i < N; i++) rev[i] = Integer.reverse(i) >>> 23;
    for (int i = 0; i < win.length; i++) win[i] = (float)(.5 - .5 * Math.cos(i * 2 * Math.PI / (win.length - 1)));
    for (int i = 0; i < N/2; i++) {
      cos[i] = (float)Math.cos(2 * Math.PI * i/N);
      sin[i] = (float)-Math.sin(2 * Math.PI * i/N);
    }
    double[] hz = new double[BANDS+2];
    for (int i = 0; i < hz.length; i++) hz[i] = 800 * Math.pow(8100./800, i/(BANDS+1.)) - 700;
    for (int i = 0, j = 0; i < band.length; i++) {
      double f = i * (double)VoiceTurn.RATE / N;
      while (j < hz.length - 2 && hz[j+1] < f) j++;
      band[i] = f < 100 || f > 7400 ? -1 : j;
      weight[i] = (float)((f - hz[j]) / (hz[j+1] - hz[j]));
    }
  }

  void reset() {
    seen = next = streak = last = 0;
    Arrays.fill(power, 0);
    Arrays.fill(ring, 0);
  }

  private void features(float[] pcm) {
    Arrays.fill(y, 0);
    Arrays.fill(x, 0);
    float energy = 0;
    for (int i = 0; i < win.length; i++) {
      x[rev[i]] = pcm[i]*win[i];
      energy += pcm[i]*pcm[i];
    }
    power[next] = energy/pcm.length;
    for (int m = 1; m < N; m *= 2) {
      int stride = N / (2*m);
      for (int n = 0; n < N; n += 2*m) {
        for (int j = 0; j < m; j++) {
          int a = n+j, b = a+m, k = j*stride;
          float r = x[b]*cos[k] - y[b]*sin[k], t = x[b]*sin[k] + y[b]*cos[k];
          x[b] = x[a]-r; y[b] = y[a]-t;
          x[a] += r; y[a] += t;
        }
      }
    }
    Arrays.fill(mel, 0);
    for (int i = 0; i < band.length; i++) {
      int k = band[i];
      if (k < 0) continue;
      float p = x[i]*x[i]+y[i]*y[i];
      mel[k] += p*(1-weight[i]);
      mel[k+1] += p*weight[i];
    }
    for (int i = 0; i < BANDS; i++) ring[next*BANDS+i] = (float)Math.log(mel[i+1]+1e-5);
    next = (next+1)%FRAMES;
    if (seen < FRAMES) seen++;
  }

  String accept(float[] pcm, int sensitivity) {
    if (sensitivity <= 50 || pcm.length != win.length) return null;
    features(pcm);
    float peak = 0, lead = 0, floor = Float.POSITIVE_INFINITY;
    for (int i = 0; i < FRAMES; i++) {
      float p = power[(next+i)%FRAMES];
      peak = Math.max(peak,p);
      if (i < 4) {
        lead += p/4;
        floor = Math.min(floor, p);
      }
    }
    // Require a fresh onset. Do not hunt for isolated phonemes in ongoing speech.
    // Use the fan-trained weights only for a sustained floor in the first
    // 80 ms, not a single click. One FFT and at most one network per frame.
    boolean fan = floor > peak * .003f;
    if (seen < FRAMES || peak < .00018f || lead > peak * (fan ? .16f : .075f)) { streak = 0; return null; }
    Arrays.fill(mean, 0);
    for (int i = 0; i < ring.length; i++) mean[i%BANDS] += ring[i] / FRAMES;
    int k = next * BANDS;
    for (int i = 0; i < input.length; i++) {
      input[i] = Math.max(-2, Math.min(2,(ring[k] - mean[i%BANDS])*.25f));
      if (++k == ring.length) k = 0;
    }
    float[] v = (fan ? noisy : quiet).predict(input);
    int label = v[1] > v[2] ? 1 : 2;
    float margin = v[label] - Math.max(v[0],v[3-label]);
    // Short Chinese joins were under-represented by the general KWS. English
    // needs a higher margin to keep "computing" and "computerized" out.
    float threshold = (label == 1 ? 1.55f : 3.65f) - (sensitivity - 80) * .018f;
    if (margin < threshold || Float.isNaN(margin) || Float.isInfinite(margin)) { streak = 0; return null; }
    streak = label == last ? streak+1 : 1;
    last = label;
    if (streak < 3) return null;
    return label == 1 ? "diannao" : "computer";
  }
}
