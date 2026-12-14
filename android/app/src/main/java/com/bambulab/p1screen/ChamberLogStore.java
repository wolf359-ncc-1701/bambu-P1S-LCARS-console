package com.bambulab.p1screen;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.SequenceInputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.Vector;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Persistent daily JSONL archive for chamber temperature telemetry & PID tuning state.
 * Writes to app-specific external files dir (/sdcard/Android/data/com.bambulab.p1screen/files/chamber-logs/)
 * so remote agents can pull logs directly with `adb pull` or `adb shell` on any build without root.
 */
public final class ChamberLogStore {
  public static final Pattern DATE_RE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");
  private static final Pattern FILE_RE = Pattern.compile("^chamber-(\\d{4}-\\d{2}-\\d{2})\\.jsonl$");
  private static final int MAX_FILES = 90;
  private static final long MAX_TOTAL_BYTES = 64L * 1024L * 1024L;
  private static final int DEFAULT_MAX_PTS = 600;
  private static final int MIN_MAX_PTS = 20;
  private static final int MAX_MAX_PTS = 2400;

  private final File logDir;
  private final SimpleDateFormat dateFmt;
  private final SimpleDateFormat isoFmt;

  public ChamberLogStore(Context context) {
    File ext = context.getExternalFilesDir("chamber-logs");
    this.logDir = ext != null ? ext : new File(new File(context.getFilesDir(), "logs"), "chamber");
    this.dateFmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
    this.isoFmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
    this.isoFmt.setTimeZone(TimeZone.getTimeZone("UTC"));
  }

  public String getStorageDir() {
    return logDir.getAbsolutePath();
  }

  public synchronized String appendBatch(String bodyJson) throws Exception {
    Object parsed = new JSONTokener(bodyJson).nextValue();
    if (!(parsed instanceof JSONObject)) {
      throw new IllegalArgumentException("Expected JSON object");
    }
    JSONObject root = (JSONObject) parsed;
    JSONArray entries = root.optJSONArray("entries");
    if (entries == null || entries.length() == 0) {
      JSONObject empty = new JSONObject();
      empty.put("ok", true);
      empty.put("written", 0);
      empty.put("storageDir", getStorageDir());
      return empty.toString();
    }

    Map<String, StringBuilder> byDate = new LinkedHashMap<>();
    int limit = Math.min(entries.length(), 500);
    int written = 0;

    for (int i = 0; i < limit; i++) {
      JSONObject raw = entries.optJSONObject(i);
      if (raw == null) continue;

      Double tsVal = finiteNum(raw, "ts");
      if (tsVal == null) tsVal = finiteNum(raw, "t");
      Double tempVal = finiteNum(raw, "temp");
      if (tsVal == null || tsVal <= 0 || tempVal == null) continue;

      long ts = Math.round(tsVal);
      double temp = roundScale(tempVal, 10.0);

      String dateHint = cleanStr(raw.optString("date", ""), 16);
      String date = DATE_RE.matcher(dateHint).matches() ? dateHint : dateFmt.format(new Date(ts));

      JSONObject rec = new JSONObject();
      rec.put("ts", ts);
      rec.put("iso", isoFmt.format(new Date(ts)));
      rec.put("temp", temp);
      putNumOrNull(rec, "target", roundOrNull(raw, "target", 10.0));
      putNumOrNull(rec, "startT", roundOrNull(raw, "startT", 10.0));
      putNumOrNull(rec, "stopT", roundOrNull(raw, "stopT", 10.0));
      putNumOrNull(rec, "ptc", roundOrNull(raw, "ptc", 10.0));
      putNumOrNull(rec, "ptcIn", roundOrNull(raw, "ptcIn", 10.0));
      rec.put("relay", intFlag(raw, "relay"));
      rec.put("duty", clamp(roundDefault(raw, "duty", 100.0, 0.0), 0.0, 1.0));
      rec.put("rawDuty", clamp(roundDefault(raw, "rawDuty", 100.0, 0.0), 0.0, 1.0));
      rec.put("dutyCap", clamp(roundDefault(raw, "dutyCap", 100.0, 1.0), 0.0, 1.0));
      String phase = cleanStr(raw.optString("phase", ""), 16);
      rec.put("phase", phase.isEmpty() ? "idle" : phase);
      putNumOrNull(rec, "err", roundOrNull(raw, "err", 10.0));
      putNumOrNull(rec, "rate", roundOrNull(raw, "rate", 10000.0));
      putNumOrNull(rec, "bed", roundOrNull(raw, "bed", 10.0));
      putNumOrNull(rec, "bedTarget", roundOrNull(raw, "bedTarget", 10.0));
      Double bedZ = finiteNum(raw, "bedZ");
      if (bedZ == null) {
        rec.put("bedZ", JSONObject.NULL);
      } else {
        rec.put("bedZ", Math.max(0, Math.min(256, (int) Math.round(bedZ))));
      }
      putNumOrNull(rec, "bedComp", roundOrNull(raw, "bedComp", 1000.0));
      rec.put("cFan", clamp(roundDefault(raw, "cFan", 100.0, 0.0), 0.0, 1.0));
      rec.put("aFan", clamp(roundDefault(raw, "aFan", 100.0, 0.0), 0.0, 1.0));
      int guardRaw = raw.optInt("guard", 0);
      rec.put("guard", guardRaw == 2 ? 2 : guardRaw == 1 ? 1 : 0);
      rec.put("cutoffs", Math.max(0, raw.optInt("cutoffs", 0)));
      String mode = cleanStr(raw.optString("mode", ""), 16);
      rec.put("mode", mode.isEmpty() ? "auto" : mode);
      rec.put("fanOn", raw.optInt("fanOn", 1) == 0 ? 0 : 1);
      rec.put("ptcGuard", raw.optInt("ptcGuard", 1) == 0 ? 0 : 1);
      rec.put("ver", cleanStr(raw.optString("ver", ""), 32));

      StringBuilder sb = byDate.get(date);
      if (sb == null) {
        sb = new StringBuilder();
        byDate.put(date, sb);
      }
      sb.append(rec.toString()).append('\n');
      written++;
    }

    if (written > 0) {
      if (!logDir.isDirectory() && !logDir.mkdirs()) {
        throw new IOException("Cannot create chamber log directory: " + logDir);
      }
      for (Map.Entry<String, StringBuilder> ent : byDate.entrySet()) {
        String d = ent.getKey();
        if (!DATE_RE.matcher(d).matches()) continue;
        File target = new File(logDir, "chamber-" + d + ".jsonl");
        try (OutputStream out = new FileOutputStream(target, true)) {
          out.write(ent.getValue().toString().getBytes(StandardCharsets.UTF_8));
        }
      }
      pruneRetention();
    }

    JSONObject res = new JSONObject();
    res.put("ok", true);
    res.put("written", written);
    res.put("storageDir", getStorageDir());
    return res.toString();
  }

