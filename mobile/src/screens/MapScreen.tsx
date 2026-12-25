import React, { useEffect, useState } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
    Platform, ScrollView, Linking, Alert,
} from 'react-native';
import { getCurrentLocation, getDistanceMeters } from '../services/location';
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
        // OpenStreetMap does not require a paid Google Maps key.
        const { latitude, longitude } = coords;
        const url = `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=${zoom}/${latitude}/${longitude}`;
        try {
            await Linking.openURL(url);
        } catch {
            Alert.alert('Map unavailable', 'Could not open OpenStreetMap on this device.');
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.back}>← Back</Text></TouchableOpacity>
                <Text style={styles.title}>Your Location</Text>
                <TouchableOpacity onPress={refresh}><Text style={styles.refresh}>↻</Text></TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.mapCard}>
                    <Text style={styles.mapIcon}>🗺️</Text>
                    <Text style={styles.mapHeading}>Explore with OpenStreetMap</Text>
                    <Text style={styles.helper}>Open your location in a map without a paid API key.</Text>
                    {loading ? <ActivityIndicator color="#FF3B3B" style={{ marginVertical: 18 }} /> : (
                        location ? (
                            <>
                                <Text style={styles.coordinates}>{location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}</Text>
                                <TouchableOpacity style={styles.primaryButton} onPress={() => openMap(location)}>
                                    <Text style={styles.primaryText}>Open My Location ↗</Text>
                                </TouchableOpacity>
                            </>
                        ) : <Text style={styles.error}>{error || 'Location not available'}</Text>
                    )}
                </View>

                <Text style={styles.sectionTitle}>SafeLink demo zones</Text>
                <Text style={styles.helper}>Zones below are created inside SafeLink. They are not official emergency response areas.</Text>
                {zones.length === 0 && !loading && (
                    <Text style={styles.empty}>No demo zones have been configured yet.</Text>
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
    container: { flex: 1, backgroundColor: '#0A0E1A' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 60 : 40,
        paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: '#1A1F35' },
    back: { color: '#FF3B3B', fontSize: 16, fontWeight: '600' },
    title: { color: '#fff', fontSize: 18, fontWeight: '700' },
    refresh: { color: '#FF3B3B', fontSize: 24 },
    content: { padding: 20, paddingBottom: 50 },
    mapCard: { backgroundColor: '#151928', padding: 24, alignItems: 'center', borderRadius: 20,
        borderWidth: 1, borderColor: '#263148', marginBottom: 30 },
    mapIcon: { fontSize: 54, marginBottom: 14 },
    mapHeading: { fontSize: 20, color: '#fff', fontWeight: '800', textAlign: 'center' },
    helper: { color: '#A1ACC2', fontSize: 13, textAlign: 'center', lineHeight: 20, marginTop: 10 },
    coordinates: { color: '#fff', fontSize: 17, marginTop: 20, fontVariant: ['tabular-nums'] },
    primaryButton: { marginTop: 18, backgroundColor: '#FF3B3B', paddingVertical: 15,
        paddingHorizontal: 26, borderRadius: 12, alignSelf: 'stretch' },
    primaryText: { color: '#fff', fontWeight: '700', textAlign: 'center' },
    error: { color: '#FF8181', marginTop: 18, textAlign: 'center' },
    sectionTitle: { color: '#fff', fontSize: 17, fontWeight: '700' },
    empty: { color: '#888', marginTop: 28, textAlign: 'center' },
    zone: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#151928',
        padding: 18, borderRadius: 13, marginTop: 12, borderWidth: 1, borderColor: '#263148' },
    zoneName: { color: '#fff', fontWeight: '700', fontSize: 15 },
    zoneMeta: { color: '#A1ACC2', marginTop: 6, fontSize: 12 },
    arrow: { color: '#FF3B3B', fontSize: 24 },
});
