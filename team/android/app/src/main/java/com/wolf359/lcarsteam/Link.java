package com.wolf359.lcarsteam;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Userspace Tailscale node. No VpnService, routing, shell, device admin or
 * inbound listeners. Only the app's private data directory persists identity. */
final class Link {
    private static native boolean start(String directory, String config);
    private static native void network(String state);
    private static native byte[] query(String message);
    private static volatile Routes routes;
    static byte[] exchange(String request) {
        Routes path=routes;
        return path==null?query(request):path.request(request);
    }
    static void suspend() {
        Routes path=routes;
        if(path!=null) path.close();
    }
    private static final ExecutorService control = Executors.newSingleThreadExecutor();
    private static boolean initialized;
    private static volatile String problem = "joining";

    static String problem() { return problem; }
    private static volatile String label = "";

    // Public suffix of this installation's hostname. It is unrelated to
    // enrollment, node keys and any persistent hardware identifier.
    static String stationLabel() { return label; }
    private static void readLabel(File state) {
        try {
            File f = new File(state, "station-id");
            if (f.length() != 10) return;
            String id = new String(java.nio.file.Files.readAllBytes(f.toPath()), StandardCharsets.US_ASCII);
            if (id.matches("[0-9a-f]{10}")) label = id;
        } catch (Exception ignored) {}
    }

    static synchronized void open(Context ctx) {
        if (initialized) return;
        initialized = true;
        final Context app = ctx.getApplicationContext();
        control.execute(() -> {
            try {
                System.loadLibrary("lcarslink");
                ConnectivityManager cm = app.getSystemService(ConnectivityManager.class);
                enumerate(cm);
                cm.registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
                    private void refresh() { control.execute(() -> enumerate(cm)); }
                    @Override public void onAvailable(Network net) { refresh(); }
                    @Override public void onLost(Network net) { refresh(); }
                    @Override public void onLinkPropertiesChanged(Network net, LinkProperties lp) { refresh(); }
                });
                String cfg;
                try (InputStream in = app.getAssets().open("bootstrap.json")) {
                    ByteArrayOutputStream b = new ByteArrayOutputStream();
                    byte[] block = new byte[1024];
                    for (int n; (n = in.read(block)) != -1;) {
                        b.write(block,0,n);
                        if (b.size()>2048) throw new IllegalArgumentException();
                    }
                    cfg = new String(b.toByteArray(), StandardCharsets.UTF_8);
                }
                File state = new File(app.getNoBackupFilesDir(), "station");
                if (!start(state.getAbsolutePath(), cfg)) { problem="provision"; return; }
                readLabel(state);
                JSONObject config=new JSONObject(cfg);
                if (config.has("relay") || config.has("origin"))
                    routes=Routes.open(config,label,(body,kind)->query(body));
                problem=null;
            } catch (LinkageError e) { problem = "abi"; }
              catch (Exception e) { problem = "provision"; }
        });
    }

    // Android 10+ restricts native route enumeration. Supply public network
    // information locally without requesting nearby-device or location access.
    private static void enumerate(ConnectivityManager cm) {
        try {
            JSONObject out = new JSONObject();
            Network current = cm.getActiveNetwork();
            LinkProperties lp = current == null ? null : cm.getLinkProperties(current);
            out.put("Default", lp == null ? "" : lp.getInterfaceName());
            out.put("ID", current == null ? "" : Long.toString(current.getNetworkHandle()));
            JSONArray list = new JSONArray();
            for (NetworkInterface nic : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                try {
                    if (!nic.isUp()) continue;
                    JSONArray addresses = new JSONArray();
                    for (InterfaceAddress a : nic.getInterfaceAddresses()) {
                        String name = a.getAddress().getHostAddress();
                        if (name == null) continue;
                        int i = name.indexOf('%');
                        if (i >= 0) name = name.substring(0,i);
                        addresses.put(name+"/"+a.getNetworkPrefixLength());
                    }
                    list.put(new JSONObject().put("Name",nic.getName()).put("Index",nic.getIndex())
                            .put("MTU",nic.getMTU()).put("Loop",nic.isLoopback()).put("Addrs",addresses));
                } catch (Exception ignored) { /* A changing network. */ }
            }
            network(out.put("Interfaces",list).toString());
        } catch (Exception ignored) { /* The callback will run on the next link update. */ }
    }
    private Link() {}
}
