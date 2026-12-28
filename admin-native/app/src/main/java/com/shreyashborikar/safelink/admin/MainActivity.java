package com.shreyashborikar.safelink.admin;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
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
    private static final int PRIMARY = 0xff1d4ed8, ELEVATED=0xff161c30, WEB_RED=0xffff3849;
    private static final String[] TABS = {"Overview", "SOS", "Reports", "People", "Calls", "Updates", "Locations"};
    private static final String[] PATHS = {"/api/admin/stats", "/api/admin/alerts", "/api/admin/complaints", "/api/admin/users", "/api/admin/call-logs", "/api/broadcast", "/api/admin/locations"};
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

    private final Runnable polling = new Runnable() {
        @Override public void run() {
            if (!visible || destroyed) return;
            if (!token.isEmpty() && tab != 5 && !busy) reload(false);
            handler.postDelayed(this, 15000);
        }
    };
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        // No Expo, React Native, WebView, third-party native modules or SDK initialization.
        // The login screen is rendered immediately; all networking runs off the UI thread.
        showLogin(0);
    }
    @Override protected void onResume() {
        super.onResume();
        visible = true;
        handler.removeCallbacks(polling);
        if (!token.isEmpty()) reload(false);
        handler.postDelayed(polling, 15000);
    }
    @Override protected void onPause() { visible = false; handler.removeCallbacks(polling); super.onPause(); }
    @Override protected void onDestroy() { destroyed = true; handler.removeCallbacksAndMessages(null); worker.shutdownNow(); super.onDestroy(); }
    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private GradientDrawable rounded(int fill, int border, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill); d.setCornerRadius(dp(radius));
        if (border != 0) d.setStroke(dp(1), border);
        return d;
    }
    private GradientDrawable gradient(int start,int end,int radius,int border){GradientDrawable d=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{start,end});d.setCornerRadius(dp(radius));if(border!=0)d.setStroke(dp(1),border);return d;}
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
        LinearLayout c=column(); c.setBackground(gradient(ELEVATED,SURFACE,20,LINE)); padding(c,17,16); add(parent,c,12); return c;
    }
    private Button button(String title, boolean primary, View.OnClickListener action) {
        Button b=new Button(this); b.setText(title); b.setAllCaps(false); b.setTextSize(14); b.setTextColor(primary?WHITE:CYAN);
        b.setTypeface(Typeface.DEFAULT,Typeface.BOLD); b.setMinHeight(dp(48)); b.setMinimumHeight(dp(48)); padding(b,13,10);
        int fill=primary?PRIMARY:SURFACE; b.setBackground(new android.graphics.drawable.RippleDrawable(ColorStateList.valueOf(0x22ffffff),primary?gradient(0xff3b82f6,PRIMARY,14,0):rounded(fill,LINE,14),null)); b.setOnClickListener(action); return b;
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

    private void showLogin(int mode) {
        generation++; token=""; name=""; busy=false; lastData=null; lastLocations=new JSONArray();
        base();
        LinearLayout c=column(); padding(c,22,26); root.addView(scroll(c),new LinearLayout.LayoutParams(-1,0,1));
        ImageView logo=new ImageView(this); logo.setImageResource(R.drawable.safelink_logo); logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        LinearLayout.LayoutParams icon=new LinearLayout.LayoutParams(dp(76),dp(76)); c.addView(logo,icon);
        line(c,"SAFELINK  /  COMMAND CENTER",12,CYAN,true,16);
        line(c,"SafeLink Admin",35,WHITE,true,8);
        line(c,"Every request matters.",22,WHITE,true,6);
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
        line(c,"SAFELINK ADMIN • VERSION 2.4.0\nIndependent safety platform. Not connected to official emergency dispatch.",12,MUTED,false,22);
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
        generation++; busy=false; tab=0; filter=""; lastData=null;
        base();
        LinearLayout header=row(); padding(header,16,12);
        ImageView emblem=new ImageView(this); emblem.setImageResource(R.drawable.safelink_logo); emblem.setContentDescription("SafeLink logo"); LinearLayout.LayoutParams ep=new LinearLayout.LayoutParams(dp(42),dp(42)); ep.rightMargin=dp(12); header.addView(emblem,ep);
        LinearLayout brand=column(); line(brand,"SAFELINK / ADMIN",11,CYAN,true,0); line(brand,"Command center",20,WHITE,true,3);
        header.addView(brand,new LinearLayout.LayoutParams(0,-2,1));
        header.addView(button("Exit",false,v->confirm("Sign out?","Your session is held only in memory.",()->showLogin(0))),new LinearLayout.LayoutParams(dp(72),dp(45))); add(root,header,0);
        LinearLayout inner=column(); padding(inner,16,12);
        pageTitle=text("Overview",28,WHITE,true); add(inner,pageTitle,0);
        status=text("Connecting to shared SafeLink API…",12,MUTED,false); add(inner,status,6);
        LinearLayout sync=row(); sync.setBackground(rounded(SURFACE,LINE,14)); padding(sync,12,4); TextView syncLabel=text("Shared backend",12,CYAN,true); sync.addView(syncLabel,new LinearLayout.LayoutParams(0,-2,1)); sync.addView(button("Refresh",false,v->reload(true)),new LinearLayout.LayoutParams(dp(100),dp(48))); add(inner,sync,10);
        search=field(inner,"FILTER THIS SECTION","Search records",InputType.TYPE_CLASS_TEXT);
        search.addTextChangedListener(new android.text.TextWatcher(){
            public void beforeTextChanged(CharSequence s,int st,int c,int a){}
            public void onTextChanged(CharSequence s,int st,int b,int c){filter=s.toString().toLowerCase(Locale.ROOT);if(lastData!=null&&tab!=0&&tab!=5)renderData();}
            public void afterTextChanged(android.text.Editable e){}
        });
        body=column(); add(inner,body,4); root.addView(scroll(inner),new LinearLayout.LayoutParams(-1,0,1));
        nav=column(); padding(nav,8,5); nav.setBackgroundColor(SURFACE); add(root,nav,0);
        selectTab(0);
    }
    private void selectTab(int index) {
        generation++; busy=false; tab=index; filter=""; lastData=null; lastLocations=new JSONArray(); search.setText(""); search.setVisibility(index==0||index==5?View.GONE:View.VISIBLE);
        pageTitle.setText(TABS[index]); nav.removeAllViews();
        int[][] sections={{0,1,6,2},{3,4,5}}; for(int[] section:sections){LinearLayout strip=row(); for(int j:section){final int n=j; Button b=button(TABS[j],j==index,v->selectTab(n)); if(j==index)b.setBackground(new android.graphics.drawable.RippleDrawable(ColorStateList.valueOf(0x22ffffff),gradient(0xffff4458,0xffb4142b,14,0),null)); b.setTextSize(12); padding(b,4,6); b.setContentDescription(TABS[j]+(j==index?", selected":"")); LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,dp(48),1);p.rightMargin=dp(4);strip.addView(b,p);}add(nav,strip,3);}
        body.removeAllViews(); line(body,"Loading secure admin data…",14,MUTED,false,14); reload(true);
    }
    private void reload(boolean manual) {
        if(busy||token.isEmpty()||destroyed)return;
        busy=true; final int gen=generation,index=tab; final String auth=token;
        if(manual)status.setText("Refreshing securely…");
        worker.execute(()->{
            try {
                Object data=request(PATHS[index],"GET",null,auth);
                if(index==0&&!(data instanceof JSONObject))throw new IOException("Invalid statistics response");
                if(index!=0&&!(data instanceof JSONArray))throw new IOException("Invalid records response");
                JSONArray locations=new JSONArray(); String warning="";
                if(index==3){try{locations=(JSONArray)request("/api/admin/locations","GET",null,auth);}catch(ApiFailure e){if(e.code==401||e.code==403)throw e;warning=" · Location data unavailable";}catch(Exception e){warning=" · Location data unavailable";}}
                final JSONArray loc=locations; final String warn=warning;
                main(()->{if(gen!=generation)return;busy=false;lastData=data;lastLocations=loc;status.setText("Updated "+java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(new Date())+warn);renderData();});
            } catch(Exception e){main(()->{if(gen!=generation)return;busy=false;if(e instanceof ApiFailure&&(((ApiFailure)e).code==401||((ApiFailure)e).code==403)){showLogin(0);toast("Administrator session expired or unauthorized.");return;}status.setText(message(e));if(lastData==null){body.removeAllViews();line(body,"Unable to load this section.",18,WHITE,true,10);line(body,"Retry when the internet and backend are available.",14,MUTED,false,8);add(body,button("Try again",true,v->reload(true)),12);}});}
        });
    }
    private void renderData() {
        if(lastData==null||body==null)return; body.removeAllViews();
        if(tab==0){overview((JSONObject)lastData);return;}
        if(tab==5){updates((JSONArray)lastData);return;}
        JSONArray list=(JSONArray)lastData; if(tab==6){renderLocations(list);return;} int shown=0; if(tab==1){ArrayList<JSONObject> queue=new ArrayList<>();for(int i=0;i<list.length();i++){JSONObject item=list.optJSONObject(i);if(item!=null)queue.add(item);}queue.sort((a,b)->{int ar="active".equals(a.optString("status"))?0:1,br="active".equals(b.optString("status"))?0:1;if(ar!=br)return Integer.compare(ar,br);return b.optString("timestamp").compareTo(a.optString("timestamp"));});list=new JSONArray();for(JSONObject item:queue)list.put(item);line(body,"PRIORITY QUEUE • ACTIVE FIRST",11,RED,true,10);line(body,"Review each request before closing it.",13,MUTED,false,6);}
        for(int i=0;i<list.length();i++){
            JSONObject j=list.optJSONObject(i);if(j==null)continue;
            if(!filter.isEmpty()&&!j.toString().toLowerCase(Locale.ROOT).contains(filter))continue;
            shown++;
            LinearLayout c=card(body);
            if(tab==1){
                String state=j.optString("status","unknown"); line(c,state.toUpperCase(Locale.ROOT)+"  /  "+j.optString("type","SOS"),12,"active".equals(state)?RED:GREEN,true,0);
                line(c,j.optString("message","SOS location alert"),18,WHITE,true,9);
                details(c,"Citizen",j.optString("uid")); details(c,"Time",j.optString("timestamp")); mapButton(c,j);
                if(!j.optString("acknowledgedAt").isEmpty()&&!"null".equals(j.optString("acknowledgedAt")))details(c,"Acknowledged",j.optString("acknowledgedAt"));
                if("active".equals(state)){
                    if(j.optString("acknowledgedAt").isEmpty()||"null".equals(j.optString("acknowledgedAt")))add(c,button("Acknowledge request",true,v->confirm("Acknowledge SOS?","The citizen will see that an administrator reviewed this request.",()->mutate("/api/sos/"+Uri.encode(j.optString("id"))+"/acknowledge","POST",new JSONObject()))),10);
                    add(c,button("Close request",false,v->confirm("Close this SOS request?","This records a status change only; no emergency service is contacted.",()->mutate("/api/sos/"+Uri.encode(j.optString("id"))+"/resolve","PATCH",new JSONObject()))),10);
                }
            }else if(tab==2){
                line(c,j.optString("category","General").toUpperCase(Locale.ROOT)+"  /  "+j.optString("status","open").replace('_',' '),12,AMBER,true,0);
                line(c,j.optString("text","No report text"),16,WHITE,true,8);details(c,"Citizen",j.optString("uid"));details(c,"Time",j.optString("createdAt"));
                JSONObject distress=j.optJSONObject("distress");if(distress!=null&&distress.optBoolean("isDistress"))line(c,"Distress keyword detected",12,RED,true,9);
                if(!"resolved".equals(j.optString("status"))){if(!"in_progress".equals(j.optString("status")))add(c,button("Mark in progress",false,v->report(j,"in_progress")),10);add(c,button("Resolve report",true,v->report(j,"resolved")),8);}
            }else if(tab==3){
                line(c,j.optString("role","user").toUpperCase(Locale.ROOT),12,CYAN,true,0);line(c,j.optString("name","Unnamed account"),20,WHITE,true,7);details(c,"Email",j.optString("email"));details(c,"Phone",j.optString("phone"));
                for(int k=0;k<lastLocations.length();k++){JSONObject loc=lastLocations.optJSONObject(k);if(loc!=null&&j.optString("uid").equals(loc.optString("uid"))){details(c,"Last update",loc.optString("updatedAt"));mapButton(c,loc);break;}}
            }else if(tab==4){
                line(c,j.optString("serviceType","Call attempt").toUpperCase(Locale.ROOT),12,CYAN,true,0);line(c,j.optString("stationName","Emergency service"),18,WHITE,true,7);details(c,"Number",j.optString("stationPhone"));details(c,"Time",j.optString("timestamp"));details(c,"Citizen",j.optString("uid"));mapButton(c,j);
            }
        }
        if(shown==0){LinearLayout c=card(body);line(c,"No matching records",17,WHITE,true,0);line(c,"Records appear when submitted to the shared backend.",13,MUTED,false,8);}
        if(tab==4)line(body,"These are logged call attempts, not proof of a connected call or dispatch.",12,MUTED,false,16);
        disclaimer();
    }
    private void overview(JSONObject s){
        LinearLayout hero=card(body);hero.setBackground(gradient(0xff321925,0xff151321,28,0xff673040));
        line(hero,"ACTIVE SOS REQUESTS",12,RED,true,0);line(hero,s.optString("activeAlerts","—"),56,WHITE,true,2);
        line(hero,"Review incoming citizen alerts",15,MUTED,false,0);Button queueButton=button("Open SOS queue",true,v->selectTab(1));queueButton.setBackground(new android.graphics.drawable.RippleDrawable(ColorStateList.valueOf(0x22ffffff),gradient(0xffff4458,0xffb4142b,14,0),null));add(hero,queueButton,14);
        String[][] metrics={{"Registered accounts","totalUsers"},{"Total SOS","totalAlerts"},{"Resolved SOS","resolvedAlerts"},{"Reports","totalComplaints"},{"Call attempts","totalCallLogs"},{"Distress reports","distressComplaints"}};
        line(body,"OPERATIONS / NETWORK",11,CYAN,true,19);line(body,"Network snapshot",23,WHITE,true,5);
        for(int i=0;i<metrics.length;i+=2){LinearLayout r=row();for(int k=i;k<Math.min(i+2,metrics.length);k++){LinearLayout tile=column();tile.setBackground(gradient(ELEVATED,SURFACE,20,LINE));padding(tile,14,14);line(tile,s.optString(metrics[k][1],"—"),27,WHITE,true,0);line(tile,metrics[k][0],13,MUTED,false,6);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,-2,1);p.rightMargin=k==i?dp(8):0;r.addView(tile,p);}add(body,r,10);}
        line(body,"Quick actions",21,WHITE,true,18);LinearLayout actions=row();Button locations=button("Locations",false,v->selectTab(6));Button reports=button("Reports",false,v->selectTab(2));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,dp(64),1);lp.rightMargin=dp(8);actions.addView(locations,lp);actions.addView(reports,new LinearLayout.LayoutParams(0,dp(64),1));add(body,actions,10);add(body,button("Send announcement",false,v->selectTab(5)),8);add(body,button("Open web dashboard",false,v->openWeb()),8);disclaimer();
    }
    private void renderLocations(JSONArray list){
        LinearLayout intro=card(body);
        line(intro,"LOCATION / PRIVACY",12,CYAN,true,0);
        line(intro,"Location center",22,WHITE,true,6);
        line(intro,"Records refresh every 15 seconds while this screen is open. A saved position does not prove that sharing is still active.",13,MUTED,false,8);
        ArrayList<JSONObject> records=new ArrayList<>();
        for(int i=0;i<list.length();i++){JSONObject j=list.optJSONObject(i);if(j!=null)records.add(j);}
        records.sort((a,b)->b.optString("updatedAt").compareTo(a.optString("updatedAt")));
        int count=0;
        for(JSONObject j:records){
            if(!filter.isEmpty()&&!j.toString().toLowerCase(Locale.ROOT).contains(filter))continue;
            double lat=j.optDouble("latitude",Double.NaN),lng=j.optDouble("longitude",Double.NaN);
            if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)continue;
            count++;
            LinearLayout c=card(body);
            line(c,"RECORDED POSITION",11,CYAN,true,0);
            line(c,"Citizen "+j.optString("uid","Unknown"),16,WHITE,true,6);
            details(c,"GPS",String.format(Locale.US,"%.5f, %.5f",lat,lng));
            details(c,"Last server update",j.optString("updatedAt","Unknown"));
            if(j.optDouble("accuracy",0)>0)details(c,"GPS accuracy",Math.round(j.optDouble("accuracy"))+" m");
            mapButton(c,j);
        }
        if(count==0){LinearLayout c=card(body);line(c,"No matching GPS records",17,WHITE,true,0);line(c,"Citizens can opt in to location sharing in their app.",13,MUTED,false,6);}
        disclaimer();
    }
    private void updates(JSONArray list){
        LinearLayout form=card(body);line(form,"Publish announcement",20,WHITE,true,0);
        EditText title=field(form,"TITLE","Safety drill update",InputType.TYPE_CLASS_TEXT);
        EditText msg=field(form,"MESSAGE","Write an announcement",InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);msg.setMinLines(3);
        EditText area=field(form,"AREA","All Areas",InputType.TYPE_CLASS_TEXT);
        line(form,"PRIORITY",11,MUTED,true,14);Spinner severity=new Spinner(this);
        ArrayAdapter<String> a=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,new String[]{"info","warning","critical"});severity.setAdapter(a);add(form,severity,8);
        add(form,button("Publish announcement",true,v->{String t=title.getText().toString().trim(),m=msg.getText().toString().trim();if(t.isEmpty()||m.isEmpty()){toast("Enter a title and message.");return;}try{JSONObject j=new JSONObject().put("title",t).put("message",m).put("area",area.getText().toString().trim()).put("severity",severity.getSelectedItem().toString());confirm("Publish announcement?","Visible to SafeLink citizens; no government or emergency services are contacted.",()->mutate("/api/broadcast","POST",j));}catch(JSONException e){toast("Unable to prepare announcement.");}}),14);
        line(body,"Recent announcements",19,WHITE,true,18);
        for(int i=0;i<list.length();i++){JSONObject j=list.optJSONObject(i);if(j==null)continue;LinearLayout c=card(body);line(c,j.optString("severity","info").toUpperCase(Locale.ROOT),12,AMBER,true,0);line(c,j.optString("title"),18,WHITE,true,6);line(c,j.optString("message"),14,MUTED,false,8);details(c,"Area",j.optString("area"));details(c,"Time",j.optString("timestamp"));}
        if(list.length()==0)line(body,"No announcements yet.",14,MUTED,false,12);disclaimer();
    }
    private void details(LinearLayout c,String label,String value){if(value!=null&&!value.isEmpty()&&!"null".equals(value))line(c,label+": "+value,12,MUTED,false,8);}
    private void mapButton(LinearLayout c,JSONObject j){double lat=j.optDouble("latitude",Double.NaN),lng=j.optDouble("longitude",Double.NaN);if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||(lat==0&&lng==0))return;if(BuildConfig.MAPS_ENABLED)add(c,button("View map inside SafeLink",false,v->{Intent map=new Intent(this,LocationMapActivity.class);map.putExtra("lat",lat);map.putExtra("lng",lng);startActivity(map);}),10);add(c,button("Open Google Maps",false,v->openUrl("https://www.google.com/maps/search/?api=1&query="+lat+","+lng)),10);add(c,button("Directions to reported location",false,v->openUrl("https://www.google.com/maps/dir/?api=1&destination="+lat+","+lng)),8);}
    private void disclaimer(){line(body,"SafeLink records requests and administrator actions. No official dispatch is confirmed. For immediate danger call 112.",12,MUTED,false,24);}
    private void report(JSONObject j,String state){try{JSONObject p=new JSONObject().put("status",state);confirm("Update report?","This changes the shared report status.",()->mutate("/api/admin/complaints/"+Uri.encode(j.optString("id"))+"/status","PATCH",p));}catch(JSONException e){toast("Invalid report.");}}
    private void confirm(String title,String description,Runnable action){new AlertDialog.Builder(this).setTitle(title).setMessage(description).setNegativeButton("Cancel",null).setPositiveButton("Confirm",(d,w)->action.run()).show();}
    private void mutate(String path,String method,JSONObject payload){
        if(busy){toast("Another request is running. Try again.");return;}
        busy=true;final int gen=generation;final String auth=token;status.setText("Saving to shared backend…");
        worker.execute(()->{try{request(path,method,payload,auth);main(()->{if(gen!=generation)return;busy=false;toast("Saved successfully.");reload(true);});}catch(Exception e){main(()->{if(gen!=generation)return;busy=false;status.setText(message(e));if(e instanceof ApiFailure&&(((ApiFailure)e).code==401||((ApiFailure)e).code==403)){showLogin(0);toast("Administrator access is required.");}else toast(message(e));});}});
    }
    private void main(Runnable r){handler.post(()->{if(!destroyed&&!isFinishing())r.run();});}
    private static final class ApiFailure extends IOException { final int code; ApiFailure(int c,String m){super(m);code=c;} }
    private static String message(Exception e){if(e instanceof ApiFailure)return e.getMessage();if(e instanceof java.net.SocketTimeoutException)return "Server took too long to respond. Retry when it wakes up.";return "Cannot connect to SafeLink. Check internet and retry.";}
    private static Object request(String path,String method,JSONObject payload,String bearer)throws Exception{
        HttpsURLConnection c=(HttpsURLConnection)new URL(API+path).openConnection();
        try{
            c.setConnectTimeout(30000);c.setReadTimeout(90000);c.setInstanceFollowRedirects(false);c.setRequestMethod(method);c.setRequestProperty("Accept","application/json");
            if(!bearer.isEmpty())c.setRequestProperty("Authorization","Bearer "+bearer);
            if(payload!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json; charset=utf-8");try(OutputStream o=c.getOutputStream()){o.write(payload.toString().getBytes(StandardCharsets.UTF_8));}}
            int code=c.getResponseCode();boolean ok=code>=200&&code<300;
            InputStream stream=ok?c.getInputStream():c.getErrorStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            if(stream!=null){try(InputStream in=stream){byte[] buffer=new byte[8192];int n;while((n=in.read(buffer))!=-1){if(bytes.size()+n>5000000)throw new IOException("Response too large");bytes.write(buffer,0,n);}}}
            Object result;try{result=new JSONTokener(new String(bytes.toByteArray(),StandardCharsets.UTF_8)).nextValue();}catch(JSONException e){throw new ApiFailure(code,"SafeLink returned an invalid response ("+code+"). Please retry.");}
            if(!ok){String m=result instanceof JSONObject?((JSONObject)result).optString("error","Request failed ("+code+")"):"Request failed ("+code+")";throw new ApiFailure(code,m);}
            if(!(result instanceof JSONObject)&&!(result instanceof JSONArray))throw new ApiFailure(502,"Unexpected SafeLink response.");
            return result;
        }finally{c.disconnect();}
    }
}
