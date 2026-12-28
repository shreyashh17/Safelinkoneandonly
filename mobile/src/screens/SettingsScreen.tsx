import {theme} from '../theme';
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, Alert, ScrollView } from 'react-native';
import { useAuth } from '../context/AuthContext';

export default function SettingsScreen({ navigation }: any) {
    const { user, logout } = useAuth();

    const handleLogout = () => {
        Alert.alert('Logout', 'Are you sure you want to logout?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Logout', style: 'destructive', onPress: logout },
        ]);
    };

    const items = [
        { icon: '📝', label: 'My Complaints', onPress: () => navigation.navigate('Complaint') },
        { icon: '📍', label: 'Event Mode & Geofencing', onPress: () => navigation.navigate('Event') },
        { icon: '📞', label: 'Emergency Contacts', onPress: () => navigation.navigate('Contacts') },
        { icon: '🔔', label: 'Notifications', onPress: () => Alert.alert('Info', 'Announcements refresh while Home is open.') },
        { icon: '🔒', label: 'Privacy & Security', onPress: () => Alert.alert('Info', 'SafeLink uses HTTPS. Location sharing is optional; last shared positions remain available to authorized admins.') },
        { icon: '📖', label: 'About SafeLink', onPress: () => Alert.alert('SafeLink v1.5', 'Connected safety requests. Not an official emergency dispatch service.') },
    ];

    return (
        <ScrollView style={styles.container} contentContainerStyle={{paddingBottom:40}}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.back}>← Back</Text></TouchableOpacity>
                <Text style={styles.headerTitle}>Your profile</Text>
                <View style={{ width: 60 }} />
            </View>

            {/* Profile Card */}
            <View style={styles.profileCard}>
                <View style={styles.avatar}><Text style={styles.avatarText}>{user?.name?.[0]?.toUpperCase() || '?'}</Text></View>
                <View style={{flex:1}}>
                    <Text style={styles.profileName}>{user?.name}</Text>
                    <Text style={styles.profileEmail}>{user?.email}</Text>
                    <View style={styles.badge}><Text style={styles.badgeText}>{user?.role?.toUpperCase()}</Text></View>
                </View>
            </View>

            {/* Menu Items */}
            <View style={styles.menuCard}>
                {items.map((item, i) => (
                    <TouchableOpacity key={i} style={[styles.menuItem, i < items.length - 1 && styles.menuDivider]} onPress={item.onPress}>
                        <Text style={styles.menuIcon}>{item.icon}</Text>
                        <Text style={styles.menuLabel}>{item.label}</Text>
                        <Text style={styles.menuChevron}>›</Text>
                    </TouchableOpacity>
                ))}
            </View>

            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                <Text style={styles.logoutText}>Sign out</Text>
            </TouchableOpacity>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.bg, padding: 20 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Platform.OS === 'ios' ? 40 : 20, marginBottom: 24 },
    back: { color: theme.blueText, fontSize: 16, fontWeight: '600' },
    headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
    profileCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, borderRadius: 20, padding: 20, marginBottom: 20, gap: 16, borderWidth: 1, borderColor: theme.surface2 },
    avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: theme.blueSolid, alignItems: 'center', justifyContent: 'center' },
    avatarText: { color: '#fff', fontSize: 24, fontWeight: '800' },
    profileName: { color: '#fff', fontWeight: '700', fontSize: 17 },
    profileEmail: { color: theme.muted, fontSize: 13, marginTop: 2 },
    badge: { backgroundColor: '#3B82F622', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6, alignSelf: 'flex-start', borderWidth: 1, borderColor: '#3B82F655' },
    badgeText: { color: theme.blueText, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
    menuCard: { backgroundColor: theme.surface, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: theme.surface2, marginBottom: 20 },
    menuItem: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
    menuDivider: { borderBottomWidth: 1, borderBottomColor: theme.surface2 },
    menuIcon: { fontSize: 20 },
    menuLabel: { flex: 1, color: '#ddd', fontSize: 15 },
    menuChevron: { color: theme.muted, fontSize: 18 },
    logoutBtn: { backgroundColor: '#3B82F622', borderRadius: 14, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#3B82F655' },
    logoutText: { color: theme.blueText, fontWeight: '700', fontSize: 16 },
});
