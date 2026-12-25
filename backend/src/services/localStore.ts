/**
 * Development/demo JSON store. For a single Render instance, attach a persistent
 * disk and set DATA_DIR=/var/data/safelink. This is NOT a multi-instance database.
 * Do not use for real emergency dispatch or sensitive production records.
 */
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), '.data'));
fs.mkdirSync(DATA_DIR, { recursive: true });

function collectionFile(name: string): string {
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error('Invalid collection name');
    return path.join(DATA_DIR, `${name}.json`);
}
function readCollection<T>(name: string): Record<string, T> {
    const file = collectionFile(name);
    if (!fs.existsSync(file)) return {};
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
}
function writeCollection<T>(name: string, data: Record<string, T>): void {
    const file = collectionFile(name);
    const temporary = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(temporary, file);
}
export const localStore = {
    set<T extends object>(collection: string, id: string, doc: T): void {
        const col = readCollection<T>(collection);
        col[id] = { ...doc, _id: id };
        writeCollection(collection, col);
    },
    get<T>(collection: string, id: string): (T & { _id: string }) | null {
        return (readCollection<T>(collection)[id] as (T & { _id: string })) ?? null;
    },
    where<T>(collection: string, field: keyof T, value: unknown): (T & { _id: string })[] {
        return Object.values(readCollection<T>(collection)).filter((doc: any) => {
            if (doc[field] === value) return true;
            return typeof doc[field] === 'string' && typeof value === 'string' &&
                doc[field].trim().toLowerCase() === value.trim().toLowerCase();
        }) as (T & { _id: string })[];
    },
    getAll<T>(collection: string, sortField?: keyof T): (T & { _id: string })[] {
        const docs = Object.values(readCollection<T>(collection)) as any[];
        if (sortField) {
            docs.sort((a, b) => String(b[sortField] ?? '').localeCompare(String(a[sortField] ?? '')));
        }
        return docs;
    },
    update<T>(collection: string, id: string, patch: Partial<T>): void {
        const col = readCollection<T>(collection);
        if (col[id]) { col[id] = { ...col[id], ...patch }; writeCollection(collection, col); }
    },
    newId(): string { return randomUUID(); },
};
export default localStore;