  public synchronized String listFilesJson() throws Exception {
    List<FileMeta> asc = listDailyFilesAsc();
    long totalBytes = 0;
    for (FileMeta f : asc) totalBytes += f.bytes;

    JSONArray arr = new JSONArray();
    for (int i = asc.size() - 1; i >= 0; i--) {
      FileMeta f = asc.get(i);
      JSONObject obj = new JSONObject();
      obj.put("date", f.date);
      obj.put("name", f.name);
      obj.put("bytes", f.bytes);
      obj.put("mtime", f.mtime);
      arr.put(obj);
    }

    JSONObject out = new JSONObject();
    out.put("storageDir", getStorageDir());
    out.put("totalBytes", totalBytes);
    out.put("files", arr);
    return out.toString();
  }

  public synchronized String queryJson(String date, Long fromMs, Long toMs, int requestedMax) throws Exception {
    int maxPts = Math.max(MIN_MAX_PTS, Math.min(MAX_MAX_PTS, requestedMax > 0 ? requestedMax : DEFAULT_MAX_PTS));
    long from = fromMs != null ? fromMs : Long.MIN_VALUE;
    long to = toMs != null ? toMs : Long.MAX_VALUE;
    List<File> files = matchingFiles(date);

    List<Point> points = new ArrayList<>();
    double min = Double.POSITIVE_INFINITY;
    double max = Double.NEGATIVE_INFINITY;
    double tempSum = 0.0;
    double dutySum = 0.0;
    double sqErrSum = 0.0;
    int holdCount = 0;
    int cutoffs = 0;
    int prevGuard = 0;
    long firstTs = Long.MAX_VALUE;
    long lastTs = Long.MIN_VALUE;

    for (File f : files) {
      try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
        String line;
        while ((line = br.readLine()) != null) {
          Point pt = parsePoint(line);
          if (pt == null || pt.t < from || pt.t > to) continue;
          points.add(pt);
          if (pt.t < firstTs) firstTs = pt.t;
          if (pt.t > lastTs) lastTs = pt.t;
          if (pt.temp < min) min = pt.temp;
          if (pt.temp > max) max = pt.temp;
          tempSum += pt.temp;
          boolean isHoldSample = "hold".equals(pt.mode) || ((pt.mode == null || pt.mode.isEmpty()) && !Double.isNaN(pt.target) && Double.isNaN(pt.startT));
          if (isHoldSample && !Double.isNaN(pt.target)) {
            double d = pt.temp - pt.target;
            sqErrSum += d * d;
            holdCount++;
          }
        }
      } catch (IOException ignored) {
      }
    }

