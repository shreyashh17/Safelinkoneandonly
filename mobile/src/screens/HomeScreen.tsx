import React, { useEffect, useRef, useState } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet, Alert, Animated,
    StatusBar, ScrollView, Platform, Vibration, Linking,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { triggerSOS, callEmergencyService, findNearestEmergencyStation, SOSType } from '../services/sos';
import { startLocationTracking, stopLocationTracking } from '../services/location';
import api from '../services/api';

const EMERGENCY_SERVICES = [
    { type: 'POLICE' as SOSType, label: 'Police', emoji: '🚔', color: '#3B82F6' },
    { type: 'AMBULANCE' as SOSType, label: 'Ambulance', emoji: '🚑', color: '#10B981' },
    { type: 'FIRE' as SOSType, label: 'Fire', emoji: '🚒', color: '#F59E0B' },
];

export default function HomeScreen({ navigation }: any) {
    const { user } = useAuth();
    const [sosActive, setSosActive] = useState(false);
    const [sharedUpdates, setSharedUpdates] = useState<Array<{ id: string; title: string; message: string; severity?: string; timestamp?: string }>>([]);
    const [myAlerts, setMyAlerts] = useState<Array<{ id: string; type?: string; status?: string; timestamp?: string }>>([]);
    const [syncError, setSyncError] = useState(false);
    const loadShared = async () => {
        try {
            const [updates, alerts] = await Promise.all([
                api.get('/api/broadcast'),
                api.get('/api/user/alerts'),
            ]);
            setSharedUpdates(Array.isArray(updates.data) ? updates.data.slice(0, 3) : []);
            setMyAlerts(Array.isArray(alerts.data) ? alerts.data.slice(0, 3) : []);
            setSyncError(false);
        } catch { setSyncError(true); }
    };

    useEffect(() => {
        loadShared();
        const timer = setInterval(loadShared, 15000);
        return () => clearInterval(timer);
    }, []);
    const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
    const pulseAnim = useRef(new Animated.Value(1)).current;
    const glowAnim = useRef(new Animated.Value(0.4)).current;

    useEffect(() => {
        startLocationTracking(setLocation);
        // Idle glow pulse on SOS button
        Animated.loop(
            Animated.sequence([
                Animated.timing(glowAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
                Animated.timing(glowAnim, { toValue: 0.4, duration: 1200, useNativeDriver: true }),
            ])
        ).start();
        return () => stopLocationTracking();
    }, []);

    const handleSOS = async () => {
        if (sosActive) return;
        setSosActive(true);
        Vibration.vibrate([0, 500, 200, 500, 200, 500]);
        // Animate press
        Animated.sequence([
            Animated.timing(pulseAnim, { toValue: 0.88, duration: 120, useNativeDriver: true }),
            Animated.timing(pulseAnim, { toValue: 1, duration: 120, useNativeDriver: true }),
        ]).start();

        Alert.alert(
            '🚨 SEND SOS?',
            'Demo only: saves an alert and GPS location to the SafeLink admin dashboard. No police, ambulance or emergency service is contacted.',
            [
                { text: 'Cancel', style: 'cancel', onPress: () => setSosActive(false) },
                {
                    text: 'Send Demo SOS', style: 'destructive',
                    onPress: async () => {
                        try {
                            await triggerSOS('SOS', `EMERGENCY! User ${user?.name} needs help!`);
                            await loadShared();
                            Alert.alert('Demo alert saved', 'The SafeLink demo dashboard received the alert. Real emergency services were NOT notified.');
                        } catch (e: any) {
                            Alert.alert('Demo alert failed', e.message || 'No alert was sent.');
                        } finally {
                            setSosActive(false);
                        }
                    },
                },
            ]
        );
    };

    const handleEmergencyCall = async (type: SOSType, label: string) => {
        try {
            const nearest = await findNearestEmergencyStation(type);
            if (nearest && nearest.name) {
                Alert.alert(
                    `Nearest ${label} Station`,
                    `📍 ${nearest.name}\n📏 ${nearest.formattedDistance || `${(nearest.distance / 1000).toFixed(1)} km`} away\n📞 ${nearest.phone}`,
                    [
                        { text: 'Cancel', style: 'cancel' },
                        { text: `Call (${nearest.phone})`, onPress: () => Linking.openURL(`tel:${nearest.phone}`) },
                    ]
                );
                return;
            }
        } catch { }
        Alert.alert(`Call ${label}?`, `This will call ${label} directly.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: `Call ${label}`, onPress: () => callEmergencyService(type) },
        ]);
    };

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor="#0A0E1A" />

            {/* Header */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.greeting}>Welcome, {user?.name?.split(' ')[0]} 👋</Text>
                    <Text style={styles.headerSub}>
                        {location ? `📍 Location active` : '📍 Acquiring location...'}
                    </Text>
                </View>
                <TouchableOpacity style={styles.profileBtn} onPress={() => navigation.navigate('Settings')}>
                    <Text style={styles.profileIcon}>⚙️</Text>
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                {/* SOS Button */}
                <View style={styles.sosContainer}>
                    <Animated.View style={[styles.sosGlow, { opacity: glowAnim }]} />
                    <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                        <TouchableOpacity style={styles.sosButton} onPress={handleSOS} activeOpacity={0.85}>
                            <Text style={styles.sosText}>SOS</Text>
                            <Text style={styles.sosSubText}>Demo Alert</Text>
                        </TouchableOpacity>
                    </Animated.View>
                    <Text style={styles.sosHint}>Test mode only — alerts stay inside SafeLink</Text>
                </View>

                {/* Emergency Services */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Quick Emergency Call</Text>
                    <View style={styles.serviceRow}>
                        {EMERGENCY_SERVICES.map((s) => (
                            <TouchableOpacity
                                key={s.type}
                                style={[styles.serviceCard, { backgroundColor: s.color + '22', borderColor: s.color }]}
                                onPress={() => handleEmergencyCall(s.type, s.label)}>
                                <Text style={styles.serviceEmoji}>{s.emoji}</Text>
                                <Text style={[styles.serviceLabel, { color: s.color }]}>{s.label}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Quick Actions */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Quick Actions</Text>
                    <View style={styles.actionGrid}>
                        <TouchableOpacity style={styles.actionCard} onPress={() => navigation.navigate('Complaint')}>
                            <Text style={styles.actionIcon}>📝</Text>
                            <Text style={styles.actionLabel}>File Complaint</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.actionCard} onPress={() => navigation.navigate('Event')}>
                            <Text style={styles.actionIcon}>📍</Text>
                            <Text style={styles.actionLabel}>Event Mode</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.actionCard} onPress={() => navigation.navigate('Map')}>
                            <Text style={styles.actionIcon}>🗺️</Text>
                            <Text style={styles.actionLabel}>My Location</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.actionCard} onPress={() => navigation.navigate('Settings')}>
                            <Text style={styles.actionIcon}>👤</Text>
                            <Text style={styles.actionLabel}>Profile</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Admin-to-citizen updates from the same Render / Supabase system */}
                <View style={styles.section}>
                    <View style={styles.sharedHeading}>
                        <Text style={styles.sectionTitle}>SafeLink Updates</Text>
                        <TouchableOpacity onPress={loadShared}><Text style={styles.sharedRefresh}>↻ Refresh</Text></TouchableOpacity>
                    </View>
                    {sharedUpdates.length === 0 && <Text style={styles.sharedEmpty}>
                        {syncError ? 'Updates are temporarily unavailable. Pull again when online.' : 'No admin announcements yet.'}
                    </Text>}
                    {sharedUpdates.map(update => (
                        <View key={update.id} style={styles.sharedCard}>
                            <Text style={styles.sharedTag}>{(update.severity || 'info').toUpperCase()} · DEMO ANNOUNCEMENT</Text>
                            <Text style={styles.sharedTitle}>{update.title}</Text>
                            <Text style={styles.sharedBody}>{update.message}</Text>
                            <Text style={styles.sharedDate}>{update.timestamp ? new Date(update.timestamp).toLocaleString('en-IN') : ''}</Text>
                        </View>
                    ))}
                </View>
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>My Recent SOS Status</Text>
                    {myAlerts.length === 0 && <Text style={styles.sharedEmpty}>No demo SOS alerts on your account.</Text>}
                    {myAlerts.map(alert => (
                        <View key={alert.id} style={styles.statusCard}>
                            <Text style={styles.statusCardTitle}>{alert.type || 'SOS'} · {alert.status === 'resolved' ? 'Resolved in demo' : 'Active demo alert'}</Text>
                            <Text style={styles.sharedDate}>{alert.timestamp ? new Date(alert.timestamp).toLocaleString('en-IN') : ''}</Text>
                        </View>
                    ))}
                    <Text style={styles.sharedWarning}>Only demo status. “Resolved” does not mean emergency responders attended.</Text>
                </View>

                {/* Status Banner */}
                <View style={styles.statusBanner}>
                    <Text style={styles.statusDot}>🟢</Text>
                    <Text style={styles.statusText}>Demo mode: location is shared while this screen is open</Text>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0A0E1A' },
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 60 : 40, paddingBottom: 16,
        borderBottomWidth: 1, borderBottomColor: '#1A1F35',
    },
    greeting: { fontSize: 18, fontWeight: '700', color: '#fff' },
    headerSub: { fontSize: 12, color: '#10B981', marginTop: 2 },
    profileBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1F35', borderRadius: 20 },
    profileIcon: { fontSize: 18 },
    scroll: { flexGrow: 1, padding: 20, paddingBottom: 32 },
    sosContainer: { alignItems: 'center', marginVertical: 28, position: 'relative' },
    sosGlow: {
        position: 'absolute', width: 220, height: 220, borderRadius: 110,
        backgroundColor: '#FF3B3B', top: -10,
    },
    sosButton: {
        width: 200, height: 200, borderRadius: 100, backgroundColor: '#FF3B3B',
        alignItems: 'center', justifyContent: 'center',
        shadowColor: '#FF3B3B', shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.9, shadowRadius: 30, elevation: 20,
        borderWidth: 4, borderColor: '#FF6B6B',
    },
    sosText: { fontSize: 42, fontWeight: '900', color: '#fff', letterSpacing: 4 },
    sosSubText: { fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 4 },
    sosHint: { color: '#555', fontSize: 13, marginTop: 16, textAlign: 'center' },
    section: { marginBottom: 24 },
    sectionTitle: { fontSize: 16, fontWeight: '700', color: '#fff', marginBottom: 12 },
    serviceRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
    serviceCard: {
        flex: 1, alignItems: 'center', paddingVertical: 16, borderRadius: 14, borderWidth: 1.5,
    },
    serviceEmoji: { fontSize: 28 },
    serviceLabel: { fontSize: 12, fontWeight: '700', marginTop: 6 },
    actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    actionCard: {
        width: '47%', backgroundColor: '#151928', borderRadius: 14, padding: 16,
        alignItems: 'center', borderWidth: 1, borderColor: '#1E2438',
    },
    actionIcon: { fontSize: 28 },
    actionLabel: { fontSize: 13, color: '#ccc', marginTop: 8, fontWeight: '600', textAlign: 'center' },
    sharedHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    sharedRefresh: { color: '#60A5FA', fontWeight: '700', fontSize: 12, marginBottom: 12 },
    sharedEmpty: { color: '#8A9AB4', fontSize: 13, paddingVertical: 12 },
    sharedCard: { backgroundColor: '#15223C', borderWidth: 1, borderColor: '#334A6A', borderRadius: 13, padding: 15, marginBottom: 10 },
    sharedTag: { color: '#60A5FA', fontSize: 10, fontWeight: '800', letterSpacing: .5, marginBottom: 7 },
    sharedTitle: { color: '#fff', fontSize: 15, fontWeight: '800', marginBottom: 6 },
    sharedBody: { color: '#CED8E9', fontSize: 13, lineHeight: 20 },
    sharedDate: { color: '#8B9DB8', fontSize: 11, marginTop: 8 },
    statusCard: { backgroundColor: '#15221C', borderWidth: 1, borderColor: '#295343', borderRadius: 13, padding: 14, marginBottom: 9 },
    statusCardTitle: { color: '#86EFAC', fontSize: 13, fontWeight: '800' },
    sharedWarning: { color: '#8B9DB8', fontSize: 11, lineHeight: 18, marginTop: 4 },
    statusBanner: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: '#0D2218',
        borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#0D4A2A',
    },
    statusDot: { fontSize: 14, marginRight: 10 },
    statusText: { color: '#10B981', fontSize: 13, flex: 1 },
});
