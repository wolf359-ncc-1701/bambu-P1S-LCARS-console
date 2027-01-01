package com.wolf359.lcarsteam;

import java.nio.charset.StandardCharsets;
import java.io.IOException;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import org.json.JSONObject;

/** Standalone JVM fixture. No phone, production credentials or device commands. */
public final class RoutesTest {
    static final String ID="a0bd024bdfc0582a78a793078c331a80";
    static final String STATE="{\"call\":\"state\"}";
    static final String WRITE="{\"call\":\"send\",\"revision\":\""+ID+"\"}";
    static final String PREPARE=WRITE.replace("send","prepare");
    static final byte[] UP=bytes("{\"ok\":true,\"version\":1,\"chamber\":{},\"revision\":\""+ID+"\"}");
    static final byte[] OK=bytes("{\"ok\":true}");
    static byte[] bytes(String s) { return s.getBytes(StandardCharsets.UTF_8); }
    static byte[] fail(String reason) {return bytes("{\"ok\":false,\"error\":\""+reason+"\"}");}
    static JSONObject reply(Routes r,String msg) throws Exception {
        return new JSONObject(new String(r.request(msg),StandardCharsets.UTF_8));
    }
    static void require(boolean p,String name) {if(!p)throw new AssertionError(name);}
    static void via(Routes r,String expected) throws Exception {
        require(reply(r,STATE).optString("via").equals(expected),expected);
    }
    static class Channel implements Routes.Channel {
        AtomicInteger reads=new AtomicInteger(),writes=new AtomicInteger(),prepares=new AtomicInteger(),photos=new AtomicInteger();
        volatile byte[] state=UP;
        volatile boolean lose,hang;
        CountDownLatch began=new CountDownLatch(1),release=new CountDownLatch(1);
        public byte[] perform(String raw,String kind)throws Exception {
            if(kind.equals("state")) {
                reads.incrementAndGet();began.countDown();
                if(hang)release.await(2,TimeUnit.SECONDS);
                return state;
            }
            if (kind.equals("prepare"))prepares.incrementAndGet();
            if (kind.equals("send"))writes.incrementAndGet();
            if (kind.equals("frame")||kind.equals("still"))photos.incrementAndGet();
            if(lose)throw new IOException("reply lost");
            return OK;
        }
    }
    static void test() throws Exception {
        Channel a=new Channel(), b=new Channel();
        Routes r=new Routes(a,b,()->{},150,60);
        require(!reply(r,WRITE).optBoolean("ok"),"no action before state");
        via(r,"tailscale");
        require(b.reads.get()==0,"no cloud on healthy network");
        require(reply(r,PREPARE).optBoolean("ok")&&a.prepares.get()==1,"prepare on direct");
        require(!reply(r,WRITE.replace(ID,"stale")).optBoolean("ok"),"old revision blocked");
        a.lose=true;
        require(reply(r,WRITE).optString("error").equals("unconfirmed"),"no retry after lost reply");
        require(!reply(r,WRITE).optBoolean("ok") && a.writes.get()==1 && b.writes.get()==0,"single attempt");
        a.state=fail("unreachable");
        via(r,"relay");
        require(reply(r,"{\"call\":\"frame\"}").optBoolean("ok") && b.photos.get()==1 && a.photos.get()==0,"camera on selected path");
        require(reply(r,PREPARE).optBoolean("ok")&&b.prepares.get()==1,"prepare on relay");
        b.lose=true;
        require(reply(r,WRITE).optString("error").equals("unconfirmed") && b.writes.get()==1 && a.writes.get()==1,"never repeat on direct");
        b.lose=false;
        a.lose=false;a.state=UP;
        Thread.sleep(75); via(r,"relay");Thread.sleep(30);via(r,"tailscale");
        require(reply(r,WRITE).optBoolean("ok") && a.writes.get()==2 && b.writes.get()==1,"switchback");
        r.close();
        require(!reply(r,WRITE).optBoolean("ok"),"suspended action blocked");
        via(r,"tailscale");
        for(String code:new String[]{"policy","auth","approval","provision","abi","invalid","busy","offline","locked"}){
            int n=b.reads.get();
            a.state=fail(code);
            require(code.equals(reply(r,STATE).optString("error")) && b.reads.get()==n,"no fallback on "+code);
            require(!reply(r,WRITE).optBoolean("ok"),"blocked on "+code);
            a.state=UP;via(r,"tailscale");
        }
        a.state=fail("network"); via(r,"relay");
        a.state=fail("policy"); Thread.sleep(80);
        reply(r,STATE);Thread.sleep(40);
        require(!reply(r,WRITE).optBoolean("ok") && b.writes.get()==1,"background denial");
        r.close();
        Channel c=new Channel(),d=new Channel();c.hang=true;
        Routes slow=new Routes(c,d,()->{},120,35);
        long start=System.nanoTime(); via(slow,"relay");
        require(System.nanoTime()-start<TimeUnit.MILLISECONDS.toNanos(650),"slow primary bounded");
        c.release.countDown();Thread.sleep(40);via(slow,"tailscale");
        c.state=fail("peer");via(slow,"relay");
        d.state=fail("timeout");require(!reply(slow,STATE).optBoolean("ok"),"both paths down");
        require(!reply(slow,WRITE).optBoolean("ok")&&c.writes.get()+d.writes.get()==0,"no offline queue");
        slow.close();
        Channel e=new Channel(),f=new Channel();e.hang=true;
        Routes hidden=new Routes(e,f,()->{},1100,100);
        CompletableFuture<byte[]> before=CompletableFuture.supplyAsync(()->hidden.request(STATE));
        require(e.began.await(1,TimeUnit.SECONDS),"started old session");
        hidden.close();e.release.countDown();
        require(!new JSONObject(new String(before.get(1,TimeUnit.SECONDS),StandardCharsets.UTF_8)).optBoolean("ok"),"stale foreground reply");
        require(!reply(hidden,WRITE).optBoolean("ok") && f.reads.get()==0,"no resumed writes");
        System.out.println("PASS authenticated routing, fallback, switchback, time budget, offline lock, foreground, single-attempt writes and policy rejection");
    }
    public static void main(String[] args) {
        try {test(); System.exit(0);}
        catch(Throwable t){t.printStackTrace();System.exit(1);}
    }
}
