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

/** Records a SafeLink request, not an official dispatch. */
export async function triggerSOS(type:SOSType='SOS',message='Citizen requests assistance'):Promise<string>{
 await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(()=>{});
 const location=await Promise.race([getCurrentLocation().catch(()=>null),new Promise<null>(r=>setTimeout(()=>r(null),12000))]);
 try{const res=await api.post('/api/sos/trigger',{...(location||{}),message,type});if(!res.data?.alertId)throw Error('Missing reference');return res.data.alertId;}
 catch{throw Error('Delivery not confirmed. Check SOS history before retrying. For urgent help call 112.')}
}
export function callEmergencyService(type:SOSType):void{Linking.openURL('tel:'+EMERGENCY_NUMBERS[type]).catch(()=>{});}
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
