import WebBackdrop from '../components/WebBackdrop';
import {theme} from '../theme';
import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, Platform, Linking, Alert, AppState, StatusBar, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getCurrentLocation, getDistanceMeters, startLocationTracking, stopLocationTracking } from '../services/location';
import api from '../services/api';
import MapView, { Marker, Circle, PROVIDER_GOOGLE } from 'react-native-maps';

type Coordinates = {latitude:number;longitude:number};
type Zone = Coordinates & {id:string;name:string;radius:number};
const mapsEnabled=Platform.OS==='android'&&process.env.EXPO_PUBLIC_MAPS_ENABLED==='true';
const C={bg:theme.bg,surface:theme.surface,border:theme.borderStrong,white:theme.text,muted:theme.muted,blue:theme.blueText,primary:theme.blueSolid,green:'#6EE7B7'};
const valid=(p:Coordinates)=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180;
const gps=()=>Promise.race([getCurrentLocation(),new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('GPS timed out')),15000))]);

export default function MapScreen({navigation}:any){
 const [position,setPosition]=useState<Coordinates|null>(null),[zones,setZones]=useState<Zone[]>([]);
 const [loading,setLoading]=useState(false),[zoneError,setZoneError]=useState(''),[error,setError]=useState('');
 const [sharing,setSharing]=useState(false),[starting,setStarting]=useState(false),[lastFix,setLastFix]=useState(''),[lastSent,setLastSent]=useState('');
 const mapRef=useRef<MapView>(null);
 const active=useRef(false),session=useRef(0),requested=useRef(false),fixing=useRef(false);
 const stop=useCallback(()=>{requested.current=false;session.current++;stopLocationTracking();setSharing(false);setStarting(false)},[]);
 const read=async()=>{if(fixing.current)return;fixing.current=true;setLoading(true);setError('');
 try{const p=await gps();if(active.current&&valid(p)){setPosition(p);setLastFix(new Date().toLocaleTimeString('en-IN'));}}
 catch{if(active.current)setError('Could not get a fresh GPS fix. Check location permissions and try again.');}
 finally{fixing.current=false;if(active.current)setLoading(false)}};
 useFocusEffect(useCallback(()=>{active.current=true;setLoading(false);setZoneError('');
 api.get('/api/geofence/zones',{timeout:15000}).then(r=>{if(active.current)setZones(Array.isArray(r.data)?r.data.filter((z:Zone)=>valid(z)):[])}).catch(()=>{if(active.current)setZoneError('Safety zones could not be refreshed.');});
 const sub=AppState.addEventListener('change',s=>{if(s!=='active')stop()});
 return()=>{active.current=false;sub.remove();stop()};},[stop]));
 const share=()=>{if(requested.current)return;Alert.alert('Share GPS with SafeLink?','Authorized administrators can view your position while this screen is open. Sharing stops when you leave or open another app. The last recorded position remains saved.',[
 {text:'Cancel',style:'cancel'},{text:'Start sharing',onPress:async()=>{if(!active.current||requested.current)return;requested.current=true;const id=++session.current;setStarting(true);setError('');setLastSent('');
 try{const ok=await startLocationTracking(p=>{if(active.current&&session.current===id){setPosition(p);setLastFix(new Date().toLocaleTimeString('en-IN'));}},delivered=>{if(active.current&&session.current===id){if(delivered){setLastSent(new Date().toLocaleTimeString('en-IN'));setError('')}else setError('GPS upload not confirmed. Check your connection.')}});
 if(session.current!==id)return;if(!ok){stop();setError('GPS permission or service unavailable.');return;}setSharing(true);
 }catch{if(session.current===id){stop();setError('Could not start location sharing.');}}finally{if(active.current&&session.current===id)setStarting(false)}}}
 ])};
 const open=async(q:string,directions=false)=>{try{await Linking.openURL('https://www.google.com/maps/'+(directions?'dir/?api=1&destination=':'search/?api=1&query=')+encodeURIComponent(q))}catch{Alert.alert('Maps unavailable','Open Google Maps or your browser.')}};
 const pin=(p:Coordinates)=>p.latitude+','+p.longitude;
 const nearby=(q:string)=>open(q+(position?' near '+pin(position):' near me'));
 const action=(label:string,fn:()=>void,secondary=false,disabled=false)=><TouchableOpacity accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={fn} style={[s.action,secondary&&s.secondary,disabled&&{opacity:.6}]}><Text style={s.actionText}>{label}</Text></TouchableOpacity>;
 return <View style={s.root}><WebBackdrop/><StatusBar barStyle="light-content" backgroundColor={C.bg}/>
 <View style={s.header}><TouchableOpacity accessibilityLabel="Back" accessibilityRole="button" onPress={()=>navigation.goBack()} style={s.back}><Text style={s.blue}>←</Text></TouchableOpacity><Image source={require('../../assets/icon.png')} style={s.logo}/><View style={{flex:1}}><Text style={s.label}>SAFELINK / CITIZEN</Text><Text style={s.title}>Location center</Text></View></View>
 <ScrollView contentContainerStyle={s.content}>
 <Text style={s.kicker}>LOCATION / PRIVACY</Text><Text style={s.heading}>Know where you are.</Text><Text style={s.muted}>Get a GPS fix, find nearby services and choose when to share your position.</Text>
 <View style={s.card}><View style={s.fixHeader}><View style={s.radar}><Text style={s.radarText}>◎</Text></View><View style={{flex:1}}><Text style={s.kicker}>DEVICE LOCATION</Text><Text style={s.muted}>{position?'GPS fix available':'Awaiting permission or GPS fix'}</Text></View></View><Text style={s.title}>{position?'Last device fix':'Location not requested'}</Text>
 {position&&<><Text style={s.coords}>{position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</Text><Text style={s.muted}>Device fix at {lastFix}</Text></>}
 {mapsEnabled&&position&&<View style={{height:270,borderRadius:16,overflow:'hidden',marginTop:14}}><MapView ref={mapRef} provider={PROVIDER_GOOGLE} style={{flex:1}} initialRegion={{...position,latitudeDelta:.025,longitudeDelta:.025}} loadingEnabled><Marker coordinate={position} title="Your last GPS fix" description={lastFix}/>{zones.filter(z=>Number.isFinite(z.radius)&&z.radius>0).map(z=><Circle key={z.id} center={{latitude:z.latitude,longitude:z.longitude}} radius={z.radius} strokeColor="#3B82F6" fillColor="rgba(59,130,246,.12)"/>)}</MapView></View>}
 {mapsEnabled&&position&&action('Center map on latest GPS',()=>mapRef.current?.animateToRegion({...position,latitudeDelta:.025,longitudeDelta:.025},400),true)}
 {loading&&<ActivityIndicator color={C.blue} style={{marginTop:14}}/>}
 {action(loading?'Finding GPS…':'Refresh my GPS position',read,false,loading)}
 {position&&action('Open position in Google Maps ↗',()=>open(pin(position)),true)}
 <Text style={s.muted}>{mapsEnabled?'In-app map shows your last GPS fix; external directions are also available.':'Google Maps opens externally in this build.'} Reading GPS here does not upload it to SafeLink.</Text></View>
 <View style={s.card}><Text style={[s.kicker,{color:sharing?C.green:C.blue}]}>{sharing?'SHARING ENABLED':'PRIVATE BY DEFAULT'}</Text><Text style={s.title}>Share location with admins</Text><Text style={s.muted}>Foreground sharing only. Leaving this screen or opening Maps stops updates.</Text>
 {lastSent!==''&&<Text style={s.muted}>Last confirmed server upload: {lastSent}</Text>}
 {action(starting?'Starting GPS…':sharing?'Stop sharing':'Start secure sharing',sharing||starting?stop:share,false)}
 {!!error&&<Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}</View>
 <Text style={s.section}>Nearby help</Text><View style={s.card}>{['Police station','Hospital','Fire station'].map(q=><TouchableOpacity key={q} accessibilityRole="button" onPress={()=>nearby(q)} style={s.service}><Text style={s.title}>{q}</Text><Text style={s.blue}>Maps ↗</Text></TouchableOpacity>)}</View>
 <Text style={s.section}>Safety zones</Text><Text style={s.muted}>Configured SafeLink areas, not official dispatch zones.</Text>
 {!!zoneError&&<Text style={s.error}>{zoneError}</Text>}
 {!zones.length&&!zoneError&&<Text style={s.muted}>No configured zones shown.</Text>}
 {zones.map(z=><View key={z.id} style={s.card}><Text style={s.title}>{z.name}</Text><Text style={s.muted}>Radius {z.radius} m{position?' · '+(getDistanceMeters(position.latitude,position.longitude,z.latitude,z.longitude)/1000).toFixed(1)+' km away':''}</Text>{action('Directions in Google Maps ↗',()=>open(pin(z),true),true)}</View>)}
 </ScrollView></View>;
}
const s=StyleSheet.create({fixHeader:{flexDirection:'row',alignItems:'center',gap:12},radar:{width:52,height:52,borderRadius:26,borderWidth:1,borderColor:C.blue,backgroundColor:'#172A4A',alignItems:'center',justifyContent:'center'},radarText:{color:C.blue,fontSize:30},root:{flex:1,backgroundColor:C.bg},header:{paddingTop:(StatusBar.currentHeight||24)+8,paddingHorizontal:18,paddingBottom:14,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:1,borderColor:C.border},back:{width:44,height:44,alignItems:'center',justifyContent:'center'},logo:{width:40,height:40,borderRadius:10},label:{fontSize:10,color:C.blue,fontWeight:'800',letterSpacing:1},content:{padding:18,paddingBottom:40},heading:{fontSize:30,color:C.white,fontWeight:'900',marginVertical:8},kicker:{fontSize:11,color:C.blue,fontWeight:'800',letterSpacing:1},title:{fontSize:17,color:C.white,fontWeight:'800',marginVertical:5},muted:{fontSize:13,color:C.muted,lineHeight:20,marginTop:6},card:{marginTop:14,padding:16,backgroundColor:C.surface,borderWidth:1,borderColor:C.border,borderRadius:20},coords:{fontSize:19,color:C.white,fontWeight:'700',marginTop:8},action:{backgroundColor:C.primary,borderRadius:13,minHeight:48,justifyContent:'center',padding:12,marginTop:12},secondary:{backgroundColor:C.surface,borderWidth:1,borderColor:C.border},actionText:{color:C.white,fontSize:14,fontWeight:'800',textAlign:'center'},section:{fontSize:20,fontWeight:'800',color:C.white,marginTop:24},service:{minHeight:54,flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderColor:C.border,gap:12},blue:{color:C.blue,fontWeight:'800'},error:{color:'#FFD085',fontSize:13,lineHeight:20,marginTop:10}});
