import * as Location from 'expo-location';
import api from './api';

let locationWatcher: Location.LocationSubscription | null = null;
let generation=0;
let lastKnownLocation: { latitude: number; longitude: number } | null = null;

export async function requestLocationPermission(): Promise<boolean> {
    const { status } = await Location.requestForegroundPermissionsAsync();
    return status === 'granted';
}

export async function getCurrentLocation(): Promise<{ latitude: number; longitude: number }> {
    const permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
        const granted = await requestLocationPermission();
        if (!granted) throw new Error('Location permission denied');
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    lastKnownLocation = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
    return lastKnownLocation;
}

export function getLastKnownLocation() {
    return lastKnownLocation;
}

export async function startLocationTracking(onUpdate:(loc:{latitude:number;longitude:number})=>void,onDelivery?:(ok:boolean)=>void):Promise<boolean>{
 stopLocationTracking(); const g=generation;
 if(!(await requestLocationPermission())||g!==generation)return false;
 let sending=false;
 const w=await Location.watchPositionAsync({accuracy:Location.Accuracy.High,timeInterval:10000,distanceInterval:15},async l=>{
 if(g!==generation)return;const coords={latitude:l.coords.latitude,longitude:l.coords.longitude};lastKnownLocation=coords;onUpdate(coords);if(sending)return;sending=true;
 try{await api.post('/api/location/update',{...coords,accuracy:l.coords.accuracy});if(g===generation)onDelivery?.(true)}catch{if(g===generation)onDelivery?.(false)}finally{sending=false}});
 if(g!==generation){w.remove();return false}locationWatcher=w;return true;
}
export function stopLocationTracking():void{generation++;locationWatcher?.remove();locationWatcher=null;}

// Haversine distance in meters
export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
