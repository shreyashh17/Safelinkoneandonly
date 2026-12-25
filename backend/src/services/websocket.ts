import { WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';
import jwt from 'jsonwebtoken';
import localStore from './localStore';

const clients = new Map<WebSocket, { uid: string; role: string }>();

export function setupWebSocket(server: WebSocketServer): void {
    server.on('connection', (ws: WebSocket, request: IncomingMessage) => {
        const origin = request.headers.origin;
        const allowed = (process.env.CORS_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
        if (origin && allowed.length && !allowed.includes(origin)) {
            ws.close(1008, 'Origin not allowed'); return;
        }
        // Browser sends JWT as first message (not in URL or server logs).
        const timeout = setTimeout(() => ws.close(1008, 'Authentication required'), 5000);
        ws.on('message', (data) => {
            try {
                const msg = JSON.parse(data.toString());
                if (clients.has(ws)) return;
                if (msg.type !== 'auth' || typeof msg.token !== 'string') throw new Error('Invalid authentication');
                const secret = process.env.JWT_SECRET;
                if (!secret) throw new Error('JWT secret not configured');
                const decoded = jwt.verify(msg.token, secret) as { uid: string };
                const account = localStore.get<{ uid: string; role: string }>('users', decoded.uid);
                if (!account) throw new Error('Unknown account');
                clearTimeout(timeout);
                clients.set(ws, { uid: account.uid, role: account.role });
                ws.send(JSON.stringify({ type: 'connected', message: 'SafeLink WebSocket authenticated' }));
            } catch { ws.close(1008, 'Authentication failed'); }
        });
        ws.on('close', () => { clearTimeout(timeout); clients.delete(ws); });
    });
}

export function broadcast(type: string, payload: object): void {
    const msg = JSON.stringify({ type, payload, timestamp: new Date().toISOString() });
    const isAdminEvent = type !== 'GOV_ALERT';
    clients.forEach((user, ws) => {
        if (ws.readyState === WebSocket.OPEN && (!isAdminEvent || user.role === 'admin')) ws.send(msg);
    });
}
