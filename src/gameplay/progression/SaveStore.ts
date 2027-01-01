import { checksum, migrate, SAVE_VERSION, type SaveFile } from './profile';
const DB = 'apex-hypercar', STORE = 'saves', MAIN = 'main', BACKUP = 'backup', JOURNAL = 'apex-hypercar:diario';
const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('IndexedDB')); });
/** Copia síncrona del último guardado aún no confirmado: IndexedDB puede abortar si la página se cierra enseguida. */
const journal = {
  put(c: SaveFile): void { try { localStorage.setItem(JOURNAL, JSON.stringify(c)); } catch (e) { console.warn('[guardado] sin diario:', e); } },
  get(): SaveFile | null { try { const t = localStorage.getItem(JOURNAL); if (!t) return null; const c = JSON.parse(t) as SaveFile; return c.version <= SAVE_VERSION && c.checksum === checksum(c) ? c : null; } catch (e) { console.warn('[guardado] diario ilegible:', e); return null; } },
  drop(sum?: string): void { try { if (sum === undefined || journal.get()?.checksum === sum) localStorage.removeItem(JOURNAL); } catch (e) { console.warn('[guardado] sin diario:', e); } },
};
/** Guardado en IndexedDB con suma de comprobación y copia anterior; si el principal falla, recupera la copia. */
export class SaveStore {
  private db: IDBDatabase | null = null; private timer = 0; private queue: Promise<void> = Promise.resolve(); lastError: string | null = null; recovered = false;
  async open(): Promise<void> { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); }; this.db = await req(r); this.db.onversionchange = () => { this.db?.close(); this.db = null; }; }
  private async get(k: string): Promise<unknown> { return this.db ? req(this.db.transaction(STORE).objectStore(STORE).get(k)) : undefined; }
  async load(): Promise<SaveFile | null> {
    const pending = journal.get(); if (pending) { const main = (await this.get(MAIN)) as SaveFile | undefined; if (!main || !(main.savedAt > pending.savedAt)) { await this.keep(pending); const s = migrate(pending); await this.save(s); return s; } journal.drop(); }
    for (const k of [MAIN, BACKUP]) { const raw = await this.get(k); if (raw === undefined) continue; try { const r = raw as SaveFile; if (r.checksum && r.checksum !== checksum(r)) throw new Error('suma de comprobación incorrecta'); await this.keep(r); const s = migrate(raw); this.recovered = k === BACKUP; return s; } catch (e) { console.warn(`[guardado] ${k} ilegible:`, e); } } return null;
  }
  /** Antes de convertir una partida de otra versión guarda el original intacto, una sola vez por versión. */
  private async keep(r: SaveFile): Promise<void> { if (r.version === SAVE_VERSION || !this.db) return; const k = `previa-v${r.version}`; if ((await this.get(k)) !== undefined) return; const t = this.db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(structuredClone(r), k); await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error ?? new Error('sin respaldo previo')); }); }
  save(s: SaveFile): Promise<void> { const c = structuredClone({ ...s, version: SAVE_VERSION, savedAt: new Date().toISOString() }); c.checksum = checksum(c); journal.put(c); this.queue = this.queue.then(async () => { if (!this.db) await this.open(); const t = this.db!.transaction(STORE, 'readwrite'), o = t.objectStore(STORE); const prev: unknown = await req(o.get(MAIN)); if (prev !== undefined) o.put(prev, BACKUP); o.put(c, MAIN); await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error ?? new Error('transacción abortada')); }); this.lastError = null; journal.drop(c.checksum); }).catch((e: unknown) => { this.lastError = e instanceof Error ? e.message : String(e); console.error('[guardado]', e); }); return this.queue; }
  schedule(get: () => SaveFile, ms = 1500): void { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.save(get()), ms); }
  async clear(): Promise<void> { clearTimeout(this.timer); await this.queue; journal.drop(); if (!this.db) return; const t = this.db.transaction(STORE, 'readwrite'); t.objectStore(STORE).clear(); await new Promise<void>((ok) => { t.oncomplete = () => ok(); }); }
}
