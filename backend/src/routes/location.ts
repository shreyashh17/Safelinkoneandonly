import { Router, Request, Response } from 'express';
import { authenticate, requireAdmin, AuthRequest } from '../middleware/auth';
import localStore from '../services/localStore';
import { broadcast } from '../services/websocket';
import { findNearestStations } from '../services/stationFinder';

const router = Router();

// ── Update Location (Real-time tracking) ──────────────────────────────────────
router.post('/update', authenticate, async (req: AuthRequest, res: Response) => {
    const { latitude, longitude, accuracy } = req.body;
    const uid = req.user!.uid;
    if(typeof latitude !== 'number' || typeof longitude !== 'number' || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180){res.status(400).json({error:'Invalid GPS coordinates'});return;}
    const locationData = {
        uid,
        latitude,
        longitude,
        accuracy: accuracy || 0,
        updatedAt: new Date().toISOString(),
    };

    await localStore.set('locations', uid, locationData);
    broadcast('LOCATION_UPDATE', locationData);
    res.json({ success: true, location: locationData });
});

// ── Active Locations (Admin feed) ─────────────────────────────────────────────
router.get('/active', authenticate, requireAdmin, async (_req, res: Response) => {
    res.json(localStore.getAll('locations'));
});

// ── Real-Time Nearest Stations (Police, Ambulance, Fire, Disaster, etc.) ──────
async function handleNearestStations(req: Request, res: Response) {
    try {
        let lat = parseFloat((req.query.latitude || req.body?.latitude || '') as string);
        let lng = parseFloat((req.query.longitude || req.body?.longitude || '') as string);
        const type = (req.query.type || req.body?.type || 'police') as string;

        // Fallback to recent known location if lat/lng is 0 or NaN
        if (isNaN(lat) || isNaN(lng) || (lat === 0 && lng === 0)) {
            res.status(400).json({ error: 'Valid latitude and longitude are required' });
            return;
        }

        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            res.status(400).json({ error: 'Coordinates out of range' }); return;
        }
        const stations = await findNearestStations(lat, lng, type);
        res.json({
            success: true,
            userLocation: { latitude: lat, longitude: lng },
            serviceType: type,
            count: stations.length,
            closest: stations[0] || null,
            stations,
        });
    } catch (err: any) {
        res.status(500).json({ error: 'Failed to find nearest stations', details: err.message });
    }
}

router.get('/nearest', handleNearestStations);
router.post('/nearest', handleNearestStations);

export default router;
