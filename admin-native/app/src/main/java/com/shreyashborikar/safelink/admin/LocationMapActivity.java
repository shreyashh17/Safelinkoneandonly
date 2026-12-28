package com.shreyashborikar.safelink.admin;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.*;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.maps.MapFragment;
import com.google.android.gms.maps.CameraUpdateFactory;
import com.google.android.gms.maps.model.LatLng;
import com.google.android.gms.maps.model.MarkerOptions;

public final class LocationMapActivity extends Activity {
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().setStatusBarColor(0xff070913);getWindow().setNavigationBarColor(0xff070913);
        double lat=getIntent().getDoubleExtra("lat",Double.NaN),lng=getIntent().getDoubleExtra("lng",Double.NaN);
        if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){finish();return;}
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(0xff070913);root.setFitsSystemWindows(true);root.setPadding(dp(16),dp(12),dp(16),dp(12));setContentView(root);
        TextView title=new TextView(this);title.setText("SafeLink / Reported position");title.setTextSize(22);title.setTextColor(0xfff8fafc);root.addView(title);
        TextView note=new TextView(this);note.setText("Recorded GPS snapshot, not proof of current location. Return to Locations to refresh.");note.setTextColor(0xff94a3b8);note.setPadding(0,dp(8),0,dp(8));root.addView(note);
        Button back=new Button(this);back.setText("Back to command center");back.setOnClickListener(v->finish());root.addView(back);
        Button directions=new Button(this);directions.setText("Directions in Google Maps");directions.setOnClickListener(v->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.google.com/maps/dir/?api=1&destination="+lat+","+lng)));}catch(Exception e){Toast.makeText(this,"No compatible maps app",Toast.LENGTH_LONG).show();}});root.addView(directions);
        if(!BuildConfig.MAPS_ENABLED||GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(this)!=ConnectionResult.SUCCESS){note.setText("Embedded map unavailable on this device. Use Google Maps directions instead.");return;}
        FrameLayout frame=new FrameLayout(this);frame.setId(0x00f00501);root.addView(frame,new LinearLayout.LayoutParams(-1,0,1));
        try{
            MapFragment map=(MapFragment)getFragmentManager().findFragmentByTag("safelink-map");
            if(map==null){map=MapFragment.newInstance();getFragmentManager().beginTransaction().replace(frame.getId(),map,"safelink-map").commit();}
            map.getMapAsync(g->{LatLng point=new LatLng(lat,lng);g.addMarker(new MarkerOptions().position(point).title("Recorded SafeLink position"));g.moveCamera(CameraUpdateFactory.newLatLngZoom(point,16f));});
        }catch(Exception e){note.setText("Embedded map unavailable. Use Google Maps directions instead.");}
    }
}
