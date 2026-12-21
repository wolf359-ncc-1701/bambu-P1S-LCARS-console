package com.wolf359.lcarsrelay;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.text.InputType;
import android.util.TypedValue;
import android.view.*;
import android.widget.*;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONObject;

public final class Setup extends Activity {
    private static final int PICK=67, INK=0xff05080e, BLUE=0xff67cdf4, ORANGE=0xffff9976, GREY=0xffb0bfde;
    private TextView status;
    private EditText ip,code,host,key;
    private Button start,off;
    private CheckBox proxy;
    private String trustedIP="",trustedPin="",trustedHost="";
    private boolean checking;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() {
        public void run(){
            String text = checking ? "正在核对打印机证书" : Uplink.state;
            if (!text.contentEquals(status.getText())) status.setText(text);
            proxy.setEnabled(!checking && !Uplink.running);
            status.setTextColor(Uplink.running ? BLUE : ORANGE);
            start.setEnabled(!checking && !Uplink.running);
            off.setEnabled(Uplink.running);
            for(EditText e : new EditText[]{ip,code,host,key}) e.setEnabled(!Uplink.running && !checking);
            main.postDelayed(this,500);
        }
    };
    private int px(int dp) { return Math.round(dp*getResources().getDisplayMetrics().density); }
    private LinearLayout column;
    private TextView label(String text, int size, int color) {
        TextView view = new TextView(this);
        view.setTextColor(color);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP,size);
        view.setText(text);
        view.setPadding(0,px(5),0,px(5));
        column.addView(view);
        return view;
    }
    private EditText field(String text, String hint, boolean secret) {
        label(text,14,GREY);
        EditText v = new EditText(this);
        v.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS |
                (secret?InputType.TYPE_TEXT_VARIATION_PASSWORD:InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD));
        v.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        v.setSaveEnabled(false);
        v.setTextColor(Color.WHITE);
        v.setTextSize(16);
        v.setHint(hint);
        v.setHintTextColor(0xff8293b5);
        v.setSingleLine(true);
        v.setMinHeight(px(48));
        v.setBackgroundColor(0xff152134);
        v.setPadding(px(12),0,px(12),0);
        column.addView(v);
        return v;
    }
    private Button button(String label,int tone,View.OnClickListener action) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextColor(INK);
        b.setTextSize(15);
        b.setOnClickListener(action);
        GradientDrawable shape=new GradientDrawable();
        shape.setColor(tone);
        shape.setCornerRadii(new float[]{0,0,px(26),px(26),px(26),px(26),0,0});
        b.setBackground(shape);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,px(48));
        lp.topMargin=px(9);
        column.addView(b,lp);
        return b;
    }
    @Override protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView view=new ScrollView(this);
        view.setBackgroundColor(INK);
        if (Build.VERSION.SDK_INT >= 35) {
            view.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
                return insets;
            });
        }
        column=new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setPadding(px(24),px(14),px(24),px(32));
        view.addView(column);
        setContentView(view);
        label("P1S   /   G7   •   CAMERA",23,ORANGE);
        status=label("未启动",19,BLUE);
        label("转发打印仓画面，并按需转发已配对 iPhone 的加密仓温控制。有人查看时连接打印机，停止查看约 12 秒后断开取帧。中继服务需保持运行。",14,GREY);
        ip=field("01   打印机局域网 IPv4","192.168.1.100",false);
        code=field("02   打印机访问码","8 位 LAN 访问码",true);
        host=field("03   中继地址","https://…workers.dev",false);
        key=field("04   发布密钥","PUBLISH_TOKEN · 64 位",true);
        proxy=new CheckBox(this);
        proxy.setText("仅中继连接使用本机 HTTP 代理 · 127.0.0.1:7897");
        proxy.setTextColor(BLUE);
        proxy.setMinHeight(px(46));
        column.addView(proxy);
        button("从文件导入中继地址和发布密钥",GREY,v->{
            if (Uplink.running || checking) { toast("请先停止转发"); return; }
            Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            startActivityForResult(pick,PICK);
        });
        start=button("核对并启动",BLUE,v->check());
        off=button("停止转发",ORANGE,v->stopService(new Intent(this,Uplink.class)));
        button("清除本机配置",GREY,v->new AlertDialog.Builder(this)
                .setTitle("停止并清除地址、访问码和证书记录？")
                .setNegativeButton("取消",null).setPositiveButton("清除",(d,i)->{
                    if(checking)return;
                    stopService(new Intent(this,Uplink.class));
                    try {
                        Settings.forget(this);
                    proxy.setChecked(false);
                        for(EditText e : new EditText[]{ip,code,host,key}) e.setText("");
                        trustedIP=trustedPin=trustedHost="";
                        Uplink.state="已清除";
                    } catch(Exception e){toast("清除失败，请从系统设置清除应用数据");}
                }).show());
        label("首次配对请在可信局域网核对证书指纹。打印机访问码仅发往已确认的打印机。关闭本应用前，可从通知栏停止转发。",13,GREY);
        try {
            Settings old=Settings.read(this);
            if(old!=null){
                proxy.setChecked(old.useProxy);
                trustedIP=old.ip;trustedPin=old.pin;trustedHost=old.origin;
                ip.setText(old.ip);code.setText(old.code);host.setText(old.origin);key.setText(old.token);
            }
        } catch(Exception e){toast("无法读取已保存配置，请清除后重新填写");}
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},42);
        }
    }
    private void toast(String text) { Toast.makeText(this,text,Toast.LENGTH_LONG).show(); }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request!=PICK || result!=RESULT_OK || data==null || data.getData()==null || Uplink.running || checking) return;
        try(InputStream input=getContentResolver().openInputStream(data.getData())){
            byte[] buf=new byte[2049];
            int n=0,len;
            while(n<buf.length && (len=input.read(buf,n,buf.length-n))>0)n+=len;
            if(n==buf.length)throw new IllegalArgumentException();
            JSONObject cfg=new JSONObject(new String(buf,0,n,StandardCharsets.UTF_8));
            String link=cfg.getString("origin"),token=cfg.getString("PUBLISH_TOKEN");
            if(!Camera.valid("192.168.0.1","01234567",link,token) || cfg.length()!=2 || cfg.has("VIEW_TOKEN"))throw new IllegalArgumentException();
            host.setText(link);key.setText(token);
            toast("已导入，请核对 HTTPS 域名");
        } catch(Exception e){toast("请选择部署工具生成的 g7.json");}
    }
    private String value(EditText e){return e.getText().toString().trim();}
    private void check(){
        if(checking||Uplink.running)return;
        String p=value(ip), pass=value(code), root=value(host).toLowerCase(Locale.US).replaceFirst("/$",""), token=value(key);
        if(!Camera.local(p)){toast("请填打印机的局域网 IPv4 地址");return;}
        if(!pass.matches("[a-zA-Z0-9]{8}")){toast("访问码需要 8 位字母或数字");return;}
        if(!Camera.valid(p,pass,root,token)){toast("请核对 HTTPS 根域名和 64 位发布密钥");return;}
        checking=true;
        new Thread(()->{
            try{
                String pin=Camera.probe(p);
                runOnUiThread(()->{
                    checking=false;
                    if(isFinishing()||isDestroyed())return;
                    boolean samePrinter=p.equals(trustedIP)&&pin.equals(trustedPin);
                    if(samePrinter&&root.equals(trustedHost)){begin(p,pass,root,token,pin);return;}
                    String title=trustedPin.isEmpty()?"首次连接 · 核对打印机":samePrinter?"中继域名已变更":"打印机或证书已变更";
                    String body=p+"  ·  TLS 6000\nSHA-256\n"+pin.replaceAll("(.{16})","$1\n")
                          +"\n请在可信局域网核对指纹。未确认前不会发送访问码。\n\n转发目标\n"+root;
                    new AlertDialog.Builder(this).setTitle(title).setMessage(body)
                        .setNegativeButton("取消",null).setPositiveButton("信任并启动",(d,i)->begin(p,pass,root,token,pin)).show();
                });
            } catch (Exception e) {
                runOnUiThread(()->{checking=false;Uplink.state="无法读取打印机证书 · 检查局域网 IP 与相机占用";});
            }
        },"LCARS camera probe").start();
    }
    private void begin(String ip,String pass,String root,String token,String pin){
        if(Uplink.running)return;
        try{
            new Settings(ip,pass,root,token,pin,proxy.isChecked()).save(this);
            trustedIP=ip;trustedPin=pin;trustedHost=root;
            startForegroundService(new Intent(this,Uplink.class));
        }catch(Exception e){toast("启动失败，请检查应用权限和密钥存储");}
    }
    @Override protected void onResume(){super.onResume();main.removeCallbacks(tick);main.post(tick);}
    @Override protected void onPause(){main.removeCallbacks(tick);super.onPause();}
}
