package com.wolf359.lcarsrelay;

public final class UplinkRecoveryTest {
    static void require(boolean v) { if(!v)throw new AssertionError(); }
    public static void main(String[] args) {
        UplinkRecovery retry=new UplinkRecovery();
        require(!retry.accelerate(0));
        for (int n:new int[]{2,4,8,16,20,20,20,20,20,20})require(retry.failed(0,true,120000,null)==n);
        require(retry.accelerate(121000));
        require(!retry.accelerate(121001));
        retry.connected();
        require(retry.failures()==0&&!retry.blocked()&&!retry.accelerate(200000));
        require(retry.failed(503,true,210000,"73")==73);
        require(!retry.accelerate(220000));
        require(retry.failed(429,true,290000,null)>=60);
        require(!retry.accelerate(291000));
        retry.connected();
        require(retry.failed(502,true,360000,null)==2);
        for(int code:new int[]{301,302,307,308,401,403,409}){
            UplinkRecovery r=new UplinkRecovery();
            require(r.failed(code,true,1000,null)==UplinkRecovery.DIRECT_ONLY);
            require(r.blocked()&&!r.accelerate(1001));
            r.connected();
            require(r.blocked()&&!r.accelerate(100000));
            require(r.failed(0,true,100003,null)==UplinkRecovery.DIRECT_ONLY);
            require(new UplinkRecovery().failed(code,false,1000,null)==UplinkRecovery.STOP);
        }
        require(!UplinkRecovery.stale(25000,0)&&UplinkRecovery.stale(36000,0));
        require(!UplinkRecovery.stale(36000,33000));
        System.out.println("PASS G7 publisher transport backoff, network recovery, idle heartbeat, independent direct gate and terminal auth / throttling");
    }
}
