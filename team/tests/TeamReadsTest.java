package com.wolf359.lcarsrelay;

import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

public class TeamReadsTest {
    static void check(boolean v){if(!v) throw new AssertionError();}
    public static void main(String[] args) throws Exception {
        TeamReads q=new TeamReads();
        byte[] scope=ChamberWire.random(32);
        AtomicInteger issued=new AtomicInteger();
        Callable<byte[]> read=()->new byte[]{(byte)issued.incrementAndGet()};
        ExecutorService workers=Executors.newFixedThreadPool(14);
        try {
            CountDownLatch entered=new CountDownLatch(12), go=new CountDownLatch(1);
            List<Future<byte[]>> clients=new ArrayList<>();
            Callable<byte[]> pending=()->{
                byte[] answer=read.call();
                if(!go.await(2,TimeUnit.SECONDS))throw new TimeoutException();
                return answer;
            };
            for(int i=0;i<12;i++) clients.add(workers.submit(()->{entered.countDown();return q.get(scope,pending);}));
            check(entered.await(2,TimeUnit.SECONDS));
            go.countDown();
            for(Future<byte[]> c:clients)check(c.get()[0]==1);
            q.invalidate();
            check(q.get(scope,read)[0]==2);
            check(q.get(ChamberWire.random(32),read)[0]==3);
            Thread.sleep(200);
            check(q.get(scope,read)[0]==4);
            Thread.sleep(200);
            check(q.get(scope,read)[0]==5);
            q.invalidate();
            try {q.get(scope,()->{throw new IllegalStateException();}); throw new AssertionError();}
            catch(IllegalStateException expected){}
            check(q.get(scope,read)[0]==6);
            CountDownLatch waiting=new CountDownLatch(1), release=new CountDownLatch(1);
            q.invalidate();
            Future<byte[]> old=workers.submit(()->q.get(scope,()->{byte[] a=read.call();waiting.countDown();release.await();return a;}));
            check(waiting.await(2,TimeUnit.SECONDS));
            q.invalidate();
            check(q.get(scope,read)[0]==8);
            release.countDown();
            check(old.get()[0]==7);
            check(q.get(scope,read)[0]==8);
            System.out.println("PASS 12 concurrent reads coalesced, isolated scope, TTL, invalidation, failed read and stale in-flight reply");
        } finally {workers.shutdownNow();}
    }
}
