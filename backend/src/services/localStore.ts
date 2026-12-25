/**
 * SafeLink demo persistence. Local JSON for development, protected Supabase
 * bridge for production. Only the Render backend signs database operations.
 * Do not use this prototype as an emergency dispatch service.
 */
import fs from 'fs';
import path from 'path';
import { generateKeyPairSync, randomUUID, sign } from 'crypto';

type Document = Record<string, any>;
type Collection = Record<string, Document>;
const dir = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), '.data'));
const remoteMode = process.env.DATA_BACKEND === 'supabase';
const cache = new Map<string, Collection>();
const writes = new Map<string, Promise<void>>();
// Ephemeral server-only signing key. The public half is served over HTTPS for
// the pinned Supabase bridge to verify each request; no private key is stored.
const signer = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
export const safelinkPublicKeyBase64 = signer.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
let initialized = false;

function verifyCollection(name: string): void {
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error('Invalid collection name');
}
function collection(name: string): Collection {
  verifyCollection(name);
  if (!cache.has(name)) {
    if (remoteMode) {
      if (!initialized) throw new Error('Supabase store not initialized');
      cache.set(name, {});
    } else {
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, name + '.json');
      cache.set(name, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});
    }
  }
  return cache.get(name)!;
}
function saveLocal(name: string): void {
  const file = path.join(dir, name + '.json');
  const temp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(collection(name), null, 2), 'utf8');
  fs.renameSync(temp, file);
}
async function remote(request: Document): Promise<any> {
  const url = process.env.SUPABASE_STORE_URL;
  if (!url || !/^https:\/\/[^/]+\.supabase\.co\/functions\/v1\/safelink-store$/.test(url)) {
    throw new Error('Supabase bridge is not configured');
  }
  const stamp = Date.now().toString();
  const nonce = randomUUID();
  const payload = JSON.stringify(request);
  const signature = sign('sha256', Buffer.from(stamp + '.' + nonce + '.' + payload), { key: signer.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64');
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-safelink-timestamp': stamp,
      'x-safelink-nonce': nonce,
      'x-safelink-signature': signature,
    },
    body: payload,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Durable storage request failed (' + response.status + ')');
  return response.json();
}

export const localStore = {
  async initialize(): Promise<void> {
    if (initialized) return;
    if (!remoteMode) { initialized = true; return; }
    const response = await remote({ op: 'list' });
    if (!Array.isArray(response.documents)) throw new Error('Invalid database snapshot');
    const next = new Map<string, Collection>();
    for (const row of response.documents) {
      if (!row || typeof row.collection !== 'string' || typeof row.id !== 'string') throw new Error('Invalid stored record');
      verifyCollection(row.collection);
      if (!next.has(row.collection)) next.set(row.collection, {});
      next.get(row.collection)![row.id] = row.body;
    }
    for (const [name, entries] of next) cache.set(name, entries);
    initialized = true;
  },
  async set<T extends object>(name: string, id: string, doc: T): Promise<void> {
    verifyCollection(name);
    const value = structuredClone({ ...doc, _id: id });
    if (remoteMode) {
      const key = name + ':' + id;
      const previous = writes.get(key) || Promise.resolve();
      const current = previous.catch(() => {}).then(async () => {
        await remote({ op: 'set', collection: name, id, body: value });
        collection(name)[id] = value;
      });
      writes.set(key, current);
      try { await current; } finally { if (writes.get(key) === current) writes.delete(key); }
    } else {
      collection(name)[id] = value;
      saveLocal(name);
    }
  },
  get<T>(name: string, id: string): (T & { _id: string }) | null {
    const stored = collection(name)[id];
    return stored ? structuredClone(stored) as (T & { _id: string }) : null;
  },
  where<T>(name: string, field: keyof T, value: unknown): (T & { _id: string })[] {
    return Object.values(collection(name)).filter((doc: any) => {
      if (doc[field] === value) return true;
      return typeof doc[field] === 'string' && typeof value === 'string' &&
        doc[field].trim().toLowerCase() === value.trim().toLowerCase();
    }).map(doc => structuredClone(doc)) as (T & { _id: string })[];
  },
  getAll<T>(name: string, sortField?: keyof T): (T & { _id: string })[] {
    const records = Object.values(collection(name)).map(doc => structuredClone(doc)) as (T & { _id: string })[];
    if (sortField) records.sort((a: any,b: any) => String(b[sortField] ?? '').localeCompare(String(a[sortField] ?? '')));
    return records;
  },
  async update<T>(name: string, id: string, patch: Partial<T>): Promise<void> {
    const existing = this.get<T>(name, id);
    if (existing) await this.set(name, id, { ...existing, ...patch });
  },
  newId(): string { return randomUUID(); },
};
export default localStore;
