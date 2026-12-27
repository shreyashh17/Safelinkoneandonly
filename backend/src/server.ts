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
  // First deploy after key stabilization can briefly overlap with an older
  // instance that publishes a different public key. Keep the public-key route
  // available while retrying until Render switches traffic to this instance.
  const hydrate = async () => {
    const deadline = Date.now() + 180000;
    let attempt = 0;
    for (;;) {
      try {
        await localStore.initialize();
        markStorageReady();
        console.log('SafeLink storage ready');
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown storage error';
        if (Date.now() > deadline) {
          console.error('SafeLink storage initialization failed:', message);
          process.exitCode = 1;
          server.close();
          return;
        }
        const delay = Math.min(2000 + attempt * 1000, 10000);
        console.warn('SafeLink storage not ready; retrying:', message);
        await new Promise(resolve => setTimeout(resolve, delay));
        attempt++;
      }
    }
  };
  hydrate().catch(error => { console.error('SafeLink initialization failed:', error); process.exit(1); });
});
