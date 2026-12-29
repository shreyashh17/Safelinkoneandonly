package com.shreyashborikar.safelink.admin;
import android.content.Context;
import android.graphics.*;
import android.util.LruCache;
import android.view.*;
import org.json.*;
import java.net.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;

final class OperationsMap extends View {
    interface Pick {void selected(double lat,double lng);}
    interface Detail {void selected(JSONObject record,String kind);}
    private static final int SIZE=256,MAX_ZOOM=17;
    private final Paint paint=new Paint(3);
    private final LruCache<String,Bitmap> cache=new LruCache<String,Bitmap>(12*1024*1024){@Override protected int sizeOf(String key,Bitmap b){return b.getByteCount();}};
    private final Set<String> pending=new HashSet<>();
    private final Map<String,Long> failed=new HashMap<>();
    private ExecutorService tiles;
    private JSONArray loc=new JSONArray(),alerts=new JSONArray(),zones=new JSONArray();
    private Pick pick;private Detail detail;private int zoom=5;private double lat=20.5937,lng=78.9629;private boolean initialized=false;
    private float downX,downY,lastX,lastY;private boolean dragged;
    OperationsMap(Context c){super(c);setContentDescription("Interactive map of last shared positions, active alerts and configured safety zones. Drag to pan. Use zoom controls above.");setFocusable(true);}
    private double world(){return SIZE*Math.pow(2,zoom);}
    private double px(double longitude){return (longitude+180)/360*world();}
    private double py(double latitude){double a=Math.toRadians(Math.max(-85.0511,Math.min(85.0511,latitude)));return (1-Math.log(Math.tan(a)+1/Math.cos(a))/Math.PI)/2*world();}
    private double lon(double x){return ((x/world()*360+540)%360+360)%360-180;}
    private double latitude(double y){return Math.toDegrees(Math.atan(Math.sinh(Math.PI*(1-2*Math.max(0,Math.min(world(),y))/world()))));}
    private float sx(double x){double diff=px(x)-px(lng);if(diff>world()/2)diff-=world();if(diff<-world()/2)diff+=world();return (float)(getWidth()/2.0+diff);}
    private float sy(double y){return (float)(getHeight()/2.0+py(y)-py(lat));}
    private boolean valid(JSONObject o){return o!=null&&Double.isFinite(o.optDouble("latitude",Double.NaN))&&Double.isFinite(o.optDouble("longitude",Double.NaN))&&Math.abs(o.optDouble("latitude"))<=90&&Math.abs(o.optDouble("longitude"))<=180;}
    void setData(JSONArray l,JSONArray a,JSONArray z,Pick p,Detail d){loc=l;alerts=a;zones=z;pick=p;detail=d;if(!initialized){initialized=true;fit();}invalidate();}
    void zoom(int delta){zoom=Math.max(2,Math.min(MAX_ZOOM,zoom+delta));invalidate();}
    void fit(){double minLat=90,maxLat=-90,minLng=180,maxLng=-180;int n=0;for(JSONArray a:new JSONArray[]{loc,alerts,zones})for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(!valid(o)||(a==alerts&&!"active".equals(o.optString("status"))))continue;double la=o.optDouble("latitude"),lo=o.optDouble("longitude");minLat=Math.min(minLat,la);maxLat=Math.max(maxLat,la);minLng=Math.min(minLng,lo);maxLng=Math.max(maxLng,lo);n++;}if(n==0){lat=20.5937;lng=78.9629;zoom=5;}else{lat=(minLat+maxLat)/2;lng=(minLng+maxLng)/2;double span=Math.max(maxLat-minLat,maxLng-minLng);zoom=span<.01?15:Math.max(2,Math.min(14,(int)(Math.log(180/span)/Math.log(2))));}invalidate();}
    @Override protected void onAttachedToWindow(){super.onAttachedToWindow();if(tiles==null||tiles.isShutdown())tiles=Executors.newFixedThreadPool(3);invalidate();}
    @Override protected void onDetachedFromWindow(){super.onDetachedFromWindow();if(tiles!=null)tiles.shutdownNow();pending.clear();}
    private void fetch(String key,int z,int x,int y){if(tiles==null||tiles.isShutdown()||pending.size()>24||pending.contains(key)||System.currentTimeMillis()-failed.getOrDefault(key,0L)<30000)return;pending.add(key);try{tiles.execute(()->{Bitmap bitmap=null;HttpsURLConnection c=null;try{c=(HttpsURLConnection)new URL("https://basemaps.cartocdn.com/dark_all/"+z+"/"+x+"/"+y+".png").openConnection();c.setConnectTimeout(6000);c.setReadTimeout(6000);c.setRequestProperty("User-Agent","SafeLinkAdmin/2.6");try(InputStream in=c.getInputStream()){bitmap=BitmapFactory.decodeStream(in);}}catch(Exception ignored){}finally{if(c!=null)c.disconnect();}final Bitmap b=bitmap;post(()->{pending.remove(key);if(b!=null)cache.put(key,b);else{if(failed.size()>200)failed.clear();failed.put(key,System.currentTimeMillis());}invalidate();});});}catch(RejectedExecutionException e){pending.remove(key);}}
    @Override protected void onDraw(Canvas c){super.onDraw(c);c.drawColor(0xff101827);double left=px(lng)-getWidth()/2.0,top=py(lat)-getHeight()/2.0;int max=1<<zoom,loaded=0;for(int y=(int)Math.floor(top/SIZE);y<=Math.floor((top+getHeight())/SIZE);y++)for(int x=(int)Math.floor(left/SIZE);x<=Math.floor((left+getWidth())/SIZE);x++){if(y<0||y>=max)continue;int tx=((x%max)+max)%max;String key=zoom+"/"+tx+"/"+y;Bitmap b=cache.get(key);float dx=(float)(x*SIZE-left),dy=(float)(y*SIZE-top);if(b!=null){c.drawBitmap(b,null,new RectF(dx,dy,dx+SIZE,dy+SIZE),paint);loaded++;}else fetch(key,zoom,tx,y);}
        for(int i=0;i<zones.length();i++){JSONObject q=zones.optJSONObject(i);if(!valid(q))continue;double la=q.optDouble("latitude"),lo=q.optDouble("longitude"),r=q.optDouble("radius",0);float x=sx(lo),y=sy(la),radius=(float)Math.min(20000,Math.max(4,r*world()/(40075016.686*Math.max(.08,Math.cos(Math.toRadians(la))))));paint.setColor(0x3310b981);paint.setStyle(Paint.Style.FILL);c.drawCircle(x,y,radius,paint);paint.setColor(0xff10b981);paint.setStrokeWidth(2);paint.setStyle(Paint.Style.STROKE);c.drawCircle(x,y,radius,paint);paint.setStyle(Paint.Style.FILL);label(c,q.optString("name","Zone"),x,y-10,0xff10b981);}
        markers(c,loc,false);markers(c,alerts,true);
        paint.setColor(0xcc070913);c.drawRect(0,getHeight()-30,getWidth(),getHeight(),paint);paint.setColor(0xffe2e8f0);paint.setTextSize(13);c.drawText("© OpenStreetMap contributors · © CARTO",8,getHeight()-10,paint);
        if(loaded==0){paint.setColor(0xffe2e8f0);paint.setTextSize(15);c.drawText("Map tiles loading / unavailable",10,22,paint);}
    }
    private void label(Canvas c,String text,float x,float y,int color){if(text.length()>25)text=text.substring(0,22)+"…";paint.setTextSize(13);paint.setColor(0xdd070913);c.drawRect(x-3,y-14,x+paint.measureText(text)+5,y+4,paint);paint.setColor(color);c.drawText(text,x,y,paint);}
    private void markers(Canvas c,JSONArray data,boolean sos){for(int i=0;i<data.length();i++){JSONObject q=data.optJSONObject(i);if(!valid(q)||(sos&&!"active".equals(q.optString("status"))))continue;float x=sx(q.optDouble("longitude")),y=sy(q.optDouble("latitude"));if(x<-20||x>getWidth()+20||y<-20||y>getHeight()+20)continue;paint.setColor(sos?0xffff3849:0xff3b82f6);c.drawCircle(x,y,sos?10:7,paint);paint.setColor(0xfff8fafc);paint.setStrokeWidth(2);paint.setStyle(Paint.Style.STROKE);c.drawCircle(x,y,sos?10:7,paint);paint.setStyle(Paint.Style.FILL);if(sos)label(c,"SOS",x+12,y,0xffff9ba5);}}
    private void hit(float x,float y){
        if(detail==null)return;JSONObject best=null;String kind="";float closest=32*getResources().getDisplayMetrics().density;
        for(JSONArray a:new JSONArray[]{alerts,loc,zones})for(int i=0;i<a.length();i++){JSONObject q=a.optJSONObject(i);if(!valid(q)||(a==alerts&&!"active".equals(q.optString("status"))))continue;float distance=(float)Math.hypot(x-sx(q.optDouble("longitude")),y-sy(q.optDouble("latitude")));if(distance<closest){closest=distance;best=q;kind=a==alerts?"sos":a==loc?"location":"zone";}}
        if(best!=null)detail.selected(best,kind);
    }
    @Override public boolean onTouchEvent(android.view.MotionEvent e){switch(e.getActionMasked()){case MotionEvent.ACTION_DOWN:downX=lastX=e.getX();downY=lastY=e.getY();dragged=false;getParent().requestDisallowInterceptTouchEvent(true);return true;case MotionEvent.ACTION_MOVE:float x=e.getX(),y=e.getY();if(Math.abs(x-downX)+Math.abs(y-downY)>8)dragged=true;lng=lon(px(lng)-(x-lastX));lat=latitude(py(lat)-(y-lastY));lastX=x;lastY=y;invalidate();return true;case MotionEvent.ACTION_UP:getParent().requestDisallowInterceptTouchEvent(false);if(!dragged){performClick();if(pick!=null)pick.selected(latitude(py(lat)+e.getY()-getHeight()/2.0),lon(px(lng)+e.getX()-getWidth()/2.0));else hit(e.getX(),e.getY());}return true;case MotionEvent.ACTION_CANCEL:getParent().requestDisallowInterceptTouchEvent(false);return true;default:return true;}}
    @Override public boolean performClick(){super.performClick();return true;}
}
