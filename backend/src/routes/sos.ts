import { Router } from 'express';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';
import localStore from '../services/localStore';
import { broadcast } from '../services/websocket';

const router = Router();

/* ── SOS Trigger ─────────────────────────────────────────────────────────── */
router.post('/trigger', authenticate, async (req: AuthRequest, res) => {
    const { latitude, longitude, message = 'SOS triggered', type = 'SOS' } = req.body;
    if (typeof message !== 'string' || message.length > 2000 || !['SOS','POLICE','AMBULANCE','FIRE'].includes(type)) { res.status(400).json({error:'Invalid SOS request'}); return; }
    const hasLocation = latitude !== undefined && longitude !== undefined && latitude !== null && longitude !== null;
    if (hasLocation && (typeof latitude !== 'number' || typeof longitude !== 'number' || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180)) {res.status(400).json({error:'Invalid GPS coordinates'});return;}
    const uid = req.user!.uid;
    const alertId = localStore.newId();

    const alert = {
        id: alertId, uid, type, message, latitude:hasLocation?latitude:null, longitude:hasLocation?longitude:null,
        status: 'active', timestamp: new Date().toISOString(),
    };

    await localStore.set('alerts', alertId, alert);
    broadcast('SOS_ALERT', alert);

    // Confirm the durable SafeLink record, not an official dispatch.
    // Never automatically send a dispatch request to unverified station numbers.
    res.status(201).json({ success: true, alertId, alert, smsSent:false, policeSmsResult:'unavailable' });
});
router.post('/:alertId/acknowledge', authenticate, requireAdmin, async (req: AuthRequest, res) => {
    const id=String(req.params.alertId);
    const alert=localStore.get<any>('alerts',id);
    if(!alert){res.status(404).json({error:'Alert not found'});return;}
    if(alert.status!=='active'){res.status(409).json({error:'Alert already closed'});return;}
    const acknowledgedAt=alert.acknowledgedAt || new Date().toISOString();
    if(!alert.acknowledgedAt)await localStore.update('alerts',id,{acknowledgedAt,acknowledgedBy:req.user!.uid});
    broadcast('ALERT_ACKNOWLEDGED',{alertId:id,acknowledgedAt});
    res.json({success:true,acknowledgedAt});
});

/* ── Resolve Alert ─────────────────────────────────────────────────────────── */
router.patch('/:alertId/resolve', authenticate, requireAdmin, async (req: AuthRequest, res) => {
    const id = String(req.params['alertId']);
    if (!localStore.get('alerts', id)) { res.status(404).json({ error: 'Alert not found' }); return; }
    await localStore.update('alerts', id, { status: 'resolved', resolvedAt:new Date().toISOString(), resolvedBy:req.user!.uid });
    broadcast('ALERT_RESOLVED', { alertId: id });
    res.json({ success: true });
});

/* ── Log emergency call attempt ────────────────────────────────────────────── */
router.post('/emergency-call', authenticate, async (req: AuthRequest, res) => {
    const { serviceType, stationName, stationPhone, latitude, longitude, distance } = req.body;
    const uid = req.user!.uid;
    const callId = localStore.newId();
    const callLog = {
        id: callId, uid, serviceType, stationName, stationPhone,
        latitude, longitude, distance,
        timestamp: new Date().toISOString(),
    };
    await localStore.set('emergency_calls', callId, callLog);
    broadcast('EMERGENCY_CALL', callLog);
    res.status(201).json({ success: true, callId });
});

export default router;