    JSONObject out = new JSONObject();
    out.put("storageDir", getStorageDir());
    if (points.isEmpty()) {
      out.put("total", 0);
      out.put("samples", new JSONArray());
      out.put("stats", JSONObject.NULL);
      return out.toString();
    }

    Collections.sort(points, new Comparator<Point>() {
      @Override
      public int compare(Point a, Point b) {
        return Long.compare(a.t, b.t);
      }
    });

    long observed = 0;
    Point prev = null;
    for (Point pt : points) {
      long dt = prev == null ? 0 : pt.t - prev.t;
      if (prev != null && dt <= 30000L) {
        observed += dt;
        dutySum += dt * prev.duty;
      }
      if (pt.guard == 2 && (prevGuard != 2 || dt > 30000L)) cutoffs++;
      prevGuard = pt.guard;
      prev = pt;
    }
    int count = points.size();
    double span = roundScale(max - min, 10.0);
    JSONObject stats = new JSONObject();
    stats.put("min", roundScale(min, 10.0));
    stats.put("max", roundScale(max, 10.0));
    stats.put("avg", roundScale(tempSum / count, 100.0));
    stats.put("span", span);
    stats.put("halfSpan", roundScale(span / 2.0, 10.0));
    if (holdCount > 0) {
      stats.put("rmse", roundScale(Math.sqrt(sqErrSum / holdCount), 100.0));
    } else {
      stats.put("rmse", JSONObject.NULL);
    }
    stats.put("holdCount", holdCount);
    stats.put("dutyAvg", Math.round((observed > 0 ? dutySum / observed : points.get(0).duty) * 100.0));
    stats.put("cutoffs", cutoffs);
    stats.put("count", count);
    stats.put("firstTs", firstTs);
    stats.put("lastTs", lastTs);

    List<Point> sampled = downsample(points, maxPts);
    JSONArray samplesArr = new JSONArray();
    for (Point p : sampled) {
      JSONObject obj = new JSONObject();
      obj.put("t", p.t);
      obj.put("temp", p.temp);
      putNumOrNull(obj, "target", Double.isNaN(p.target) ? null : p.target);
      putNumOrNull(obj, "startT", Double.isNaN(p.startT) ? null : p.startT);
      putNumOrNull(obj, "ptc", Double.isNaN(p.ptc) ? null : p.ptc);
      obj.put("relay", p.relay);
      obj.put("duty", p.duty);
      putNumOrNull(obj, "bed", Double.isNaN(p.bed) ? null : p.bed);
      obj.put("bedZ", p.bedZ);
      obj.put("guard", p.guard);
      if (p.gapBefore) obj.put("gapBefore", true);
      if (!p.phase.isEmpty()) obj.put("phase", p.phase);
      if (!p.mode.isEmpty()) obj.put("mode", p.mode);
      samplesArr.put(obj);
    }

