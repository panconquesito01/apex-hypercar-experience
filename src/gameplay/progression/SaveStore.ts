import { checksum, migrate, SAVE_VERSION, type SaveFile } from './profile';
const DB = 'apex-hypercar', STORE = 'saves', MAIN = 'main', BACKUP = 'backup';
const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('IndexedDB')); });
/** Guardado en IndexedDB con suma de comprobación y copia anterior; si el principal falla, recupera la copia. */
export class SaveStore {
  private db: IDBDatabase | null = null; private timer = 0; private queue: Promise<void> = Promise.resolve(); lastError: string | null = null; recovered = false;
  async open(): Promise<void> { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); }; this.db = await req(r); this.db.onversionchange = () => { this.db?.close(); this.db = null; }; }
  private async get(k: string): Promise<unknown> { return this.db ? req(this.db.transaction(STORE).objectStore(STORE).get(k)) : undefined; }
  async load(): Promise<SaveFile | null> {
    for (const k of [MAIN, BACKUP]) { const raw = await this.get(k); if (raw === undefined) continue; try { const r = raw as SaveFile; if (r.checksum && r.version === SAVE_VERSION && r.checksum !== checksum(r)) throw new Error('suma de comprobación incorrecta'); const s = migrate(raw); this.recovered = k === BACKUP; return s; } catch (e) { console.warn(`[guardado] ${k} ilegible:`, e); } } return null;
  }
  save(s: SaveFile): Promise<void> { const c = structuredClone({ ...s, version: SAVE_VERSION, savedAt: new Date().toISOString() }); c.checksum = checksum(c); this.queue = this.queue.then(async () => { if (!this.db) await this.open(); const t = this.db!.transaction(STORE, 'readwrite'), o = t.objectStore(STORE); const prev: unknown = await req(o.get(MAIN)); if (prev !== undefined) o.put(prev, BACKUP); o.put(c, MAIN); await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error ?? new Error('transacción abortada')); }); this.lastError = null; }).catch((e: unknown) => { this.lastError = e instanceof Error ? e.message : String(e); console.error('[guardado]', e); }); return this.queue; }
  schedule(get: () => SaveFile, ms = 1500): void { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.save(get()), ms); }
  async clear(): Promise<void> { clearTimeout(this.timer); await this.queue; if (!this.db) return; const t = this.db.transaction(STORE, 'readwrite'); t.objectStore(STORE).clear(); await new Promise<void>((ok) => { t.oncomplete = () => ok(); }); }
}
