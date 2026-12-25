import { Router } from 'express';
import multer from 'multer';
import fs from 'fs/promises';
import { authenticate, AuthRequest } from '../middleware/auth';
import localStore from '../services/localStore';
import { transcribeAudio, detectDistress } from '../services/whisper';
import { broadcast } from '../services/websocket';

const upload = multer({ dest: process.env.UPLOAD_DIR || '/tmp/safelink-uploads', limits: { fileSize: 12 * 1024 * 1024 } });
const router = Router();

router.post('/submit', authenticate, async (req: AuthRequest, res) => {
    const { text, latitude, longitude, category = 'general' } = req.body;
    if (typeof text !== 'string' || !text.trim()) { res.status(400).json({ error: 'Complaint text is required' }); return; }
    const uid = req.user!.uid;
    const distress = detectDistress(text);
    const complaint = { uid, text, category, latitude, longitude, status: 'open', createdAt: new Date().toISOString(), distress };
    const id = localStore.newId();
    await localStore.set('complaints', id, { ...complaint, id });
    broadcast('NEW_COMPLAINT', { id, ...complaint });
    res.status(201).json({ id, complaint, distress });
});

router.post('/transcribe', authenticate, upload.single('audio'), async (req: AuthRequest, res) => {
    if (!req.file) { res.status(400).json({ error: 'No audio file provided' }); return; }
    try {
        if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY.startsWith('your_')) {
            res.status(503).json({ error: 'Audio transcription is not configured; please type your complaint manually' });
            return;
        }
        const transcript = await transcribeAudio(req.file.path);
        res.json({ transcript, distress: detectDistress(transcript) });
    } catch {
        res.status(502).json({ error: 'Audio transcription failed; please type your complaint manually' });
    } finally {
        await fs.unlink(req.file.path).catch(() => {});
    }
});

router.get('/', authenticate, async (req: AuthRequest, res) => {
    if (req.user?.role !== 'admin') { res.status(403).json({ error: 'Admin access required' }); return; }
    res.json(localStore.getAll('complaints', 'createdAt'));
});

export default router;
