import * as THREE from 'three';
import type { WorldStreamer, Sector } from '@/world/streaming/WorldStreamer';
import type { Lot } from '@/world/types';

const BINS = 720;
/** Culling por sector: frustum, distancia y horizonte de oclusión en CPU (sin consultas GPU ni latencia). */
export class VisibilityManager {
  frustumEnabled = true; occlusionEnabled = true; distanceEnabled = true; frozen = false;
  readonly stats = { visible: 0, frustum: 0, occlusion: 0, distance: 0, ms: 0 };
  private readonly frustum = new THREE.Frustum(); private readonly m = new THREE.Matrix4(); private readonly box = new THREE.Box3(); private readonly horizon = new Float32Array(BINS); private readonly blockers: { x: number; z: number; r: number; top: number; d: number }[] = []; private readonly near: typeof this.blockers = []; private readonly list: Sector[] = [];
  get activeBlockers(): readonly { x: number; z: number; r: number; top: number }[] { return this.near; }
  get horizonMap(): Float32Array { return this.horizon; }
  constructor(private readonly s: WorldStreamer, lots: Lot[]) {
    // Oclusor conservador: disco inscrito al 72 % de la planta y 78 % de la altura.
    for (const l of lots) if (l.h > 11 && (l.kind === 'tower' || l.kind === 'midrise' || l.kind === 'hotel' || l.kind === 'warehouse' || l.kind === 'parking')) this.blockers.push({ x: l.x, z: l.z, r: Math.min(l.w, l.d) * 0.36, top: l.y + l.h * 0.78, d: 0 });
  }
  private occluded(cam: THREE.Vector3, s: Sector, top: number, dNear: number): boolean {
    if (dNear < 45) return false; const H = 64, dFar = dNear + H * 2.9, h = top - cam.y, slope = h > 0 ? h / dNear : h / dFar; let a0 = 1e9, a1 = -1e9; const c = Math.atan2(s.x - cam.x, s.z - cam.z);
    for (let i = 0; i < 4; i++) { let a = Math.atan2(s.x + (i & 1 ? H : -H) - cam.x, s.z + (i & 2 ? H : -H) - cam.z) - c; if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; a0 = Math.min(a0, a); a1 = Math.max(a1, a); }
    const b0 = Math.floor(((c + a0) / (Math.PI * 2)) * BINS), b1 = Math.ceil(((c + a1) / (Math.PI * 2)) * BINS); for (let b = b0; b <= b1; b++) if (this.horizon[((b % BINS) + BINS) % BINS]! < slope) return false; return true;
  }
  /** Alcance del relieve bajo: a partir de aquí la neblina ya lo cubre (≥ 97 %), así que no se dibuja. */
  static reach(drawDistance: number, fog: number): number { return Math.min(drawDistance * 0.8, fog > 0 ? 3.6 / fog : 1e9); }
  update(cam: THREE.PerspectiveCamera, drawDistance: number, fog = 0): void {
    if (this.frozen) return; const t0 = performance.now(), st = this.stats, S = this.s; st.visible = st.frustum = st.occlusion = st.distance = 0; this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const p = cam.position; this.horizon.fill(-1e9); this.list.length = 0; this.near.length = 0;
    for (const b of this.blockers) { b.d = Math.hypot(b.x - p.x, b.z - p.z); if (b.d < 330 && b.d > b.r + 6) this.near.push(b); } this.near.sort((a, b) => a.d - b.d);
    // Más allá del alcance solo quedan las siluetas que sobresalen de la neblina: cerros, torres y lo que se ve desde una altura.
    const reach = VisibilityManager.reach(drawDistance, fog), far = Math.min(drawDistance * 2.6, fog > 0 ? 4.4 / fog : 1e9);
    for (const s of S.sectors.values()) if (s.dist < reach + 90 || (s.dist < far && Math.max(s.top - p.y, p.y - s.lowMin) > (s.dist - 90) * 0.02)) this.list.push(s); else { st.distance++; this.set(s, false, false, false); }
    this.list.sort((a, b) => a.dist - b.dist); let k = 0, dirty = false;
    for (const s of this.list) {
      const dn = Math.hypot(Math.max(0, Math.abs(s.x - p.x) - 64), Math.max(0, Math.abs(s.z - p.z) - 64));
      while (k < this.near.length && this.near[k]!.d + this.near[k]!.r < dn) { const b = this.near[k++]!, a = Math.atan2(b.x - p.x, b.z - p.z), w = Math.asin(Math.min(0.99, b.r / b.d)), slope = b.top > p.y ? (b.top - p.y) / (b.d + b.r) : (b.top - p.y) / Math.max(1, b.d - b.r), b0 = Math.ceil(((a - w) / (Math.PI * 2)) * BINS), b1 = Math.floor(((a + w) / (Math.PI * 2)) * BINS) - 1; for (let i = b0; i <= b1; i++) { const q = ((i % BINS) + BINS) % BINS; if (slope > this.horizon[q]!) this.horizon[q] = slope; } }
      this.box.min.set(s.x - 72, s.lowMin - 2, s.z - 72); this.box.max.set(s.x + 72, s.top + 2, s.z + 72); const inF = !this.frustumEnabled || this.frustum.intersectsBox(this.box); let low = inF, all = inF;
      if (!inF) st.frustum++; else if (this.occlusionEnabled) { if (this.occluded(p, s, s.lowMax, dn)) { low = false; if (s.top <= s.lowMax + 0.1 || this.occluded(p, s, s.top, dn)) { all = false; st.occlusion++; } } }
      if (all) st.visible++; dirty = this.set(s, all, low, inF) || dirty;
    }
    if (dirty) S.markPools(); st.ms = performance.now() - t0;
  }
  private set(s: Sector, all: boolean, low: boolean, inF: boolean): boolean {
    const active = s.state === 'ACTIVE', ch = s.visible !== all || s.visibleLow !== low || s.inFrustum !== inF; s.visible = all; s.visibleLow = low; s.inFrustum = inF;
    if (active) { if (s.terrain) s.terrain.visible = low; if (s.road) s.road.visible = low; if (s.building) s.building.visible = all; }
    this.s.far.setVisibleAt(this.s.farInstance(s.key), all && !active); return ch;
  }
}
