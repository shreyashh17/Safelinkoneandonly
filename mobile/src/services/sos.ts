import api from './api';
import { getCurrentLocation } from './location';
import * as Haptics from 'expo-haptics';
import { Linking } from 'react-native';

export type SOSType = 'SOS' | 'POLICE' | 'AMBULANCE' | 'FIRE';

const EMERGENCY_NUMBERS: Record<SOSType, string> = {
    SOS: '112',
    POLICE: '100',
    AMBULANCE: '108',
    FIRE: '101',
};

/**
 * Sends a DEMO alert into SafeLink's own admin portal only.
 * Does not dispatch emergency responders or send a real SMS.
 * Never silently turn a failed demo request into a real emergency SMS.
 */
export async function triggerSOS(type: SOSType = 'SOS', message = 'SafeLink demo alert'): Promise<string> {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});

    let location: { latitude: number; longitude: number } | null = null;
    try {
        location = await getCurrentLocation();
    } catch {
        throw new Error('Location permission or GPS unavailable. Cannot send a location-based demo alert.');
    }

    try {
        const res = await api.post('/api/sos/trigger', { ...location, message, type });
        if (!res.data?.alertId) throw new Error('Server returned no alert ID');
        return res.data.alertId;
    } catch {
        throw new Error('SafeLink demo alert could not reach the server. No emergency service was contacted.');
    }
}

export function callEmergencyService(type: SOSType): void {
    // Actual calling is a separate user action, confirmed by the operating system.
    const number = EMERGENCY_NUMBERS[type];
    Linking.openURL(`tel:${number}`);
}

export async function findNearestEmergencyStation(type: string): Promise<any | null> {
    try {
        const location = await getCurrentLocation();
        const res = await api.get('/api/location/nearest', {
            params: { ...location, type: type.toLowerCase() },
        });
        return res.data?.closest || null;
    } catch {
        return null;
    }
}

export async function getSavedAlerts(): Promise<any[]> {
    try {
        const res = await api.get('/api/user/alerts');
        return res.data;
    } catch {
        return [];
    }
}
