package com.shreyashborikar.safelink.admin;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.media.AudioManager;
import android.media.ToneGenerator;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import org.json.*;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private static final String API = "https://safelinkoneandonly-sree.onrender.com";
    private static final String WEB = "https://safelink-web-seven.vercel.app/";
    private static final int BG = 0xff070913, SURFACE = 0xff0e1322, LINE = 0xff29334b, WHITE = 0xfff8fafc,
        MUTED = 0xff94a3b8, CYAN = 0xff8ab4ff, GREEN = 0xff10b981, RED = 0xffff7886, AMBER = 0xfff59e0b;
    private static final int PRIMARY = 0xffef173d;
    private static final String[] TABS = {"Dashboard", "Live Alerts", "Complaints", "Users", "Call Logs", "Send Alert", "User Map", "Analytics", "Geofences"};
    private static final String[] PATHS = {"/api/admin/stats", "/api/admin/alerts", "/api/admin/complaints", "/api/admin/users", "/api/admin/call-logs", "/api/broadcast", "/api/admin/locations", "/api/admin/stats", "/api/geofence/zones"};
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String token = "", name = "";
    private int tab = 0, generation = 0;
    private boolean busy = false, visible = false, destroyed = false;
    private LinearLayout root, body, nav;
    private TextView status, pageTitle;
    private EditText search;
    private String filter = "";
    private Object lastData;
    private JSONArray lastLocations = new JSONArray();
    private JSONArray recentIncidents = new JSONArray(), mapZones=new JSONArray(), density=new JSONArray();
    private final OkHttpClient socketClient=new OkHttpClient.Builder().pingInterval(25,TimeUnit.SECONDS).build();
    private WebSocket socket;
    private TextView liveStatus, alarmBanner, activeBadge;
    private final ExecutorService alertWorker=Executors.newSingleThreadExecutor();
    private boolean alertBusy=false, alertBaseline=false;
    private int sessionEpoch=0;
    private String draftTitle="",draftMessage="",draftArea="";
    private int draftSeverity=1;
    private void refreshAlertBadge(){
        if(!visible||destroyed||token.isEmpty()||alertBusy)return;
        alertBusy=true;final String auth=token;final int epoch=sessionEpoch;
        alertWorker.execute(()->{try{
            Object result=request("/api/admin/alerts","GET",null,auth);
            if(!(result instanceof JSONArray))throw new IOException("Invalid alert response");
            JSONArray items=(JSONArray)result;
            main(()->{if(epoch!=sessionEpoch)return;alertBusy=false;int count=0;boolean newSOS=false;
                for(int i=0;i<items.length();i++){JSONObject item=items.optJSONObject(i);if(item==null||!"active".equals(item.optString("status")))continue;count++;String id=item.optString("id");if(!id.isEmpty()&&notified.add(id)&&alertBaseline)newSOS=true;}
                alertBaseline=true;if(activeBadge!=null){activeBadge.setText(count+" ACTIVE SOS · View alerts");activeBadge.setTextColor(count>0?RED:GREEN);}
                if(newSOS&&visible)showAlarm();
            });
        }catch(Exception e){main(()->{if(epoch!=sessionEpoch)return;alertBusy=false;if(activeBadge!=null){activeBadge.setText("SOS count unavailable · tap to retry");activeBadge.setTextColor(MUTED);}});}});
    }
    private void clearDraft(){draftTitle="";draftMessage="";draftArea="";draftSeverity=1;}
    private interface DraftChange {void changed(String value);}
    private void watchDraft(EditText field,DraftChange cb){field.addTextChangedListener(new android.text.TextWatcher(){
        public void beforeTextChanged(CharSequence s,int start,int count,int after){}
        public void onTextChanged(CharSequence s,int start,int before,int count){cb.changed(s.toString());}
        public void afterTextChanged(android.text.Editable e){}
    });}
    private static boolean joinedThisWeek(String value){
        for(String pattern:new String[]{"yyyy-MM-dd'T'HH:mm:ss.SSSXXX","yyyy-MM-dd'T'HH:mm:ssXXX","yyyy-MM-dd"}){
            try{java.text.SimpleDateFormat fmt=new java.text.SimpleDateFormat(pattern,Locale.US);fmt.setTimeZone(TimeZone.getTimeZone("UTC"));fmt.setLenient(false);java.text.ParsePosition pos=new java.text.ParsePosition(0);Date date=fmt.parse(value,pos);if(date==null||pos.getIndex()!=value.length())continue;long age=System.currentTimeMillis()-date.getTime();return age>=0&&age<7L*86400000L;}catch(Exception ignored){}
        }return false;
    }
    private String stateFilter="all";
    private boolean streamReady=false, mapEnabled=false, pickZone=false, mutation=false;
    private OperationsMap operationsMap;
    private final Set<String> notified=new LinkedHashSet<>();
    private final Runnable reconnect=()->connectStream();
    private final Runnable hideAlarm=()->{if(alarmBanner!=null)alarmBanner.setVisibility(View.GONE);};
    private void streamLabel(){if(liveStatus!=null)liveStatus.setText(streamReady?"Live connection authenticated":"Live feed offline · polling fallback");}
    private void stopStream(){handler.removeCallbacks(reconnect);WebSocket old=socket;socket=null;streamReady=false;if(old!=null)old.cancel();streamLabel();}
    private void connectStream(){
        if(!visible||destroyed||token.isEmpty()||socket!=null)return;
        final String auth=token;
        socket=socketClient.newWebSocket(new Request.Builder().url(API.replaceFirst("^https","wss")).build(),new WebSocketListener(){
            @Override public void onOpen(WebSocket ws,Response response){ws.send(new JSONObject(java.util.Collections.singletonMap("type","auth")).toString().replace("}",",\"token\":"+JSONObject.quote(auth)+"}"));}
            @Override public void onMessage(WebSocket ws,String text){main(()->{if(socket!=ws||!auth.equals(token)||!visible)return;try{
                JSONObject msg=new JSONObject(text);String type=msg.optString("type");JSONObject p=msg.optJSONObject("payload");
                if("connected".equals(type)){streamReady=true;streamLabel();refreshAlertBadge();return;}
                if(!streamReady)return;
                if("SOS_ALERT".equals(type)&&p!=null){String id=p.optString("id");if(!id.isEmpty()&&notified.add(id)){showAlarm();}}
                if(Arrays.asList("SOS_ALERT","ALERT_RESOLVED","ALERT_ACKNOWLEDGED").contains(type))refreshAlertBadge();
                if(Arrays.asList("SOS_ALERT","LOCATION_UPDATE","NEW_COMPLAINT","EMERGENCY_CALL","GOV_ALERT","ALERT_ACKNOWLEDGED","ALERT_RESOLVED","COMPLAINT_UPDATED").contains(type)&&!busy&&tab!=5&&tab!=8)reload(false);
            }catch(Exception ignored){}});}
            @Override public void onFailure(WebSocket ws,Throwable t,Response r){main(()->lost(ws));}
            @Override public void onClosed(WebSocket ws,int code,String reason){main(()->lost(ws));}
        });
    }
    private void lost(WebSocket ws){if(socket!=ws)return;socket=null;streamReady=false;streamLabel();if(visible&&!token.isEmpty()){handler.removeCallbacks(reconnect);handler.postDelayed(reconnect,7000);}}
    private void showAlarm(){if(alarmBanner!=null){alarmBanner.setVisibility(View.VISIBLE);handler.removeCallbacks(hideAlarm);handler.postDelayed(hideAlarm,10000);}
        try{ToneGenerator tone=new ToneGenerator(AudioManager.STREAM_NOTIFICATION,70);tone.startTone(ToneGenerator.TONE_PROP_BEEP2,500);handler.postDelayed(tone::release,650);}catch(Exception ignored){}
    }

    private final Runnable polling = new Runnable() {
        @Override public void run() {
            if (!visible || destroyed) return;
            if (!token.isEmpty()) { refreshAlertBadge(); if(tab != 5 && tab != 8 && !busy) reload(false); }
            handler.postDelayed(this, 15000);
        }
    };
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        // No Expo, React Native, WebView, third-party native modules or SDK initialization.
        // The login screen is rendered immediately; all networking runs off the UI thread.
        showWelcome();
    }
    @Override protected void onResume() {
        super.onResume();
        visible = true;
        handler.removeCallbacks(polling);
        if (!token.isEmpty()) {connectStream(); refreshAlertBadge(); if(tab!=5&&tab!=8)reload(false);}
        handler.postDelayed(polling, 15000);
    }
    @Override protected void onPause() { visible = false; stopStream(); handler.removeCallbacks(polling); super.onPause(); }
    @Override protected void onDestroy() { destroyed = true; stopStream(); handler.removeCallbacksAndMessages(null); socketClient.dispatcher().executorService().shutdown(); socketClient.connectionPool().evictAll(); worker.shutdownNow(); alertWorker.shutdownNow(); super.onDestroy(); }
    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private GradientDrawable rounded(int fill, int border, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill); d.setCornerRadius(dp(radius));
        if (border != 0) d.setStroke(dp(1), border);
        return d;
    }
    private LinearLayout column() { LinearLayout v = new LinearLayout(this); v.setOrientation(LinearLayout.VERTICAL); return v; }
    private LinearLayout row() { LinearLayout v = new LinearLayout(this); v.setOrientation(LinearLayout.HORIZONTAL); v.setGravity(Gravity.CENTER_VERTICAL); return v; }
    private void padding(View v, int x, int y) { v.setPadding(dp(x),dp(y),dp(x),dp(y)); }
    private TextView text(String value, int size, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(value); t.setTextSize(size); t.setTextColor(color);
        t.setTypeface(Typeface.create("sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        t.setLineSpacing(dp(2),1f); t.setGravity(Gravity.START);
        return t;
    }
    private void add(LinearLayout p, View v, int top) {
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(-1,-2); l.topMargin=dp(top); p.addView(v,l);
    }
    private void line(LinearLayout p, String value, int size, int color, boolean bold, int top) { add(p,text(value,size,color,bold),top); }
    private LinearLayout card(LinearLayout parent) {
        LinearLayout c=column(); c.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xff161c30,SURFACE})); c.getBackground().setTintList(null); ((GradientDrawable)c.getBackground()).setCornerRadius(dp(20)); ((GradientDrawable)c.getBackground()).setStroke(dp(1),LINE); padding(c,17,16); add(parent,c,12); return c;
    }
    private Button button(String title, boolean primary, View.OnClickListener action) {
        Button b=new Button(this); b.setText(title); b.setAllCaps(false); b.setTextSize(14); b.setTextColor(primary?WHITE:CYAN);
        b.setTypeface(Typeface.DEFAULT,Typeface.BOLD); b.setMinHeight(dp(48)); b.setMinimumHeight(dp(48)); padding(b,13,10);
        GradientDrawable bg=primary?new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{0xffff4458,0xffb4142b}):rounded(SURFACE,LINE,14);bg.setCornerRadius(dp(14));b.setBackground(new android.graphics.drawable.RippleDrawable(ColorStateList.valueOf(0x22ffffff),bg,null)); b.setOnClickListener(action); return b;
    }
    private EditText field(LinearLayout p, String label, String hint, int kind) {
        line(p,label,11,MUTED,true,14);
        EditText e=new EditText(this); e.setTextColor(WHITE); e.setHintTextColor(MUTED); e.setHint(hint); e.setTextSize(15);
        e.setInputType(kind); e.setSingleLine((kind & InputType.TYPE_TEXT_FLAG_MULTI_LINE)==0);
        e.setSaveEnabled(false); e.setBackground(rounded(BG,LINE,12)); padding(e,13,12); add(p,e,6); return e;
    }
    private ScrollView scroll(LinearLayout content) {
        ScrollView s=new ScrollView(this); s.setFillViewport(true); s.setClipToPadding(false); s.addView(content,new ScrollView.LayoutParams(-1,-2)); return s;
    }
    private void base() { root=column(); root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xff1a223f,BG,BG})); root.setFitsSystemWindows(true); setContentView(root); }
    private void openWeb() { openUrl(WEB); }
    private void openUrl(String url) { try { startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url))); } catch (Exception e) { toast("No compatible browser available."); } }
    private void toast(String value) { Toast.makeText(this,value,Toast.LENGTH_LONG).show(); }

    private void showWelcome() {
        base(); LinearLayout c=column(); padding(c,25,35); c.setGravity(Gravity.CENTER);
        c.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{BG,0xff15162e,0xff331326,BG}));
        root.addView(c,new LinearLayout.LayoutParams(-1,0,1));
        ImageView logo=new ImageView(this); logo.setImageResource(R.drawable.safelink_logo); logo.setScaleType(ImageView.ScaleType.FIT_CENTER); c.addView(logo,new LinearLayout.LayoutParams(dp(130),dp(130)));
        TextView title=text("SafeLink",43,WHITE,true); title.setGravity(Gravity.CENTER); add(c,title,14);
        TextView admin=text("Admin",25,RED,true); admin.setGravity(Gravity.CENTER); add(c,admin,2);
        TextView subtitle=text("Emergency Operations\n& Response Console",16,WHITE,false); subtitle.setGravity(Gravity.CENTER); add(c,subtitle,18);
        View spacer=new View(this); c.addView(spacer,new LinearLayout.LayoutParams(1,0,1));
        add(c,button("Admin Login  →",true,v->showLogin(0)),14);
        TextView note=text("Authorized administrators only",12,MUTED,false);note.setGravity(Gravity.CENTER);add(c,note,12);
    }
    private void showLogin(int mode) {
        stopStream(); sessionEpoch++; alertBusy=false;alertBaseline=false;activeBadge=null;clearDraft();notified.clear(); mutation=false; mapEnabled=false; pickZone=false; operationsMap=null; generation++; token=""; name=""; busy=false; lastData=null; lastLocations=new JSONArray();
        base();
        LinearLayout c=column(); padding(c,22,26); root.addView(scroll(c),new LinearLayout.LayoutParams(-1,0,1));
        ImageView logo=new ImageView(this); logo.setImageResource(R.drawable.safelink_logo); logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        LinearLayout.LayoutParams icon=new LinearLayout.LayoutParams(dp(76),dp(76)); c.addView(logo,icon);
        line(c,"SAFELINK  /  COMMAND CENTER",12,CYAN,true,16);
        line(c,"SafeLink Admin",35,WHITE,true,8);
        line(c,"Your network. One command center.",19,MUTED,false,4);
        line(c,"Review incoming SOS, track shared locations and coordinate citizen reports.",14,MUTED,false,12);
        LinearLayout form=card(c);
        line(form,mode==0?"Administrator sign in":mode==1?"Activate existing account":"Create administrator account",20,WHITE,true,0);
        EditText full=mode==2?field(form,"FULL NAME","Your name",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_CAP_WORDS):null;
        EditText email=field(form,"EMAIL","admin@example.com",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        EditText password=field(form,"PASSWORD","Your password",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        CheckBox show=new CheckBox(this); show.setText("Show password"); show.setTextColor(MUTED); show.setButtonTintList(ColorStateList.valueOf(CYAN)); add(form,show,4);
        show.setOnCheckedChangeListener((b,checked)->{password.setInputType(InputType.TYPE_CLASS_TEXT|(checked?InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD:InputType.TYPE_TEXT_VARIATION_PASSWORD)); password.setSelection(password.length());});
        EditText key=mode==0?null:field(form,"PRIVATE ADMIN SETUP KEY","Configured in Render",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        if(mode!=0) line(form,"Admin setup is authorized by the backend. Never share your setup key.",12,MUTED,false,8);
        TextView feedback=text("",13,AMBER,false); add(form,feedback,10);
        Button submit=button(mode==0?"Sign in securely":mode==1?"Activate administrator":"Create admin account",true,null); add(form,submit,10);
        final int gen=generation;
        submit.setOnClickListener(v->{
            if(busy)return;
            String em=email.getText().toString().trim(), pw=password.getText().toString();
            if(!em.contains("@")||pw.isEmpty()){feedback.setText("Enter your email and password.");return;}
            String k=key==null?"":key.getText().toString(), n=full==null?"":full.getText().toString().trim();
            if(mode!=0&&(k.isEmpty()||(mode==2&&(n.isEmpty()||pw.length()<6)))){feedback.setText("Enter the private setup key and all required details.");return;}
            busy=true; submit.setEnabled(false); feedback.setText("Connecting securely… Free hosting may need time to wake up.");
            worker.execute(()->{
                try {
                    JSONObject payload=new JSONObject().put("email",em).put("password",pw);
                    if(mode!=0)payload.put("adminSetupKey",k);
                    if(mode==2)payload.put("name",n).put("role","admin");
                    JSONObject result=(JSONObject)request(mode==0?"/api/auth/login":mode==1?"/api/auth/upgrade":"/api/auth/register","POST",payload,"");
                    String auth=result.optString("token"), who=result.optString("name","Administrator");
                    if(!"admin".equals(result.optString("role"))||auth.isEmpty())throw new ApiFailure(403,"Administrator access is required. Activate an authorized account first.");
                    main(()->{if(gen!=generation)return; busy=false; token=auth; name=who; password.setText(""); if(key!=null)key.setText(""); showConsole();});
                } catch(Exception error) { main(()->{if(gen!=generation)return; busy=false; submit.setEnabled(true); feedback.setText(message(error));}); }
            });
        });
        if(mode==0) {
            add(form,button("First time? Activate existing account",false,v->showLogin(1)),10);
            add(form,button("Create new admin account",false,v->showLogin(2)),8);
        } else add(form,button("Back to administrator sign in",false,v->showLogin(0)),10);
        add(c,button("Check server connection",false,v->checkHealth(feedback,gen)),12);
        add(c,button("Open web admin portal",false,v->openWeb()),8);
        line(c,"SAFELINK ADMIN • VERSION 2.6.0\nIndependent safety platform. Not connected to official emergency dispatch.",12,MUTED,false,22);
    }
    private void checkHealth(TextView feedback,int gen) {
        if(busy)return; busy=true; feedback.setText("Checking SafeLink server…");
        worker.execute(()->{
            String message;
            try { JSONObject j=(JSONObject)request("/health","GET",null,""); message="ok".equals(j.optString("status"))?"Server online. Administrator sign-in is available.":"Server is initializing. Retry shortly."; }
            catch(Exception e){message=message(e);}
            final String m=message; main(()->{if(gen==generation){busy=false;feedback.setText(m);}});
        });
    }
    private void showConsole() {
        generation++; busy=false; mutation=false; tab=7; filter=""; lastData=null;
        base();
        LinearLayout header=row(); padding(header,16,12);
        ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.safelink_logo);logo.setScaleType(ImageView.ScaleType.FIT_CENTER);LinearLayout.LayoutParams logoParams=new LinearLayout.LayoutParams(dp(42),dp(42));logoParams.rightMargin=dp(10);header.addView(logo,logoParams);
        LinearLayout brand=column(); line(brand,"Command Center",21,WHITE,true,0); line(brand,name.isEmpty()?"Administrator":name,12,MUTED,false,3);
        header.addView(brand,new LinearLayout.LayoutParams(0,-2,1));
        header.addView(button("Exit",false,v->confirm("Sign out?","Your session is held only in memory.",()->showLogin(0))),new LinearLayout.LayoutParams(dp(72),dp(45))); add(root,header,0);
        alarmBanner=text("NEW SOS ALERT · Open Live Alerts →",15,WHITE,true);padding(alarmBanner,15,14);alarmBanner.setBackground(rounded(PRIMARY,0,12));alarmBanner.setVisibility(View.GONE);alarmBanner.setOnClickListener(v->{alarmBanner.setVisibility(View.GONE);selectTab(1);});add(root,alarmBanner,0);
        activeBadge=text("Checking active SOS…",13,MUTED,true);padding(activeBadge,16,8);activeBadge.setOnClickListener(v->{selectTab(1);refreshAlertBadge();});add(root,activeBadge,0);
        LinearLayout inner=column(); padding(inner,16,12);
        pageTitle=text("Dashboard",21,WHITE,true); add(inner,pageTitle,0);
        status=text("Connecting to shared SafeLink API…",12,MUTED,false); add(inner,status,6); liveStatus=text("",12,CYAN,true);add(inner,liveStatus,6);streamLabel();
        add(inner,button("Refresh data",false,v->{reload(true);refreshAlertBadge();}),10);
        search=field(inner,"FILTER THIS SECTION","Search records",InputType.TYPE_CLASS_TEXT);
        search.addTextChangedListener(new android.text.TextWatcher(){
            public void beforeTextChanged(CharSequence s,int st,int c,int a){}
            public void onTextChanged(CharSequence s,int st,int b,int c){filter=s.toString().toLowerCase(Locale.ROOT);if(lastData!=null&&tab!=0&&tab!=5&&tab!=7)renderData();}
            public void afterTextChanged(android.text.Editable e){}
        });
        body=column(); add(inner,body,4); root.addView(scroll(inner),new LinearLayout.LayoutParams(-1,0,1));
        nav=column();padding(nav,6,4);nav.setBackgroundColor(SURFACE);add(root,nav,0);
        selectTab(7);connectStream();refreshAlertBadge();
    }
    private void selectTab(int index) {
        if(mutation){toast("Saving changes. Please retry after confirmation.");return;} generation++; busy=false; tab=index; filter=""; stateFilter="all";pickZone=false;operationsMap=null; lastData=null; lastLocations=new JSONArray(); search.setText(""); search.setVisibility(index==0||index==5||index==7||index==8||index==6?View.GONE:View.VISIBLE);
        pageTitle.setText(TABS[index]);pageTitle.setVisibility(index==0?View.GONE:View.VISIBLE); nav.removeAllViews();
        int[][] pages={{7,1,6},{2,3,8},{4,5,0}};for(int[] group:pages){LinearLayout r=row();for(int i:group){final int n=i;Button b=button(TABS[i],i==index,v->selectTab(n));b.setTextSize(12);padding(b,3,4);b.setContentDescription(TABS[i]+(i==index?", selected":""));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,dp(46),1);p.rightMargin=dp(3);r.addView(b,p);}add(nav,r,2);}
        body.removeAllViews(); line(body,"Loading secure admin data…",14,MUTED,false,14); reload(true);
    }
    private void reload(boolean manual) {
        if(busy||token.isEmpty()||destroyed)return;
        busy=true; final int gen=generation,index=tab; final String auth=token;
        if(manual)status.setText("Refreshing securely…");
        worker.execute(()->{
            try {
                Object data=request(PATHS[index],"GET",null,auth);
                if((index==0||index==7)&&!(data instanceof JSONObject))throw new IOException("Invalid statistics response");
                if(index!=0&&index!=7&&!(data instanceof JSONArray))throw new IOException("Invalid records response");
                JSONArray locations=new JSONArray(); String warning="";
                if(index==3){try{locations=(JSONArray)request("/api/admin/locations","GET",null,auth);}catch(ApiFailure e){if(e.code==401||e.code==403)throw e;warning=" · Location data unavailable";}catch(Exception e){warning=" · Location data unavailable";}}
                JSONArray incidents=new JSONArray();
                if(index==0){try{Object items=request("/api/admin/alerts","GET",null,auth);if(items instanceof JSONArray)incidents=(JSONArray)items;}catch(Exception e){warning+=" · Incidents unavailable";}}
                JSONArray zones=new JSONArray(),counts=new JSONArray();
                if(index==6){try{zones=(JSONArray)request("/api/geofence/zones","GET",null,auth);incidents=(JSONArray)request("/api/admin/alerts","GET",null,auth);}catch(ApiFailure e){if(e.code==401||e.code==403)throw e;warning+=" · Map overlay unavailable";}catch(Exception e){warning+=" · Map overlay unavailable";}}
                if(index==8){try{counts=(JSONArray)request("/api/admin/crowd-density","GET",null,auth);}catch(ApiFailure e){if(e.code==401||e.code==403)throw e;warning+=" · Zone counts unavailable";}catch(Exception e){warning+=" · Zone counts unavailable";}}
                final JSONArray zoneList=zones,zoneCounts=counts;final JSONArray incidentList=incidents; final JSONArray loc=locations; final String warn=warning;
                main(()->{if(gen!=generation)return;busy=false;lastData=data;lastLocations=loc;recentIncidents=incidentList;mapZones=zoneList;density=zoneCounts;status.setText("Updated "+java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(new Date())+warn);renderData();});
            } catch(Exception e){main(()->{if(gen!=generation)return;busy=false;if(e instanceof ApiFailure&&(((ApiFailure)e).code==401||((ApiFailure)e).code==403)){showLogin(0);toast("Administrator session expired or unauthorized.");return;}status.setText(message(e));if(lastData==null){body.removeAllViews();line(body,"Unable to load this section.",18,WHITE,true,10);line(body,"Retry when the internet and backend are available.",14,MUTED,false,8);add(body,button("Try again",true,v->reload(true)),12);}});}
        });
    }
    private void renderData() {
        if(lastData==null||body==null)return; body.removeAllViews();
        if(tab==0){overview((JSONObject)lastData);return;}
        if(tab==5){updates((JSONArray)lastData);return;}
        if(tab==7){analytics((JSONObject)lastData);return;}
        if(tab==6){mapPage((JSONArray)lastData);return;}
        if(tab==8){zonesPage((JSONArray)lastData);return;}
        JSONArray list=(JSONArray)lastData; int shown=0;
        if(tab==1||tab==2||tab==3||tab==4)recordSummary(list);
        for(int i=0;i<list.length();i++){
            JSONObject j=list.optJSONObject(i);if(j==null)continue;
            if(!filter.isEmpty()&&!j.toString().toLowerCase(Locale.ROOT).contains(filter))continue;
            if(!"all".equals(stateFilter)){JSONObject d=j.optJSONObject("distress");if("distress".equals(stateFilter)){if(d==null||!d.optBoolean("isDistress"))continue;}else if(!stateFilter.equals(tab==3?j.optString("role"):tab==4?j.optString("serviceType"):j.optString("status")))continue;}
            shown++;
            LinearLayout c=card(body);
            if(tab==1){
                String state=j.optString("status","unknown"); line(c,state.toUpperCase(Locale.ROOT)+"  /  "+j.optString("type","SOS"),12,"active".equals(state)?RED:GREEN,true,0);
                line(c,"Incident #"+j.optString("id"),19,WHITE,true,9);line(c,j.optString("message","SOS location alert"),15,WHITE,true,5);
                details(c,"Citizen",j.optString("uid")); details(c,"Time",j.optString("timestamp")); mapButton(c,j);
                if(!j.optString("acknowledgedAt").isEmpty()&&!"null".equals(j.optString("acknowledgedAt")))details(c,"Acknowledged",j.optString("acknowledgedAt"));
                if("active".equals(state)){
                    if(j.optString("acknowledgedAt").isEmpty()||"null".equals(j.optString("acknowledgedAt")))add(c,button("Acknowledge request",true,v->confirm("Acknowledge SOS?","The citizen will see that an administrator reviewed this request.",()->mutate("/api/sos/"+Uri.encode(j.optString("id"))+"/acknowledge","POST",new JSONObject()))),10);
                    add(c,button("Mark as resolved",false,v->confirm("Close this SOS request?","This records a status change only; no emergency service is contacted.",()->mutate("/api/sos/"+Uri.encode(j.optString("id"))+"/resolve","PATCH",new JSONObject()))),10);
                }
            }else if(tab==2){
                line(c,j.optString("category","General").toUpperCase(Locale.ROOT)+"  /  "+j.optString("status","open").replace('_',' '),12,AMBER,true,0);
                line(c,j.optString("text","No report text"),16,WHITE,true,8);details(c,"Citizen",j.optString("uid"));details(c,"Time",j.optString("createdAt"));
                JSONObject distress=j.optJSONObject("distress");if(distress!=null&&distress.optBoolean("isDistress")){line(c,"Distress keyword detected",12,RED,true,9);JSONArray words=distress.optJSONArray("matchedKeywords");if(words!=null)details(c,"Keywords",words.toString());}mapButton(c,j);
                if(!"resolved".equals(j.optString("status"))){if(!"in_progress".equals(j.optString("status")))add(c,button("Mark in progress",false,v->report(j,"in_progress")),10);add(c,button("Resolve report",true,v->report(j,"resolved")),8);}
            }else if(tab==3){
                line(c,j.optString("role","user").toUpperCase(Locale.ROOT),12,CYAN,true,0);line(c,j.optString("name","Unnamed account"),20,WHITE,true,7);details(c,"Email",j.optString("email"));details(c,"Phone",j.optString("phone"));details(c,"Joined",j.optString("createdAt"));details(c,"Account",j.optString("uid"));
                for(int k=0;k<lastLocations.length();k++){JSONObject loc=lastLocations.optJSONObject(k);if(loc!=null&&j.optString("uid").equals(loc.optString("uid"))){details(c,"Last update",loc.optString("updatedAt"));mapButton(c,loc);break;}}
            }else if(tab==6){
                line(c,"Last shared GPS position",16,WHITE,true,0);details(c,"Citizen",j.optString("uid"));details(c,"Last update",j.optString("updatedAt"));details(c,"Accuracy (m)",j.optString("accuracy"));mapButton(c,j);
            }else if(tab==4){
                line(c,j.optString("serviceType","Call attempt").toUpperCase(Locale.ROOT),12,CYAN,true,0);line(c,j.optString("stationName","Emergency service"),18,WHITE,true,7);details(c,"Number",j.optString("stationPhone"));if(j.optDouble("distance",0)>0)details(c,"Straight-line distance",String.format(Locale.US,"%.1f km",j.optDouble("distance")/1000));details(c,"Time",j.optString("timestamp"));details(c,"Citizen",j.optString("uid"));mapButton(c,j);
            }
        }
        if(shown==0){LinearLayout c=card(body);line(c,"No matching records",17,WHITE,true,0);line(c,"Records appear when submitted to the shared backend.",13,MUTED,false,8);}
        if(tab==6)line(body,"Locations are last uploaded positions, not proof a citizen is currently online. Open Google Maps for navigation.",12,MUTED,false,16);
        if(tab==4)line(body,"These are logged call attempts, not proof of a connected call or dispatch.",12,MUTED,false,16);
        disclaimer();
    }
    private void overview(JSONObject s){
        String[][] metrics={{"Active SOS","activeAlerts","⚠"},{"Total Reports","totalComplaints","▤"},{"Resolved SOS","resolvedAlerts","✓"},{"Registered accounts","totalUsers","◎"}};
        int[] fills={0xff301323,0xff0c2140,0xff0a2926,0xff2a2018}; int[] accents={0xffff6678,0xff3882f6,0xff10b981,0xfff59e0b};
        for(int i=0;i<metrics.length;i+=2){LinearLayout r=row();for(int k=i;k<i+2;k++){LinearLayout tile=column();tile.setBackground(rounded(fills[k],accents[k],16));padding(tile,14,14);line(tile,metrics[k][2],23,accents[k],true,0);line(tile,s.optString(metrics[k][1],"—"),30,WHITE,true,4);line(tile,metrics[k][0],13,WHITE,false,4);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-2,1);p.rightMargin=k==i?dp(9):0;r.addView(tile,p);}add(body,r,10);}
        line(body,"Live Incidents",20,WHITE,true,22);
        int shown=0;
        for(int i=0;i<recentIncidents.length()&&shown<5;i++){JSONObject j=recentIncidents.optJSONObject(i);if(j==null||!"active".equals(j.optString("status")))continue;shown++;LinearLayout c=card(body);c.setBackground(rounded(0xff101b2e,LINE,14));line(c,"⚠  SOS · High priority",14,RED,true,0);line(c,j.optString("message","Citizen assistance request"),15,WHITE,true,6);details(c,"Time",j.optString("timestamp"));c.setOnClickListener(v->selectTab(1));}
        if(shown==0)line(body,"No active incidents returned.",13,MUTED,false,10);
        add(body,button("View All Incidents  →",true,v->selectTab(1)),12);
        line(body,"Operations",19,WHITE,true,18);add(body,button("Review citizen reports",false,v->selectTab(2)),10);add(body,button("Live Tracking · shared locations",false,v->selectTab(6)),8);add(body,button("Analytics · last 7 days",false,v->selectTab(7)),8);add(body,button("Send announcement",false,v->selectTab(5)),8);add(body,button("Open web dashboard",false,v->openWeb()),8);disclaimer();
    }
    private void analytics(JSONObject stats){
        int totalAlerts=stats.optInt("totalAlerts",0);String rate=totalAlerts>0?Math.round(stats.optInt("resolvedAlerts")*100.0/totalAlerts)+"%":"—";
        metricGrid(new String[][]{{"Total alerts",stats.optString("totalAlerts","—")},{"Registered users",stats.optString("totalUsers","—")},{"Complaints",stats.optString("totalComplaints","—")},{"Call attempts",stats.optString("totalCallLogs","—")},{"Active SOS",stats.optString("activeAlerts","—")},{"Resolved",stats.optString("resolvedAlerts","—")},{"Distress reports",stats.optString("distressComplaints","—")},{"Resolution rate",rate}});
        line(body,"Last 7 days · SOS requests",18,WHITE,true,12);
        JSONArray days=stats.optJSONArray("alertsByDay"); int max=1,total=0;
        if(days!=null)for(int i=0;i<days.length();i++){JSONObject d=days.optJSONObject(i);if(d!=null){int n=d.optInt("count");max=Math.max(max,n);total+=n;}}
        LinearLayout c=card(body);line(c,String.valueOf(total),42,WHITE,true,0);
        if(days==null||days.length()==0)line(c,"No daily breakdown returned.",13,MUTED,false,8);
        else for(int i=0;i<days.length();i++){JSONObject d=days.optJSONObject(i);if(d==null)continue;int n=d.optInt("count");line(c,d.optString("date")+"  ·  "+n,12,MUTED,true,12);LinearLayout track=row();track.setBackground(rounded(0xff202a40,0,6));View bar=new View(this);bar.setBackground(rounded(PRIMARY,0,6));if(n>0)track.addView(bar,new LinearLayout.LayoutParams(0,dp(9),n));if(max>n)track.addView(new View(this),new LinearLayout.LayoutParams(0,dp(9),max-n));add(c,track,5);}
        LinearLayout summary=card(body);line(summary,"Resolved SOS",14,GREEN,true,0);line(summary,stats.optString("resolvedAlerts","—"),31,WHITE,true,5);line(summary,"Active SOS",14,RED,true,12);line(summary,stats.optString("activeAlerts","—"),31,WHITE,true,5);breakdown("Complaint categories",stats.optJSONArray("complaintByCategory"),"value",0xff10b981);breakdown("Emergency calls by service",stats.optJSONArray("callsByService"),"count",0xff3b82f6);disclaimer();
    }
    private void metricGrid(String[][] items){
        int[] colors={RED,GREEN,CYAN,AMBER};for(int i=0;i<items.length;i+=2){LinearLayout r=row();for(int k=i;k<Math.min(items.length,i+2);k++){LinearLayout tile=column();padding(tile,13,13);tile.setBackground(rounded(SURFACE,LINE,15));line(tile,items[k][1],26,colors[k%4],true,0);line(tile,items[k][0],12,MUTED,false,5);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-2,1);p.rightMargin=k==i?dp(8):0;r.addView(tile,p);}add(body,r,8);}
    }
    private void breakdown(String title,JSONArray list,String value,int color){line(body,title,19,WHITE,true,18);LinearLayout c=card(body);if(list==null||list.length()==0){line(c,"No records returned",13,MUTED,false,0);return;}int max=1;for(int i=0;i<list.length();i++){JSONObject q=list.optJSONObject(i);if(q!=null)max=Math.max(max,q.optInt(value));}for(int i=0;i<list.length();i++){JSONObject q=list.optJSONObject(i);if(q==null)continue;int n=Math.max(0,q.optInt(value));line(c,q.optString("name","Other")+" · "+n,13,WHITE,true,10);LinearLayout r=row();r.setBackground(rounded(0xff202a40,0,5));if(n>0){View v=new View(this);v.setBackground(rounded(color,0,5));r.addView(v,new LinearLayout.LayoutParams(0,dp(9),n));}if(max>n)r.addView(new View(this),new LinearLayout.LayoutParams(0,dp(9),max-n));add(c,r,5);}}
    private void recordSummary(JSONArray list){
        int a=0,b=0,d=0,weekly=0;Map<String,Integer> services=new TreeMap<>();
        for(int i=0;i<list.length();i++){JSONObject q=list.optJSONObject(i);if(q==null)continue;String state=q.optString("status");if("active".equals(state)||"open".equals(state))a++;if("resolved".equals(state))b++;JSONObject distress=q.optJSONObject("distress");if(distress!=null&&distress.optBoolean("isDistress"))d++;if(tab==4){String k=q.optString("serviceType","Unknown");services.put(k,services.getOrDefault(k,0)+1);}if(tab==3){if("admin".equals(q.optString("role")))a++;if(joinedThisWeek(q.optString("createdAt")))weekly++;}}
        if(tab==1){metricGrid(new String[][]{{"Active SOS",""+a},{"Resolved",""+b},{"Total alerts",""+list.length()}});line(body,"Response time not available from the backend.",12,MUTED,false,8);filters(new String[]{"all","active","resolved"});}
        if(tab==2){metricGrid(new String[][]{{"Complaints",""+list.length()},{"Distress",""+d},{"Open",""+a},{"Resolved",""+b}});filters(new String[]{"all","distress","open","in_progress","resolved"});}
        if(tab==3){metricGrid(new String[][]{{"Registered accounts",""+list.length()},{"Admins",""+a},{"Other accounts",""+(list.length()-a)},{"New this week",""+weekly}});filters(new String[]{"all","user","admin"});}
        if(tab==4){ArrayList<String[]> m=new ArrayList<>();m.add(new String[]{"Call attempts",""+list.length()});for(Map.Entry<String,Integer> e:services.entrySet())m.add(new String[]{e.getKey(),""+e.getValue()});metricGrid(m.toArray(new String[0][]));ArrayList<String> f=new ArrayList<>();f.add("all");f.addAll(services.keySet());filters(f.toArray(new String[0]));}
    }
    private void filters(String[] items){HorizontalScrollView sc=new HorizontalScrollView(this);sc.setHorizontalScrollBarEnabled(false);LinearLayout r=row();for(String f:items){Button b=button(f.replace('_',' '),stateFilter.equals(f),v->{stateFilter=f;renderData();});LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-2,dp(48));p.rightMargin=dp(5);r.addView(b,p);}sc.addView(r);add(body,sc,10);}
    private void showMap(JSONArray locations,JSONArray alerts,JSONArray zones,boolean select){
        if(!mapEnabled){line(body,"Map tiles are requested from the website's map provider (CARTO); approximate viewed areas leave the app. No names or account IDs are sent.",12,MUTED,false,10);add(body,button("Enable interactive map",true,v->{mapEnabled=true;renderData();}),8);return;}
        if(operationsMap==null)operationsMap=new OperationsMap(this);
        android.view.ViewParent parent=operationsMap.getParent();if(parent instanceof android.view.ViewGroup)((android.view.ViewGroup)parent).removeView(operationsMap);
        operationsMap.setData(locations,alerts,zones,select?(lat,lng)->zoneDialog(lat,lng):null,(record,kind)->mapDetails(record,kind));
        LinearLayout controls=row();for(String x:new String[]{"−","+","Fit"}){Button b=button(x,false,v->{if("Fit".equals(x))operationsMap.fit();else operationsMap.zoom("+".equals(x)?1:-1);});controls.addView(b,new LinearLayout.LayoutParams(0,dp(48),1));}add(body,controls,8);
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,dp(310));p.topMargin=dp(8);body.addView(operationsMap,p);
        line(body,"Blue: last shared GPS  ·  Red: active SOS  ·  Green: configured zone",12,MUTED,false,6);
        line(body,"Map: © OpenStreetMap contributors © CARTO. Pan and use + / − to zoom.",11,MUTED,false,5);
        if(select)line(body,"Tap the map to select a zone center.",13,CYAN,true,8);else line(body,"Tap a marker or zone for details and navigation.",13,CYAN,true,8);
    }
    private void mapDetails(JSONObject record,String kind){
        LinearLayout content=column();padding(content,16,12);
        line(content,"sos".equals(kind)?record.optString("message","SOS request"):"zone".equals(kind)?record.optString("name","Zone"):"Last shared GPS position",17,WHITE,true,0);
        details(content,"Citizen",record.optString("uid"));details(content,"Type",record.optString("type"));details(content,"Time",record.optString("timestamp",record.optString("updatedAt")));details(content,"Radius (m)",record.optString("radius"));details(content,"Accuracy (m)",record.optString("accuracy"));mapButton(content,record);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Map record").setView(scroll(content)).setPositiveButton("Close",null).create();dialog.show();
    }
    private void mapPage(JSONArray locations){int active=0;for(int i=0;i<recentIncidents.length();i++){JSONObject a=recentIncidents.optJSONObject(i);if(a!=null&&"active".equals(a.optString("status")))active++;}
        metricGrid(new String[][]{{"Shared positions",""+locations.length()},{"Active SOS",""+active},{"Configured zones",""+mapZones.length()}});
        line(body,"Live User Map",20,WHITE,true,16);showMap(locations,recentIncidents,mapZones,false);
        line(body,"Last uploaded positions",18,WHITE,true,16);line(body,"A saved position does not prove ongoing sharing.",12,MUTED,false,4);
        for(int i=0;i<locations.length();i++){JSONObject q=locations.optJSONObject(i);if(q==null)continue;LinearLayout c=card(body);line(c,q.optString("uid","Citizen"),15,WHITE,true,0);details(c,"Last update",q.optString("updatedAt"));details(c,"Accuracy (m)",q.optString("accuracy"));mapButton(c,q);}
        line(body,"Active incidents with coordinates",18,WHITE,true,16);for(int i=0;i<recentIncidents.length();i++){JSONObject q=recentIncidents.optJSONObject(i);if(q==null||!"active".equals(q.optString("status")))continue;LinearLayout c=card(body);line(c,q.optString("message","SOS"),15,RED,true,0);details(c,"Time",q.optString("timestamp"));mapButton(c,q);}
        disclaimer();
    }
    private void zonesPage(JSONArray zones){line(body,"Geofence Zones ("+zones.length()+")",20,WHITE,true,8);
        add(body,button(pickZone?"Cancel map selection":"+ Create Zone on map",true,v->{pickZone=!pickZone;mapEnabled=true;renderData();}),8);
        add(body,button("Enter center coordinates manually",false,v->zoneDialog(Double.NaN,Double.NaN)),8);
        showMap(new JSONArray(),new JSONArray(),zones,pickZone);
        for(int i=0;i<zones.length();i++){JSONObject q=zones.optJSONObject(i);if(q==null)continue;LinearLayout c=card(body);line(c,q.optString("name","Zone"),18,WHITE,true,0);details(c,"Type",q.optString("type"));details(c,"Radius (m)",q.optString("radius"));details(c,"Created",q.optString("createdAt"));for(int k=0;k<density.length();k++){JSONObject n=density.optJSONObject(k);if(n!=null&&q.optString("id").equals(n.optString("zoneId")))details(c,"Stored positions in zone (not live headcount)",n.optString("count"));}mapButton(c,q);}
        line(body,"Zones are SafeLink configuration, not official emergency coverage.",12,MUTED,false,12);
    }
    private void zoneDialog(double lat,double lng){LinearLayout form=column();padding(form,17,8);EditText n=field(form,"ZONE NAME","City centre",InputType.TYPE_CLASS_TEXT);EditText x=field(form,"LATITUDE","Decimal degrees",InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_DECIMAL|InputType.TYPE_NUMBER_FLAG_SIGNED);EditText y=field(form,"LONGITUDE","Decimal degrees",InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_FLAG_DECIMAL|InputType.TYPE_NUMBER_FLAG_SIGNED);if(Double.isFinite(lat))x.setText(String.format(Locale.US,"%.6f",lat));if(Double.isFinite(lng))y.setText(String.format(Locale.US,"%.6f",lng));EditText radius=field(form,"RADIUS (METRES)","500",InputType.TYPE_CLASS_NUMBER);radius.setText("500");line(form,"TYPE",12,MUTED,true,12);Spinner types=new Spinner(this);types.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"event","restricted","safe","disaster"}));add(form,types,8);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle("Create geofence").setView(scroll(form)).setNegativeButton("Cancel",null).setPositiveButton("Save zone",null).create();dialog.setOnShowListener(v->dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(b->{try{String name=n.getText().toString().trim();double a=Double.parseDouble(x.getText().toString()),o=Double.parseDouble(y.getText().toString()),r=Double.parseDouble(radius.getText().toString());if(name.isEmpty()||name.length()>120||!Double.isFinite(a)||!Double.isFinite(o)||!Double.isFinite(r)||Math.abs(a)>90||Math.abs(o)>180||r<=0||r>100000)throw new IllegalArgumentException();JSONObject payload=new JSONObject().put("name",name).put("latitude",a).put("longitude",o).put("radius",r).put("type",types.getSelectedItem().toString());if(busy){toast("Wait for the active request to finish.");return;}dialog.dismiss();pickZone=false;mutate("/api/geofence/zones","POST",payload);}catch(Exception e){toast("Enter a valid name, coordinates and radius up to 100 km.");}}));dialog.show();
    }
    private void updates(JSONArray list){
        LinearLayout form=card(body);line(form,"Publish announcement",20,WHITE,true,0);
        EditText title=field(form,"TITLE","Safety drill update",InputType.TYPE_CLASS_TEXT);
        EditText msg=field(form,"MESSAGE","Write an announcement",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);msg.setMinLines(3);
        EditText area=field(form,"AREA","All Areas",InputType.TYPE_CLASS_TEXT);
        line(form,"PRIORITY",11,MUTED,true,14);Spinner severity=new Spinner(this);
        ArrayAdapter<String> a=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"info","warning","critical"});severity.setAdapter(a);severity.setSelection(draftSeverity);add(form,severity,8);
        title.setText(draftTitle);msg.setText(draftMessage);area.setText(draftArea);watchDraft(title,v->draftTitle=v);watchDraft(msg,v->draftMessage=v);watchDraft(area,v->draftArea=v);severity.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){public void onItemSelected(android.widget.AdapterView<?> parent,View view,int position,long id){draftSeverity=position;}public void onNothingSelected(android.widget.AdapterView<?> parent){}});
        line(form,"Announcements are visible to all citizens. Area is descriptive only.",12,MUTED,false,8);
        add(form,button("Publish announcement",true,v->{String t=title.getText().toString().trim(),m=msg.getText().toString().trim();if(t.isEmpty()||m.isEmpty()){toast("Enter a title and message.");return;}try{JSONObject j=new JSONObject().put("title",t).put("message",m).put("area",area.getText().toString().trim().isEmpty()?"All Areas":area.getText().toString().trim()).put("severity",severity.getSelectedItem().toString());confirm("Publish announcement?","Visible to all SafeLink citizens; the area is descriptive, not a delivery filter. No official government or emergency services are contacted.",()->mutate("/api/broadcast","POST",j));}catch(JSONException e){toast("Unable to prepare announcement.");}}),14);
        line(body,"Recent announcements ("+list.length()+")",19,WHITE,true,18);
        for(int i=0;i<list.length();i++){JSONObject j=list.optJSONObject(i);if(j==null)continue;LinearLayout c=card(body);line(c,j.optString("severity","info").toUpperCase(Locale.ROOT),12,"critical".equals(j.optString("severity"))?RED:"warning".equals(j.optString("severity"))?AMBER:CYAN,true,0);line(c,j.optString("title"),18,WHITE,true,6);line(c,j.optString("message"),14,MUTED,false,8);details(c,"Area",j.optString("area"));details(c,"Time",j.optString("timestamp"));}
        if(list.length()==0)line(body,"No announcements yet.",14,MUTED,false,12);disclaimer();
    }
    private void details(LinearLayout c,String label,String value){if(value!=null&&!value.isEmpty()&&!"null".equals(value))line(c,label+": "+value,12,MUTED,false,8);}
    private void mapButton(LinearLayout c,JSONObject j){double lat=j.optDouble("latitude",Double.NaN),lng=j.optDouble("longitude",Double.NaN);if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||(lat==0&&lng==0))return;add(c,button("Open Google Maps",false,v->openUrl("https://www.google.com/maps/search/?api=1&query="+lat+","+lng)),10);add(c,button("Directions to reported location",false,v->openUrl("https://www.google.com/maps/dir/?api=1&destination="+lat+","+lng)),8);}
    private void disclaimer(){line(body,"SafeLink records requests and administrator actions. No official dispatch is confirmed. For immediate danger call 112.",12,MUTED,false,24);}
    private void report(JSONObject j,String state){try{JSONObject p=new JSONObject().put("status",state);confirm("Update report?","This changes the shared report status.",()->mutate("/api/admin/complaints/"+Uri.encode(j.optString("id"))+"/status","PATCH",p));}catch(JSONException e){toast("Invalid report.");}}
    private void confirm(String title,String description,Runnable action){new AlertDialog.Builder(this).setTitle(title).setMessage(description).setNegativeButton("Cancel",null).setPositiveButton("Confirm",(d,w)->action.run()).show();}
    private void mutate(String path,String method,JSONObject payload){
        if(busy){toast("Another request is running. Try again.");return;}
        busy=true;mutation=true;final int gen=generation;final String auth=token;status.setText("Saving to shared backend…");
        worker.execute(()->{try{request(path,method,payload,auth);main(()->{if(gen!=generation)return;busy=false;mutation=false;if("/api/broadcast".equals(path)&&"POST".equals(method))clearDraft();toast("Saved successfully.");reload(true);refreshAlertBadge();});}catch(Exception e){main(()->{if(gen!=generation)return;busy=false;mutation=false;status.setText(message(e));if(e instanceof ApiFailure&&(((ApiFailure)e).code==401||((ApiFailure)e).code==403)){showLogin(0);toast("Administrator access is required.");}else toast(message(e));});}});
    }
    private void main(Runnable r){handler.post(()->{if(!destroyed&&!isFinishing())r.run();});}
    private static final class ApiFailure extends IOException { final int code; ApiFailure(int c,String m){super(m);code=c;} }
    private static String message(Exception e){if(e instanceof ApiFailure)return e.getMessage();if(e instanceof java.net.SocketTimeoutException)return "Server took too long to respond. Retry when it wakes up.";return "Cannot connect to SafeLink. Check internet and retry.";}
    private static final OkHttpClient REST=new OkHttpClient.Builder().connectTimeout(30,TimeUnit.SECONDS).readTimeout(90,TimeUnit.SECONDS).followRedirects(false).followSslRedirects(false).build();
    private static Object request(String path,String method,JSONObject payload,String bearer)throws Exception{
        okhttp3.Request.Builder builder=new okhttp3.Request.Builder().url(API+path).header("Accept","application/json");
        if(!bearer.isEmpty())builder.header("Authorization","Bearer "+bearer);
        okhttp3.RequestBody requestBody=payload==null?null:okhttp3.RequestBody.create(payload.toString(),okhttp3.MediaType.get("application/json; charset=utf-8"));
        builder.method(method,requestBody);
        try(okhttp3.Response response=REST.newCall(builder.build()).execute()){
            int code=response.code();boolean ok=response.isSuccessful();ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            okhttp3.ResponseBody responseBody=response.body();if(responseBody!=null){try(InputStream in=responseBody.byteStream()){byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(bytes.size()+n>5000000)throw new IOException("Response too large");bytes.write(buf,0,n);}}}
            Object result;try{result=new JSONTokener(new String(bytes.toByteArray(),StandardCharsets.UTF_8)).nextValue();}catch(JSONException e){throw new ApiFailure(code,"SafeLink returned an invalid response ("+code+"). Please retry.");}
            if(!ok){String msg=result instanceof JSONObject?((JSONObject)result).optString("error","Request failed ("+code+")"):"Request failed ("+code+")";throw new ApiFailure(code,msg);}
            if(!(result instanceof JSONObject)&&!(result instanceof JSONArray))throw new ApiFailure(502,"Unexpected SafeLink response.");
            return result;
        }
    }
}
