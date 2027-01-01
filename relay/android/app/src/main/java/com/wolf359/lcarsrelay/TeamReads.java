package com.wolf359.lcarsrelay;

import java.security.MessageDigest;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/** Coalesce a short burst of identical reads from the same provisioned host.
 * Never used to authorize a command. Only already redacted state is shared. */
final class TeamReads {
    private static final class Read {
        final byte[] scope;
        final long started=System.nanoTime();
        final CompletableFuture<byte[]> answer=new CompletableFuture<>();
        Read(byte[] key) {scope=key.clone();}
    }
    private Read current;
    synchronized void invalidate() {current=null;}
    private synchronized void discard(Read expired) {if(current==expired)current=null;}
    byte[] get(byte[] scope,Callable<byte[]> read) throws Exception {
        Read call;
        boolean first;
        synchronized(this) {
            first=current==null || !MessageDigest.isEqual(scope,current.scope) ||
                (current.answer.isDone() && System.nanoTime()-current.started>TimeUnit.MILLISECONDS.toNanos(160));
            if(first)current=new Read(scope);
            call=current;
        }
        if(first) {
            try {call.answer.complete(read.call());}
            catch(Exception e){discard(call);call.answer.completeExceptionally(e);throw e;}
        }
        return call.answer.get(4200,TimeUnit.MILLISECONDS);
    }
}
