import { ErrorRequestHandler } from 'express';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error('SafeLink request failed:', err.message);
    const isCors = err?.message === 'Origin not allowed';
    res.status(isCors ? 403 : 500).json({ error: isCors ? 'Origin not allowed' : 'Internal server error' });
};
