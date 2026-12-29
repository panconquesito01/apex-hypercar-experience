import { CK } from '../roads/roadMesh';
import * as THREE from 'three';
import { G, LAYER } from '@/rendering/globals';
import { createStreetAtlas } from '@/rendering/streetTexture';
import type { WorldMaterials } from '@/rendering/materials/worldMaterials';
import type { ChunkRequest, ChunkResponse } from '@/workers/chunk.worker';
import { InstancePool, bakeImpostors, createFoliageTexture, createImpostorMaterial, createPropMaterial, impostorGeometry, propGeometries, rawBytes, toGeometry } from '../props/PropLibrary';
import { CHUNK, type WorldData } from '../types';
import type { FarChunk, NearChunk, VegChunk } from './buildChunk';
import type { RawGeo } from './Geo';

export type SectorState = 'UNLOADED' | 'REQUESTED' | 'READY' | 'ACTIVE' | 'HIDDEN' | 'FAILED';
export interface Sector {
  key: number; cx: number; cz: number; x: number; z: number; state: SectorState; dist: number; requestedAt: number; tries: number;
  terrain: THREE.Mesh | null; road: THREE.Mesh | null; building: THREE.Mesh | null; colliders: Float32Array | null; bytes: number;
  /** Cota superior del nivel de calle (terreno, vía y mobiliario) y del conjunto. */
  lowMin: number; lowMax: number; top: number; veg: 'none' | 'requested' | 'ready'; visibleLow: boolean; visible: boolean; inFrustum: boolean; props: string[];
}
export interface StreamStats { loaded: number; active: number; pending: number; failed: number; bytes: number; lastBuildMs: number; uploads: number }
const TREES = ['tree', 'pine', 'palm', 'poplar', 'oak', 'jacaranda', 'cypress'] as const;
/** Con hojas: usan el material de follaje. */
const LEAFY = new Set(['bush', 'flowers', 'planter', 'vine', 'vine#', 'vinepost']);
/** Encuadre de cada especie al hornear su impostor (m). */
const CROWN: Record<(typeof TREES)[number], { h: number; w: number }> = { tree: { h: 9.4, w: 7.6 }, pine: { h: 11.4, w: 6.2 }, palm: { h: 9, w: 7.4 }, poplar: { h: 11.6, w: 4.6 }, oak: { h: 9, w: 9.4 }, jacaranda: { h: 8.8, w: 7.4 }, cypress: { h: 10.8, w: 2.6 } };
const isTree = (n: string): boolean => (TREES as readonly string[]).includes(n);
/** Mobiliario con malla lejana propia y distancia (m) a la que se cambia. */
const COARSE: Record<string, number> = { vine: 62 };
/** Alcance por tipo: los objetos pequeños desaparecen antes. */
const RANGE: Record<string, number> = { flowers: 90, vine: 600, vinepost: 110, grate: 70, recycle: 130, mailbox: 120, cabinet: 130, bollard: 90, meter: 90, newsbox: 110, planter: 150, shelter: 300, dumpster: 170, bin: 110, hydrant: 80, bench: 120, sign: 170, bush: 170, chevron: 260, rock: 260, parked: 260, ad: 300, lamp: 420, lamp2: 460, signal: 330, board: 460, container: 460 };
const SHADOWED = new Set(['tree', 'pine', 'palm', 'poplar', 'rock', 'parked', 'container', 'lamp', 'lamp2', 'signal', 'board', 'bench', 'ad', 'bush', 'oak', 'jacaranda', 'shelter', 'dumpster', 'planter', 'mailbox', 'recycle', 'cabinet', 'cypress', 'vine']);

