import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
    Platform, ScrollView, Linking, Alert, AppState,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import { getCurrentLocation, getDistanceMeters, startLocationTracking, stopLocationTracking } from '../services/location';
import api from '../services/api';

interface Zone {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    radius: number;
}
interface Coordinates {
    latitude: number;
    longitude: number;
}

export default function MapScreen({ navigation }: any) {
    const [location, setLocation] = useState<Coordinates | null>(null);
    const [zones, setZones] = useState<Zone[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [sharing,setSharing]=useState(false),[starting,setStarting]=useState(false),[delivery,setDelivery]=useState('');
    const active=useRef(false),requested=useRef(false);
    const stop=useCallback(()=>{requested.current=false;stopLocationTracking();setSharing(false);setStarting(false)},[]);
    useFocusEffect(useCallback(()=>{active.current=true;const sub=AppState.addEventListener('change',state=>{if(state!=='active')stop()});return()=>{active.current=false;sub.remove();stop()}},[stop]));
    const begin=()=>Alert.alert('Share GPS with SafeLink?','Authorized administrators can see your shared position while this screen is open. Last uploaded positions remain in records.',[{text:'Cancel'},{text:'Share',onPress:async()=>{if(requested.current)return;requested.current=true;setStarting(true);setDelivery('Waiting for GPS upload…');try{const ok=await startLocationTracking(p=>{if(active.current&&requested.current)setLocation(p)},ok=>{if(active.current&&requested.current)setDelivery(ok?'Last upload '+new Date().toLocaleTimeString('en-IN'):'Upload not confirmed')});if(!ok||!requested.current){stop();if(active.current)setDelivery('Location sharing unavailable');return}if(active.current)setSharing(true)}catch{stop();if(active.current)setDelivery('Location sharing unavailable')}finally{if(active.current)setStarting(false)}}}]);

    const refresh = async () => {
        setLoading(true);
        setError('');
        try {
            const coords = await getCurrentLocation();
            setLocation(coords);
            try {
                const response = await api.get('/api/geofence/zones');
                setZones(Array.isArray(response.data) ? response.data : []);
            } catch {
                setZones([]);
            }
        } catch {
            setError('Location permission is required to find your position.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { refresh(); }, []);

    const openMap = async (coords: Coordinates, zoom = 16) => {
        // Google Maps does not require a paid Google Maps key.
        const { latitude, longitude } = coords;
        const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(latitude+','+longitude)}`;
        try {
            await Linking.openURL(url);
        } catch {
            Alert.alert('Map unavailable', 'Could not open Google Maps on this device.');
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.back}>← Back</Text></TouchableOpacity>
                <Text style={styles.title}>Live Location</Text>
                <TouchableOpacity onPress={refresh}><Text style={styles.refresh}>↻</Text></TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.mapCard}>
                    <Text style={styles.mapIcon}>🗺️</Text>
                    <Text style={styles.mapHeading}>Your Current Location</Text>
                    <Text style={styles.helper}>Open your actual GPS position in Google Maps or choose to share it with authorized SafeLink admins.</Text>
                    {loading ? <ActivityIndicator color="#3B82F6" style={{ marginVertical: 18 }} /> : (
                        location ? (
                            <>
                                <Text style={styles.coordinates}>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</Text>
                                <TouchableOpacity style={styles.primaryButton} onPress={() => openMap(location)}>
                                    <Text style={styles.primaryText}>View on Google Maps ↗</Text>
                                </TouchableOpacity>
                            </>
                        ) : <Text style={styles.error}>{error || 'Location not available'}</Text>
                    )}
                </View>

                <TouchableOpacity style={[styles.primaryButton,{backgroundColor:sharing?'#B91C32':'#3882F6',marginTop:0,marginBottom:10}]} disabled={starting} onPress={sharing?stop:begin}><Text style={styles.primaryText}>{starting?'Starting GPS…':sharing?'Stop Live Location Sharing':'Share Live Location'}</Text></TouchableOpacity>
                {!!delivery&&<Text style={styles.helper}>{delivery}</Text>}
                <TouchableOpacity style={[styles.primaryButton,{marginBottom:24}]} onPress={()=>navigation.navigate('Nearby')}><Text style={styles.primaryText}>Nearby Services →</Text></TouchableOpacity>
                <Text style={styles.sectionTitle}>SafeLink safety zones</Text>
                <Text style={styles.helper}>Zones below are created inside SafeLink. They are not official emergency response areas.</Text>
                {zones.length === 0 && !loading && (
                    <Text style={styles.empty}>No safety zones have been configured yet.</Text>
                )}
                {zones.map(zone => {
                    const distance = location ? getDistanceMeters(
                        location.latitude, location.longitude, zone.latitude, zone.longitude,
                    ) : null;
                    return (
                        <TouchableOpacity key={zone.id} style={styles.zone} onPress={() => openMap(zone, 15)}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.zoneName}>{zone.name}</Text>
                                <Text style={styles.zoneMeta}>
                                    Radius {zone.radius}m
                                    {distance !== null ? ` · ${(distance / 1000).toFixed(1)}km away` : ''}
                                </Text>
                            </View>
                            <Text style={styles.arrow}>↗</Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#070913' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 60 : 40,
        paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: '#1A1F35' },
    back: { color: '#3B82F6', fontSize: 16, fontWeight: '600' },
    title: { color: '#fff', fontSize: 18, fontWeight: '700' },
    refresh: { color: '#3B82F6', fontSize: 24 },
    content: { padding: 20, paddingBottom: 50 },
    mapCard: { backgroundColor: '#0B1A30', padding: 24, alignItems: 'center', borderRadius: 20,
        borderWidth: 1, borderColor: '#263148', marginBottom: 30 },
    mapIcon: { fontSize: 76, marginBottom: 14 },
    mapHeading: { fontSize: 20, color: '#fff', fontWeight: '800', textAlign: 'center' },
    helper: { color: '#A1ACC2', fontSize: 13, textAlign: 'center', lineHeight: 20, marginTop: 10 },
    coordinates: { color: '#fff', fontSize: 17, marginTop: 20, fontVariant: ['tabular-nums'] },
    primaryButton: { marginTop: 18, backgroundColor: '#3B82F6', paddingVertical: 15,
        paddingHorizontal: 26, borderRadius: 12, alignSelf: 'stretch' },
    primaryText: { color: '#fff', fontWeight: '700', textAlign: 'center' },
    error: { color: '#FF8181', marginTop: 18, textAlign: 'center' },
    sectionTitle: { color: '#fff', fontSize: 17, fontWeight: '700' },
    empty: { color: '#888', marginTop: 28, textAlign: 'center' },
    zone: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0E1322',
        padding: 18, borderRadius: 13, marginTop: 12, borderWidth: 1, borderColor: '#263148' },
    zoneName: { color: '#fff', fontWeight: '700', fontSize: 15 },
    zoneMeta: { color: '#A1ACC2', marginTop: 6, fontSize: 12 },
    arrow: { color: '#3B82F6', fontSize: 24 },
});
