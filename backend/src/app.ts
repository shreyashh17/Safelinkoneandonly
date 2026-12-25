import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import 'express-async-errors';
import authRoutes from './routes/auth';
import sosRoutes from './routes/sos';
import complaintRoutes from './routes/complaint';
import locationRoutes from './routes/location';
import geofenceRoutes from './routes/geofence';
import eventRoutes from './routes/event';
import adminRoutes from './routes/admin';
import userRoutes from './routes/user';
import broadcastRoutes from './routes/broadcast';
import { errorHandler } from './middleware/errorHandler';
import { safelinkPublicKeyBase64 } from './services/localStore';

const app = express();
let storageReady = false;
export function markStorageReady(): void { storageReady = true; }
const origins = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || origins.includes(origin) || (process.env.NODE_ENV !== 'production' && /^http:\/\/localhost:\d+$/.test(origin))) callback(null, true);
        else callback(new Error('Origin not allowed'));
    }
}));
app.use(helmet());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.get('/health', (_req, res) => {
    if (!storageReady) { res.status(503).json({ status: 'initializing', service: 'safelink-backend' }); return; }
    res.json({ status: 'ok', service: 'safelink-backend' });
});
// Public key only, never a private credential. Supabase verifies signed backend requests.
app.get('/.well-known/safelink-store-key', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ algorithm: 'ES256', publicKey: safelinkPublicKeyBase64 });
});

app.use((_req, res, next) => {
    if (!storageReady) { res.status(503).json({ error: 'Storage initializing' }); return; }
    next();
});

app.use('/api/auth', authRoutes);
app.use('/api/sos', sosRoutes);
app.use('/api/complaint', complaintRoutes);
app.use('/api/location', locationRoutes);
app.use('/api/geofence', geofenceRoutes);
app.use('/api/event', eventRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/user', userRoutes);
app.use('/api/broadcast', broadcastRoutes);
app.use(errorHandler);
export default app;
