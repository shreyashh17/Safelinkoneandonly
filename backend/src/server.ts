import 'dotenv/config';
import http from 'http';
import { WebSocketServer } from 'ws';
import app, { markStorageReady } from './app';
import localStore from './services/localStore';
import { setupWebSocket } from './services/websocket';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
}
if (process.env.NODE_ENV === 'production' && !process.env.CORS_ORIGINS) {
    throw new Error('CORS_ORIGINS must list your deployed frontend URLs');
}
const port = Number(process.env.PORT) || 5000;
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
setupWebSocket(wss);
server.listen(port, '0.0.0.0', () => {
  console.log(`SafeLink backend listening on ${port}, awaiting storage`);
  localStore.initialize()
    .then(() => { markStorageReady(); console.log('SafeLink storage ready'); })
    .catch(error => { console.error('SafeLink storage initialization failed:', error.message); process.exit(1); });
});