/** Árboles que se dibujan con esta densidad de vegetación. */
const keptTrees = (m: Float32Array, density: number): number => (density < 0.98 ? Math.floor((m.length / 16) * density) : m.length / 16);
/** Quita la colisión de los árboles que la calidad gráfica no dibuja: nada invisible debe frenar al auto. */
export function seenColliders(c: Pick<NearChunk, 'colliders' | 'props'>, density: number): Float32Array {
  const seen = new Set<string>(); for (const n of Object.keys(c.props)) if (isTree(n)) { const m = c.props[n]!.matrix, k = keptTrees(m, density); for (let i = 0; i < k; i++) seen.add(`${m[i * 16 + 12]}|${m[i * 16 + 14]}`); }
  const out: number[] = [], d = c.colliders; for (let i = 0; i < d.length; i += 8) if (d[i + 7] !== CK.Tree || seen.has(`${d[i]}|${d[i + 2]}`)) out.push(...d.subarray(i, i + 8)); return Float32Array.from(out);
}
/** Carga predictiva de sectores de 128 m con prioridad, histéresis, presupuesto de subida y HLOD residente. */
export class WorldStreamer {
  readonly group = new THREE.Group(); readonly sectors = new Map<number, Sector>(); readonly pools = new Map<string, InstancePool>();
  readonly stats: StreamStats = { loaded: 0, active: 0, pending: 0, failed: 0, bytes: 0, lastBuildMs: 0, uploads: 0 };
  readonly cols: number; readonly rows: number; far!: THREE.BatchedMesh; farShadow!: THREE.BatchedMesh; private farId!: Int32Array; private shadowId!: Int32Array;
  nearRadius = 420; vegRadius = 750; treeLod = 120; uploadBudgetMs = 2.5; vegetation = 1; hlod = true; smallObjects = true;
  onColliders: ((s: Sector) => void) | null = null; onUnload: ((s: Sector) => void) | null = null;
  private workers: { w: Worker; busy: number }[] = []; private inbox: ChunkResponse[] = []; private farWait: ((r: Extract<ChunkResponse, { type: 'far' }>) => void) | null = null; private impostor: THREE.WebGLRenderTarget | null = null; private poolDirty = true; private readonly materials: THREE.Material[] = []; private readonly tex: THREE.Texture[] = [];
  constructor(readonly world: WorldData, private readonly mats: WorldMaterials, private readonly renderer: THREE.WebGLRenderer) {
    this.cols = Math.ceil(((world.cols - 1) * world.cell) / CHUNK); this.rows = Math.ceil(((world.rows - 1) * world.cell) / CHUNK); this.group.name = 'world';
    this.createPools();
  }
  private createPools(): void {
    const max = this.renderer.capabilities.getMaxAnisotropy(), leaves = createFoliageTexture(Math.min(4, max)); G.uStreet.value = createStreetAtlas(Math.min(8, max)); this.tex.push(leaves, G.uStreet.value);
    const prop = createPropMaterial(null), fol = createPropMaterial(leaves); this.materials.push(prop, fol);
    const geos = propGeometries(); const baked: { geometry: THREE.BufferGeometry; h: number; w: number }[] = [];
    for (const [name, raw] of Object.entries(geos)) { const g = toGeometry(raw), leaf = isTree(name) || LEAFY.has(name); const p = new InstancePool(name, g, leaf ? fol : prop, SHADOWED.has(name)); this.pools.set(name, p); this.group.add(p.mesh); if (isTree(name)) baked[(TREES as readonly string[]).indexOf(name)] = { geometry: g, ...CROWN[name as (typeof TREES)[number]] }; }
    this.impostor = bakeImpostors(this.renderer, baked, fol); const im = createImpostorMaterial(this.impostor.texture, (TREES.length - 1) / TREES.length); this.materials.push(im);
    TREES.forEach((t, i) => { const b = baked[i]!; const p = new InstancePool(`${t}#`, impostorGeometry(i, TREES.length, b.w, b.h), im, false, 1024); this.pools.set(`${t}#`, p); this.group.add(p.mesh); });
  }
  /** Arranca los trabajadores antes de tener el mundo aquí: cada uno lo lee por su cuenta mientras el hilo principal hace lo suyo. */
  static warm(base: string): Promise<Worker[]> {
    const n = Math.max(2, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)), all = Promise.all(Array.from({ length: n }, (_, i) => new Promise<Worker>((ok, fail) => {
      const w = new Worker(new URL('../../workers/chunk.worker.ts', import.meta.url), { type: 'module', name: `apex-chunk-${i}` }); w.onerror = (e) => fail(new Error(`Worker de mundo: ${e.message}`)); w.onmessage = (e: MessageEvent<ChunkResponse>) => (e.data.type === 'error' ? fail(new Error(e.data.message)) : ok(w)); w.postMessage({ type: 'init', base } satisfies ChunkRequest);
    }))); all.catch(() => undefined); return all;
  }
  private send(i: number, m: ChunkRequest): void { this.workers[i]!.busy++; this.workers[i]!.w.postMessage(m); }
  async init(warm: Promise<Worker[]>, onProgress: (p: number) => void): Promise<void> {
    const list = await warm, n = list.length; let broken: (e: Error) => void = () => undefined; list.forEach((w, i) => { this.workers.push({ w, busy: 0 }); w.onerror = (e) => { console.error('[mundo]', e.message); broken(new Error(`Worker de mundo: ${e.message}`)); }; w.onmessage = (e: MessageEvent<ChunkResponse>) => { const m = e.data; if (m.type === 'ready') return; this.workers[i]!.busy--; if (m.type === 'far') this.farWait?.(m); else { if (m.type === 'error') broken(new Error(m.message)); this.inbox.push(m); } }; });
    const total = this.cols * this.rows, parts: FarChunk[] = new Array<FarChunk>(total); let done = 0;
    await new Promise<void>((ok, fail) => { broken = fail; this.farWait = (m) => { parts[m.id] = m.data; if (++done % 80 === 0) onProgress(done / total); if (done === total) ok(); }; for (let k = 0; k < total; k++) this.send(k % n, { type: 'far', id: k, cx: k % this.cols, cz: Math.floor(k / this.cols) }); });
    this.farWait = null; this.buildFar(parts);
    for (let cz = 0; cz < this.rows; cz++) for (let cx = 0; cx < this.cols; cx++) { const key = cz * this.cols + cx, g = parts[key]!.geo; this.sectors.set(key, { key, cx, cz, x: this.world.minX + (cx + 0.5) * CHUNK, z: this.world.minZ + (cz + 0.5) * CHUNK, state: 'UNLOADED', dist: 1e9, requestedAt: 0, tries: 0, terrain: null, road: null, building: null, colliders: null, bytes: 0, lowMin: g.min[1], lowMax: g.max[1], top: g.max[1], veg: 'none', visibleLow: false, visible: false, inFrustum: false, props: [] }); }
  }
  private buildFar(parts: FarChunk[]): void {
    let v = 0, ix = 0, sv = 0, si = 0; for (const p of parts) { v += p.geo.position.length / 3; ix += p.geo.index.length; sv += p.geo.position.length / 3 - p.buildVert; si += p.geo.index.length - p.buildIndex; }
    const mk = (nv: number, ni: number, m: THREE.Material): THREE.BatchedMesh => { const b = new THREE.BatchedMesh(parts.length, Math.max(nv, 3), Math.max(ni, 3), m); b.sortObjects = false; b.frustumCulled = false; b.matrixAutoUpdate = false; return b; };
    this.far = mk(v, ix, this.mats.far); this.farShadow = mk(sv, si, new THREE.MeshBasicMaterial()); this.materials.push(this.farShadow.material as THREE.Material); this.far.name = 'hlod'; this.farShadow.name = 'hlod-shadow'; this.far.receiveShadow = false; this.farShadow.castShadow = true; this.farShadow.layers.set(LAYER.Shadow);
    this.farId = new Int32Array(parts.length); this.shadowId = new Int32Array(parts.length).fill(-1);
    parts.forEach((p, k) => {
      const g = toGeometry(p.geo); this.farId[k] = this.far.addInstance(this.far.addGeometry(g)); g.dispose();
      const n = p.geo.position.length / 3 - p.buildVert; if (n > 2) { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(p.geo.position.slice(p.buildVert * 3), 3)); s.setIndex(new THREE.BufferAttribute(p.geo.index.slice(p.buildIndex).map((q) => q - p.buildVert), 1)); this.shadowId[k] = this.farShadow.addInstance(this.farShadow.addGeometry(s)); s.dispose(); }
    });
    this.stats.bytes = v * 28 + ix * 4 + sv * 12 + si * 4; this.group.add(this.far, this.farShadow);
  }
  farInstance(key: number): number { return this.farId[key]!; }
  sectorAt(x: number, z: number): Sector | undefined { const cx = Math.floor((x - this.world.minX) / CHUNK), cz = Math.floor((z - this.world.minZ) / CHUNK); return cx < 0 || cz < 0 || cx >= this.cols || cz >= this.rows ? undefined : this.sectors.get(cz * this.cols + cx); }

  /** Prioriza por distancia a la posición anticipada; descarga con 90 m de histéresis. */
  update(x: number, z: number, vx: number, vz: number, now: number): void {
    const look = 3.2, px = x + vx * look, pz = z + vz * look, half = CHUNK * 0.5; const near: Sector[] = [], veg: Sector[] = []; let pending = 0, active = 0, loaded = 0, failed = 0;
    const d = (s: Sector, a: number, b: number): number => Math.hypot(Math.max(0, Math.abs(s.x - a) - half), Math.max(0, Math.abs(s.z - b) - half));
    for (const s of this.sectors.values()) {
      const now0 = d(s, x, z), ahead = d(s, px, pz); s.dist = now0; const pr = Math.min(now0, ahead * 0.85);
      if (s.state === 'UNLOADED' && pr < this.nearRadius) near.push(s);
      else if (s.state === 'FAILED') { failed++; if (now - s.requestedAt > 4 && s.tries < 4) s.state = 'UNLOADED'; }
      else if (s.state === 'REQUESTED') pending++;
      else if (s.state === 'ACTIVE') { loaded++; if (s.visible) active++; if (now0 > this.nearRadius + 90 && ahead > this.nearRadius + 90) this.unload(s); }
      if (s.state !== 'ACTIVE' && s.veg === 'none' && now0 < this.vegRadius && now0 >= this.nearRadius && this.vegetation > 0.02) veg.push(s);
      if (s.veg === 'ready' && s.state !== 'ACTIVE' && now0 > this.vegRadius + 110) this.dropProps(s);
    }
    const rank = (s: Sector): number => Math.min(s.dist, d(s, px, pz) * 0.85); near.sort((a, b) => rank(a) - rank(b)); veg.sort((a, b) => a.dist - b.dist);
    for (const [i, w] of this.workers.entries()) while (w.busy < 2) { const s = near.shift(); if (s) { s.state = 'REQUESTED'; s.requestedAt = now; s.tries++; pending++; this.send(i, { type: 'near', id: s.key, cx: s.cx, cz: s.cz }); continue; } const t = veg.shift(); if (!t) break; t.veg = 'requested'; this.send(i, { type: 'veg', id: t.key, cx: t.cx, cz: t.cz }); }
    this.stats.pending = pending + near.length; this.stats.active = active; this.stats.loaded = loaded; this.stats.failed = failed; this.integrate();
  }
  private integrate(): void {
    const t0 = performance.now(); this.stats.uploads = 0; this.inbox.sort((a, b) => ('id' in a ? this.sectors.get(a.id)?.dist ?? 0 : 0) - ('id' in b ? this.sectors.get(b.id)?.dist ?? 0 : 0));
    while (this.inbox.length && performance.now() - t0 < this.uploadBudgetMs) { const m = this.inbox.shift()!; if (m.type === 'near') { this.activate(m.id, m.data); this.stats.lastBuildMs = m.ms; } else if (m.type === 'veg') this.addVeg(m.id, m.data); else if (m.type === 'error') { const s = this.sectors.get(m.id); console.error(`[mundo] sector ${m.id}: ${m.message}`); if (s) { if (s.state === 'REQUESTED') s.state = 'FAILED'; else s.veg = 'none'; } } this.stats.uploads++; }
  }
  private mesh(raw: RawGeo | null, m: THREE.Material, s: Sector, name: string): THREE.Mesh | null {
    if (!raw) return null; const mesh = new THREE.Mesh(toGeometry(raw), m); mesh.name = `${name}:${s.key}`; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.visible = false; s.bytes += rawBytes(raw); this.group.add(mesh); return mesh;
  }
  private activate(key: number, c: NearChunk): void {
    const s = this.sectors.get(key)!; if (s.veg === 'ready') this.dropProps(s); s.bytes = 0; s.terrain = this.mesh(c.terrain, this.mats.terrain, s, 'terreno'); s.road = this.mesh(c.road, this.mats.road, s, 'vía'); s.building = this.mesh(c.building, this.mats.facade, s, 'edificios');
    if (s.terrain) s.terrain.renderOrder = 3; if (s.road) { s.road.renderOrder = 2; const b = s.road.geometry.boundingBox!; if (b.max.y - b.min.y > 5) { s.road.castShadow = true; s.road.layers.enable(LAYER.Shadow); } } if (s.building) s.building.renderOrder = 1;
    s.lowMin = Math.min(c.terrain.min[1], c.road?.min[1] ?? 1e9); s.lowMax = Math.max(c.terrain.max[1], c.road?.max[1] ?? -1e9) + 11; s.top = Math.max(s.lowMax, c.building?.max[1] ?? -1e9); s.colliders = seenColliders(c, this.vegetation); s.state = 'ACTIVE'; s.veg = 'ready'; s.tries = 0; this.stats.bytes += s.bytes; this.addProps(s, c.props); this.onColliders?.(s);
  }
  private addVeg(key: number, v: VegChunk): void { const s = this.sectors.get(key)!; if (s.state === 'ACTIVE') return; s.veg = 'ready'; this.addProps(s, v.props); }
  private addProps(s: Sector, p: NearChunk['props']): void {
    s.props = Object.keys(p); for (const n of s.props) { const b = p[n]!; let m = b.matrix; if (isTree(n)) m = m.slice(0, keptTrees(m, this.vegetation) * 16); this.pools.get(n)?.set(s.key, m, b.color); if (isTree(n)) this.pools.get(`${n}#`)!.set(s.key, m, null); else if (COARSE[n]) this.pools.get(`${n}#`)!.set(s.key, m, b.color); } this.poolDirty = true;
  }
  private dropProps(s: Sector): void { for (const n of s.props) { this.pools.get(n)?.remove(s.key); this.pools.get(`${n}#`)?.remove(s.key); } s.props = []; s.veg = 'none'; this.poolDirty = true; }
  private unload(s: Sector): void {
    this.onUnload?.(s); for (const m of [s.terrain, s.road, s.building]) if (m) { m.geometry.dispose(); m.removeFromParent(); } s.terrain = s.road = s.building = null; s.colliders = null; this.stats.bytes -= s.bytes; s.bytes = 0; this.dropProps(s); s.state = 'UNLOADED'; s.visible = s.visibleLow = false; if (this.farId) this.far.setVisibleAt(this.farId[s.key]!, true);
  }
  markPools(): void { this.poolDirty = true; }
  /** Compacta las instancias tras cambiar la visibilidad. Presupuesto: solo tipos afectados. */
  flushPools(): void {
    if (!this.poolDirty) return; this.poolDirty = false; const S = this.sectors;
    for (const [name, p] of this.pools) { const imp = name.endsWith('#'), base = imp ? name.slice(0, -1) : name, tree = isTree(base), range = this.smallObjects ? (RANGE[base] ?? 400) : 2400; p.rebuild((k) => { const s = S.get(k)!; if (tree) { const near = s.dist < this.treeLod; return imp ? !near && s.inFrustum && (s.state !== 'ACTIVE' || s.visible) : near && (s.inFrustum || s.dist < 60); } const swap = COARSE[base]; if (swap) return s.dist < range && (imp ? s.dist >= swap && s.visibleLow : s.dist < swap && (s.visibleLow || s.dist < 30)); return s.dist < range && (s.visibleLow || (s.dist < 60 && p.mesh.castShadow)); }); }
  }
  /** Tras cambiar densidad o radios: descarga todo y vuelve a pedir. */
  reset(): void { for (const s of this.sectors.values()) if (s.state === 'ACTIVE') this.unload(s); else if (s.veg === 'ready') this.dropProps(s); }
  get idle(): boolean { return this.stats.pending === 0 && this.inbox.length === 0; }
  dispose(): void { this.reset(); for (const w of this.workers) w.w.terminate(); this.workers = []; for (const p of this.pools.values()) p.dispose(); this.far?.dispose(); this.farShadow?.dispose(); this.impostor?.dispose(); for (const m of this.materials) m.dispose(); for (const t of this.tex) t.dispose(); this.group.removeFromParent(); }
}
