package com.bambulab.p1screen;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

/** Loopback only. Exercise the actual Android codec against CryptoKit in the simulator.
 * No printer, MQTT, stored keys, or device commands. This class is never packaged. */
public final class PeerFixture {
    public static void main(String[] args) throws Exception {
        String fixture = Files.readString(Paths.get(args[0]));
        byte[] manual = new byte[ChamberWire.KEY_SIZE];
        byte[] shared = java.util.Base64.getDecoder().decode(args[1]);
        boolean fan = false;
        try (ServerSocket listener = new ServerSocket(ChamberWire.PORT, 4, InetAddress.getByName("127.0.0.1"))) {
            System.out.println("Peer ready");
            while (true) {
                try (Socket client = listener.accept()) {
                    System.out.println("Connection " + System.currentTimeMillis());
                    client.setSoTimeout(35000);
                    DataOutputStream out = new DataOutputStream(client.getOutputStream());
                    byte[] question = ChamberWire.random(ChamberWire.QUESTION_SIZE);
                    out.write(question);
                    out.flush();
                    byte[] sealed = ChamberWire.read(new DataInputStream(client.getInputStream()), ChamberWire.REQUEST_MAX);
                    byte[] key = manual;
                    byte[] data;
                    try {
                        data = ChamberWire.open(key, question, sealed, null);
                    } catch (java.security.GeneralSecurityException ex) {
                        key = shared;
                        data = ChamberWire.open(key, question, sealed, null);
                        System.out.println("Authenticated same-printer session");
                    }
                    String input = new String(data, StandardCharsets.UTF_8);
                    String reply;
                    if (input.contains("\"op\":\"progress\"")) {
                        if (key != shared) throw new IllegalArgumentException("expected shared identity");
                        reply = "{\"serial\":\"TEST00000000001\",\"print\":{\"job\":\"TEST00000000001|77|101\",\"phase\":\"RUNNING\",\"percent\":72,\"age\":200,\"minutes\":13}}";
                        System.out.println("Authenticated native progress");
                    } else if (input.contains("\"op\":\"files\"")) {
                        reply = "{\"files\":[],\"totalBytes\":0}";
                    } else {
                        if (input.contains("\"op\":\"control\"")) {
                            if (fan || !input.contains("\"revision\":\"lab-1\"") ||
                                !input.contains("\"kind\":\"fan\"") || !input.contains("\"value\":true")) {
                                throw new IllegalArgumentException("unexpected control");
                            }
                            fan = true;
                            System.out.println("Authenticated simulator fan change");
                        } else if (!input.contains("\"op\":\"state\"")) {
                            throw new IllegalArgumentException("unexpected operation");
                        }
                        long now = System.currentTimeMillis();
                        reply = fixture.replace("\"at\": 0","\"at\": " + now).replace("\"seen\": 0","\"seen\": " + now);
                        if (fan) reply = reply.replace("lab-1", "lab-2").replace("\"alwaysOnFan\": false", "\"alwaysOnFan\": true");
                    }
                    ChamberWire.send(out, ChamberWire.seal(key, question, reply.getBytes(StandardCharsets.UTF_8), sealed));
                } catch (java.io.IOException e) {
                    System.out.println("Connection interrupted " + System.currentTimeMillis() + " " + e);
                }
            }
        }
    }
}
