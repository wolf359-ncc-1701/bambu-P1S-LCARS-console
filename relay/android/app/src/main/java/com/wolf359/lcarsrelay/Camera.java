package com.wolf359.lcarsrelay;

import java.io.DataInputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

// Only the printer's fixed TLS camera port is reachable. No IP or port can be selected remotely.
final class Camera {
    static final int MAX = 4 * 1024 * 1024;

    static boolean valid(String ip, String code, String origin, String token) {
        return local(ip) && code.matches("[a-zA-Z0-9]{8}") && origin.length() < 256
            && origin.matches("https://([a-z0-9][a-z0-9-]{0,62}\\.)+[a-z]{2,24}")
            && token.matches("[0-9a-f]{64}");
    }

    static boolean local(String ip) {
        if (!ip.matches("(0|[1-9][0-9]{0,2})(\\.(0|[1-9][0-9]{0,2})){3}")) return false;
        String[] fields = ip.split("\\.");
        for (String field : fields) if (Integer.parseInt(field) > 255) return false;
        int one = Integer.parseInt(fields[0]), two = Integer.parseInt(fields[1]);
        return one == 10 || (one == 172 && two >= 16 && two <= 31) || (one == 192 && two == 168);
    }

    static byte[] auth(String code) {
        if (!code.matches("[a-zA-Z0-9]{8}")) throw new IllegalArgumentException("access code");
        ByteBuffer out = ByteBuffer.allocate(80).order(ByteOrder.LITTLE_ENDIAN);
        out.putInt(0x40).putInt(0x3000);
        out.position(16);
        out.put("bblp".getBytes(StandardCharsets.US_ASCII));
        out.position(48);
        out.put(code.getBytes(StandardCharsets.US_ASCII));
        return out.array();
    }

    static byte[] read(DataInputStream stream) throws IOException {
        final byte[] header = new byte[16];
        stream.readFully(header);
        int size = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN).getInt();
        if (size < 5 || size > MAX) throw new IOException("frame size");
        byte[] frame = new byte[size];
        stream.readFully(frame);
        if ((frame[0] & 255) != 255 || (frame[1] & 255) != 216) throw new IOException("JPEG start");
        // Some firmware pads the frame to a multiple of four bytes.
        int end = size;
        while (end > 4 && frame[end - 1] == 0 && size - end < 16) end--;
        if ((frame[end-2] & 255) != 255 || (frame[end-1] & 255) != 217) throw new IOException("JPEG end");
        return end == size ? frame : Arrays.copyOf(frame, end);
    }

    static final class Pinned implements X509TrustManager {
        final String expected;
        String observed;
        Pinned(String expected) { this.expected = expected; }
        @Override public void checkServerTrusted(X509Certificate[] certs, String type) throws CertificateException {
            if (certs == null || certs.length == 0) throw new CertificateException("missing certificate");
            try {
                byte[] hash = MessageDigest.getInstance("SHA-256").digest(certs[0].getEncoded());
                StringBuilder text = new StringBuilder();
                for (byte b : hash) text.append(String.format(java.util.Locale.US, "%02X", b & 255));
                observed = text.toString();
            } catch (GeneralSecurityException e) { throw new CertificateException(e); }
            // A probe deliberately stops here before any printer access code is sent.
            if (!observed.equals(expected)) throw new CertificateException("camera certificate unconfirmed");
        }
        @Override public void checkClientTrusted(X509Certificate[] certs, String type) throws CertificateException {
            throw new CertificateException("client unsupported");
        }
        @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
    }

    static SSLSocket connect(String ip, Pinned trust) throws IOException, GeneralSecurityException {
        if (!local(ip)) throw new IOException("invalid printer IP");
        SSLContext ctx = SSLContext.getInstance("TLS");
        ctx.init(null, new TrustManager[]{trust}, null);
        Socket tcp = new Socket();
        try {
            tcp.connect(new InetSocketAddress(InetAddress.getByName(ip), 6000), 5000);
            tcp.setSoTimeout(6000);
            SSLSocket tls = (SSLSocket)ctx.getSocketFactory().createSocket(tcp, ip, 6000, true);
            tls.startHandshake();
            return tls;
        } catch (IOException | RuntimeException e) { tcp.close(); throw e; }
    }

    static String probe(String ip) throws IOException, GeneralSecurityException {
        Pinned trust = new Pinned("");
        try (SSLSocket ignored = connect(ip, trust)) { throw new IOException("unexpected handshake"); }
        catch (IOException e) {
            if (trust.observed == null) throw e;
            return trust.observed;
        }
    }
}