    out.put("total", count);
    out.put("samples", samplesArr);
    out.put("stats", stats);
    return out.toString();
  }

  public synchronized InputStream openRawJsonlStream(String date, Long fromMs, Long toMs) {
    List<File> files = matchingFiles(date);
    if (files.isEmpty()) {
      return new ByteArrayInputStream(new byte[0]);
    }
    boolean hasFilter = fromMs != null || toMs != null;
    if (!hasFilter) {
      Vector<InputStream> streams = new Vector<>();
      for (File f : files) {
        try {
          streams.add(new FileInputStream(f));
        } catch (IOException ignored) {
        }
      }
      return streams.isEmpty() ? new ByteArrayInputStream(new byte[0]) : new SequenceInputStream(streams.elements());
    }

    long from = fromMs != null ? fromMs : Long.MIN_VALUE;
    long to = toMs != null ? toMs : Long.MAX_VALUE;
    StringBuilder sb = new StringBuilder();
    for (File f : files) {
      try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
        String line;
        while ((line = br.readLine()) != null) {
          String trimmed = line.trim();
          if (trimmed.isEmpty()) continue;
          try {
            Object v = new JSONTokener(trimmed).nextValue();
            if (!(v instanceof JSONObject)) continue;
            JSONObject obj = (JSONObject) v;
            Double tsVal = finiteNum(obj, "ts");
            if (tsVal == null) tsVal = finiteNum(obj, "t");
            if (tsVal == null) continue;
            long ts = Math.round(tsVal);
            if (ts >= from && ts <= to) {
              sb.append(trimmed).append('\n');
            }
          } catch (Exception ignored) {
          }
        }
      } catch (IOException ignored) {
      }
    }
    return new ByteArrayInputStream(sb.toString().getBytes(StandardCharsets.UTF_8));
  }

  public synchronized int deleteLogs(String date, boolean all) {
    int deleted = 0;
    if (all) {
      for (FileMeta fm : listDailyFilesAsc()) {
        if (fm.file.delete()) deleted++;
      }
      return deleted;
    }
    if (date != null && DATE_RE.matcher(date).matches()) {
      File target = new File(logDir, "chamber-" + date + ".jsonl");
      if (target.isFile() && target.delete()) deleted = 1;
    }
    return deleted;
  }

  private void pruneRetention() {
    List<FileMeta> asc = listDailyFilesAsc();
    long totalBytes = 0;
    for (FileMeta f : asc) totalBytes += f.bytes;
    int remaining = asc.size();
    for (FileMeta f : asc) {
      if (remaining <= MAX_FILES && totalBytes <= MAX_TOTAL_BYTES) break;
      if (f.file.delete()) {
        totalBytes -= f.bytes;
        remaining--;
      }
    }
  }

  private List<File> matchingFiles(String date) {
    if (date != null && !date.isEmpty()) {
      if (!DATE_RE.matcher(date).matches()) return Collections.emptyList();
      File target = new File(logDir, "chamber-" + date + ".jsonl");
      return target.isFile() ? Collections.singletonList(target) : Collections.emptyList();
    }
    List<FileMeta> asc = listDailyFilesAsc();
    List<File> out = new ArrayList<>(asc.size());
    for (FileMeta fm : asc) out.add(fm.file);
    return out;
  }

  private List<FileMeta> listDailyFilesAsc() {
    if (!logDir.isDirectory()) return Collections.emptyList();
    File[] listed = logDir.listFiles();
    if (listed == null) return Collections.emptyList();
    Arrays.sort(listed, new Comparator<File>() {
      @Override
      public int compare(File a, File b) {
        return a.getName().compareTo(b.getName());
      }
    });
    List<FileMeta> out = new ArrayList<>();
    for (File f : listed) {
      if (!f.isFile()) continue;
      Matcher m = FILE_RE.matcher(f.getName());
      if (!m.matches()) continue;
      out.add(new FileMeta(m.group(1), f.getName(), f, f.length(), f.lastModified()));
    }
    Collections.sort(out, new Comparator<FileMeta>() {
      @Override
      public int compare(FileMeta a, FileMeta b) {
        return a.date.compareTo(b.date);
      }
    });
    return out;
  }

  private static List<Point> downsample(List<Point> samples, int maxPts) {
    int n = samples.size();
    if (n <= maxPts || maxPts < 4) {
      for (int i = 1; i < n; i++) samples.get(i).gapBefore = samples.get(i).t - samples.get(i - 1).t > 30000L;
      return samples;
    }
    Point first = samples.get(0);
    Point last = samples.get(n - 1);
    int buckets = Math.max(1, (maxPts - 2) / 3);
    long t0 = first.t;
    long span = Math.max(1L, last.t - t0);
    List<Point> out = new ArrayList<>(maxPts);
    out.add(first);
    int idx = 1;
    for (int b = 0; b < buckets && idx < n - 1; b++) {
      double endT = t0 + ((double) (b + 1) / (double) buckets) * (double) span;
      int start = idx, lo = idx, hi = idx, event = idx;
      while (idx < n - 1 && (b == buckets - 1 || samples.get(idx).t <= endT)) {
        Point p = samples.get(idx);
        if (p.temp < samples.get(lo).temp) lo = idx;
        if (p.temp > samples.get(hi).temp) hi = idx;
        if (p.guard > samples.get(event).guard) event = idx;
        idx++;
      }
      for (int i = start; i < idx; i++) {
        if (i == lo || i == hi || (i == event && samples.get(i).guard > 0)) out.add(samples.get(i));
      }
    }
    out.add(last);
    int selected = 1;
    boolean gap = false;
    for (int i = 1; i < n; i++) {
      Point p = samples.get(i);
      if (p.t - samples.get(i - 1).t > 30000L) gap = true;
      if (p == out.get(selected)) {
        p.gapBefore = gap;
        gap = false;
        selected++;
      }
    }
    return out;
  }

  private static Point parsePoint(String line) {
    String trimmed = line.trim();
    if (trimmed.isEmpty()) return null;
    try {
      Object v = new JSONTokener(trimmed).nextValue();
      if (!(v instanceof JSONObject)) return null;
      JSONObject o = (JSONObject) v;
      Double tVal = finiteNum(o, "ts");
      if (tVal == null) tVal = finiteNum(o, "t");
      Double tempVal = finiteNum(o, "temp");
      if (tVal == null || tempVal == null) return null;

      Point p = new Point();
      p.t = Math.round(tVal);
      p.temp = roundScale(tempVal, 10.0);
      Double target = roundOrNull(o, "target", 10.0);
      p.target = target == null ? Double.NaN : target;
      Double startT = roundOrNull(o, "startT", 10.0);
      p.startT = startT == null ? Double.NaN : startT;
      Double ptc = roundOrNull(o, "ptc", 10.0);
      p.ptc = ptc == null ? Double.NaN : ptc;
      p.relay = intFlag(o, "relay");
      p.duty = clamp(roundDefault(o, "duty", 100.0, 0.0), 0.0, 1.0);
      Double bed = roundOrNull(o, "bed", 10.0);
      p.bed = bed == null ? Double.NaN : bed;
      Double bedZ = finiteNum(o, "bedZ");
      p.bedZ = bedZ == null ? 40 : Math.max(0, Math.min(256, (int) Math.round(bedZ)));
      int g = o.optInt("guard", 0);
      p.guard = g == 2 ? 2 : g == 1 ? 1 : 0;
      p.phase = cleanStr(o.optString("phase", ""), 16);
      p.mode = cleanStr(o.optString("mode", ""), 16);
      return p;
    } catch (Exception ignored) {
      return null;
    }
  }

  private static Double finiteNum(JSONObject o, String key) {
    if (!o.has(key) || o.isNull(key)) return null;
    Object val = o.opt(key);
    if (val instanceof Boolean) return null;
    try {
      double d = val instanceof Number ? ((Number) val).doubleValue() : Double.parseDouble(String.valueOf(val));
      return Double.isNaN(d) || Double.isInfinite(d) ? null : d;
    } catch (Exception ignored) {
      return null;
    }
  }

  private static Double roundOrNull(JSONObject o, String key, double scale) {
    Double d = finiteNum(o, key);
    return d == null ? null : roundScale(d, scale);
  }

  private static double roundDefault(JSONObject o, String key, double scale, double fallback) {
    Double d = finiteNum(o, key);
    return d == null ? fallback : roundScale(d, scale);
  }

  private static double roundScale(double v, double scale) {
    return Math.round(v * scale) / scale;
  }

  private static void putNumOrNull(JSONObject o, String key, Double v) throws Exception {
    if (v == null || Double.isNaN(v) || Double.isInfinite(v)) {
      o.put(key, JSONObject.NULL);
    } else {
      o.put(key, v.doubleValue());
    }
  }

  private static int intFlag(JSONObject o, String key) {
    Double d = finiteNum(o, key);
    return d != null && Math.round(d) == 1L ? 1 : 0;
  }

  private static double clamp(double v, double lo, double hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  private static String cleanStr(String s, int maxLen) {
    if (s == null) return "";
    String out = s.replace('\r', ' ').replace('\n', ' ').replace('\t', ' ').trim();
    return out.length() > maxLen ? out.substring(0, maxLen) : out;
  }

  private static final class FileMeta {
    final String date;
    final String name;
    final File file;
    final long bytes;
    final long mtime;

    FileMeta(String date, String name, File file, long bytes, long mtime) {
      this.date = date;
      this.name = name;
      this.file = file;
      this.bytes = bytes;
      this.mtime = mtime;
    }
  }

  private static final class Point {
    long t;
    double temp;
    double target;
    double startT;
    double ptc;
    int relay;
    double duty;
    double bed;
    int bedZ;
    int guard;
    boolean gapBefore;
    String phase;
    String mode;
  }
}
