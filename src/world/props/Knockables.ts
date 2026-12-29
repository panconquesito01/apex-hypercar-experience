import * as THREE from 'three';
import type { WorldStreamer } from '../streaming/WorldStreamer';

/** Masa (kg), medio ancho (m) y altura (m) de lo que un auto puede derribar. */
const KINDS: Record<string, { mass: number; r: number; h: number }> = { lamp: { mass: 130, r: 0.16, h: 6 }, lamp2: { mass: 110, r: 0.14, h: 4 }, hydrant: { mass: 90, r: 0.2, h: 0.8 }, bin: { mass: 22, r: 0.32, h: 1 }, bench: { mass: 55, r: 0.6, h: 0.9 }, sign: { mass: 28, r: 0.1, h: 2.4 }, signal: { mass: 240, r: 0.15, h: 6 }, ad: { mass: 190, r: 0.55, h: 2.8 }, recycle: { mass: 70, r: 0.6, h: 1.2 }, mailbox: { mass: 110, r: 0.28, h: 1.2 }, cabinet: { mass: 160, r: 0.45, h: 1.3 }, meter: { mass: 24, r: 0.1, h: 1.4 }, newsbox: { mass: 40, r: 0.24, h: 1.1 }, planter: { mass: 260, r: 0.52, h: 0.8 }, shelter: { mass: 320, r: 1.3, h: 2.6 }, dumpster: { mass: 280, r: 0.85, h: 1.4 }, chevron: { mass: 24, r: 0.35, h: 1.2 } };
const MAX = 10;
interface Debris { mesh: THREE.InstancedMesh; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; w: number; s: number; life: number; h: number; floor: number }
/** Vid: alambre y poste delgado; el tramo queda tumbado donde estaba. */
const VINE = { mass: 9, half: 3 };
export interface KnockHit { soft?: boolean; x: number; y: number; z: number; mass: number }
/** Mobiliario que cede: al golpearlo sale de su sitio, vuela y queda tirado un rato. Vuelve al recargarse el sector. */
export class Knockables {
  readonly group = new THREE.Group(); private readonly live: Debris[] = []; private readonly free = new Map<string, THREE.InstancedMesh[]>(); private readonly m = new THREE.Matrix4(); private readonly one = new THREE.Vector3();
  constructor(private readonly streamer: WorldStreamer) {
    this.group.name = 'derribados'; for (const n of Object.keys(KINDS)) { const src = streamer.pools.get(n)?.mesh; if (!src) continue; this.free.set(n, Array.from({ length: 3 }, () => { const g = new THREE.InstancedMesh(src.geometry, src.material, 1); g.frustumCulled = false; g.castShadow = src.castShadow; g.receiveShadow = true; g.layers.mask = src.layers.mask; g.visible = false; g.name = `derribado:${n}`; this.group.add(g); return g; })); }
  }
  /** Busca objetos dentro del auto (caja orientada) y devuelve los golpes de este paso. */
  hit(x: number, y: number, z: number, heading: number, hx: number, hz: number, vx: number, vz: number, out: KnockHit[]): void {
    out.length = 0; const speed = Math.hypot(vx, vz); if (speed < 1.5) return; const s = Math.sin(heading), c = Math.cos(heading), seen = new Set<number>();
    for (const [dx, dz] of [[4, 4], [4, -4], [-4, 4], [-4, -4]] as const) { const sec = this.streamer.sectorAt(x + dx, z + dz); if (!sec || seen.has(sec.key)) continue; seen.add(sec.key);
      if (sec.props.includes('vine')) this.trample(sec.key, x, y, z, s, c, hx, hz, out);
      for (const n of sec.props) { const k = KINDS[n]; if (!k) continue; const pool = this.streamer.pools.get(n), slot = pool?.slot(sec.key); if (!pool || !slot) continue; const M = slot.matrix;
        for (let i = 0; i < slot.count; i++) { const o = i * 16, ox = M[o + 12]! - x, oz = M[o + 14]! - z; if (ox * ox + oz * oz > 14 || Math.abs(M[o + 13]! - y) > 1.6) continue; const f = ox * s + oz * c, l = ox * c - oz * s; if (Math.abs(f) > hz + k.r || Math.abs(l) > hx + k.r) continue;
          out.push({ x: M[o + 12]!, y: M[o + 13]! + 0.5, z: M[o + 14]!, mass: k.mass }); this.launch(n, k, M, o, vx, vz, speed); M[o + 13] = -4000; pool.dirty = true; } } }
  }
  private trample(key: number, x: number, y: number, z: number, s: number, c: number, hx: number, hz: number, out: KnockHit[]): void {
    const pool = this.streamer.pools.get('vine'), slot = pool?.slot(key); if (!pool || !slot) return; const M = slot.matrix;
    for (let i = 0; i < slot.count; i++) { const o = i * 16, ox = M[o + 12]! - x, oz = M[o + 14]! - z; if (ox * ox + oz * oz > 40 || M[o + 5]! < 0.5 || Math.abs(M[o + 13]! - y) > 2) continue; const dx = M[o + 8]!, dz = M[o + 10]!, t = Math.max(-VINE.half, Math.min(VINE.half, -(ox * dx + oz * dz))), px = ox + dx * t, pz = oz + dz * t; if (Math.abs(px * s + pz * c) > hz + 0.15 || Math.abs(px * c - pz * s) > hx + 0.15) continue;
      out.push({ x: x + px, y: M[o + 13]! + 0.9, z: z + pz, mass: VINE.mass, soft: true }); M[o + 5] = 0.16; pool.dirty = true; this.streamer.pools.get('vine#')!.dirty = true; this.streamer.markPools(); }
  }
  private launch(n: string, k: { h: number }, M: Float32Array, o: number, vx: number, vz: number, speed: number): void {
    const list = this.free.get(n); if (!list) return; let mesh = list.pop(); if (!mesh) { const i = this.live.findIndex((d) => d.mesh.name === `derribado:${n}`); if (i < 0) return; mesh = this.live[i]!.mesh; this.live.splice(i, 1); } if (this.live.length >= MAX) this.drop(0);
    this.m.fromArray(M, o); const d: Debris = { mesh, p: new THREE.Vector3(), v: new THREE.Vector3(vx * 0.85 + (Math.random() - 0.5) * 2, 1.2 + speed * (k.h > 2 ? 0.05 : 0.12), vz * 0.85 + (Math.random() - 0.5) * 2), q: new THREE.Quaternion(), axis: new THREE.Vector3(vz, (Math.random() - 0.5) * speed * 0.5, -vx).normalize(), w: Math.min(9, 1 + (speed / k.h) * 0.8), s: 1, life: 25, h: k.h, floor: M[o + 13]! };
    this.m.decompose(d.p, d.q, this.one); d.s = this.one.x; mesh.visible = true; this.live.push(d); this.write(d);
  }
  private readonly dq = new THREE.Quaternion(); private readonly up = new THREE.Vector3();
  update(dt: number, ground: (x: number, z: number, y: number) => number): void {
    if (dt <= 0) return; for (let i = this.live.length - 1; i >= 0; i--) { const d = this.live[i]!; if ((d.life -= dt) <= 0) { this.drop(i); continue; } if (d.w < 0.02 && d.v.lengthSq() < 0.01) continue;
      d.v.y -= 9.81 * dt; d.p.addScaledVector(d.v, dt); this.dq.setFromAxisAngle(d.axis, d.w * dt); d.q.premultiply(this.dq); this.up.set(0, 1, 0).applyQuaternion(d.q); const g = ground(d.p.x, d.p.z, d.p.y + 1), low = d.p.y + Math.min(0, this.up.y * d.h) - 0.1;
      if (low < g) { d.p.y += g - low; if (d.v.y < 0) d.v.y *= -0.22; const k = Math.exp(-4 * dt); d.v.x *= k; d.v.z *= k; d.w *= Math.abs(this.up.y) < 0.12 ? Math.exp(-9 * dt) : Math.exp(-1.2 * dt); if (Math.abs(this.up.y) < 0.05 && d.v.lengthSq() < 0.5) { d.w = 0; d.v.set(0, 0, 0); } } this.write(d); }
  }
  private write(d: Debris): void { this.m.compose(d.p, d.q, this.one.setScalar(d.s)); d.mesh.setMatrixAt(0, this.m); d.mesh.instanceMatrix.needsUpdate = true; }
  private drop(i: number): void { const d = this.live[i]!; d.mesh.visible = false; this.free.get(d.mesh.name.slice(10))!.push(d.mesh); this.live.splice(i, 1); }
  get count(): number { return this.live.length; }
  clear(): void { while (this.live.length) this.drop(0); }
  dispose(): void { this.clear(); this.group.removeFromParent(); for (const l of this.free.values()) for (const m of l) m.dispose(); }
}
