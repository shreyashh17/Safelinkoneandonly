import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import localStore from '../services/localStore';

export interface AuthRequest extends Request {
    user?: { uid: string; email: string; role: string };
}

export function authenticate(req: AuthRequest, res: Response, next: NextFunction): void {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token) { res.status(401).json({ error: 'No token provided' }); return; }
    try {
        const secret = process.env.JWT_SECRET;
        if (!secret) throw new Error('JWT_SECRET must be set');
        const decoded = jwt.verify(token, secret) as { uid: string; email: string; role: string };
        const account = localStore.get<{ uid: string; email: string; role: string }>('users', decoded.uid);
        if (!account) { res.status(401).json({ error: 'Account no longer exists' }); return; }
        req.user = { uid: account.uid, email: account.email, role: account.role };
        next();
    } catch {
        res.status(401).json({ error: 'Invalid or expired token' });
    }
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
    if (req.user?.role !== 'admin') { res.status(403).json({ error: 'Admin access required' }); return; }
    next();
}
