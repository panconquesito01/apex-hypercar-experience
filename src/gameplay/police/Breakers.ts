import * as THREE from 'three';
import type { VehicleBody } from '@/physics/VehicleBody';
import type { PhysicsWorld } from '@/physics/PhysicsWorld';
import type { TrafficSystem } from '@/gameplay/traffic/TrafficSystem';
import { newPoint, type RoadNetwork } from '@/world/roads/RoadNetwork';
import { ROADS } from '@/world/types';
import { clamp, hash2 } from '@/shared/random';
import { BREAKER_CUTS, BREAKER_LENGTH, BREAKER_LIST, PARTS, type BreakerModel } from './models';

const RESPAWN = 90, CRUSH = 4.5, STAY = 11;
export interface Site { id: number; model: BreakerModel; edge: number; s: number; side: 1 | -1; x: number; y: number; z: number; /** Rumbo de caída, hacia la calle. */ h: number; state: 'up' | 'falling' | 'down' | 'gone'; t: number; angle: number; settled: boolean }
export const BREAKER_NAMES: Record<BreakerModel, string> = { andamio: 'Andamio derribado', valla: 'Valla derribada', tanque: 'Tanque derribado', grua: 'Grúa derribada', gas: 'Tótem de combustible derribado' };
/** Segundos que tarda en caer: cruje, cede y se desploma. */
export const FALL = 1.35, CREAK = 0.14;

/** Estructuras al borde de la calle que caen al chocar su base y aplastan a quien viene detrás. */
export class Breakers {
  readonly sites: Site[] = []; onFall: ((s: Site) => void) | null = null; /** Tocó el suelo. */ onLand: ((s: Site) => void) | null = null; private readonly p = newPoint();
  constructor(private readonly net: RoadNetwork, private readonly physics: PhysicsWorld | null, count = 32) {
    const cand = net.edges.filter((e) => (e.cls === 'avenue' || e.cls === 'street' || e.cls === 'coastal') && e.length - e.trimA - e.trimB > 90 && !e.elevated).sort((a, b) => hash2(a.id, 11, 3) - hash2(b.id, 11, 3));
    let far = 0; for (const e of cand) { if (this.sites.length >= count) break; const north = net.pointAt(e.id, e.length / 2, this.p).z < -2900; if (north ? far >= count - 18 : this.sites.length - far >= 18) continue; const s = (e.trimA + e.length - e.trimB) / 2; if (e.tunnels.length || e.bridges.some((b) => s > b[0] - 20 && s < b[1] + 20)) continue; const q = net.pointAt(e.id, s, this.p); if (this.sites.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 270)) continue; const site: Site = { id: this.sites.length, model: BREAKER_LIST[this.sites.length % BREAKER_LIST.length]!, edge: e.id, s, side: hash2(e.id, 5, 9) > 0.5 ? 1 : -1, x: 0, y: 0, z: 0, h: 0, state: 'up', t: 0, angle: 0, settled: false }; this.put(site, s, site.side); this.sites.push(site); if (north) far++; }
  }
  private put(o: Site, s: number, side: 1 | -1): void { const e = this.net.edges[o.edge]!, q = this.net.pointAt(o.edge, s, this.p), off = (ROADS[e.cls].half + 2.1) * side; o.s = s; o.side = side; o.x = q.x - q.tz * off; o.z = q.z + q.tx * off; o.y = q.y + 0.12; o.h = Math.atan2(q.tz * side, -q.tx * side); }
  /** Al acercarse por primera vez busca el tramo de acera con menos cosas alrededor. */
  private settle(o: Site): void {
    const e = this.net.edges[o.edge]!, mid = o.s; let best = -1, bs = mid, bd: 1 | -1 = o.side;
    for (let k = 0; k <= 9; k++) for (const g of k ? [1, -1] : [1]) for (const side of [o.side, -o.side as 1 | -1]) { const s = mid + g * k * 3.5; if (s < e.trimA + 16 || s > e.length - e.trimB - 16) continue; this.put(o, s, side); const c = Math.min(3.4, this.physics!.clearance(o.x, o.z)) - k * 0.04 - (side === bd ? 0 : 0.05); if (c > best) { best = c; bs = s; bd = side; } }
    this.put(o, bs, bd); o.settled = true;
  }
  /** Coordenadas locales: u = a lo largo de la caída, v = de costado. */
  static local(o: Site, x: number, z: number): [number, number] { const dx = x - o.x, dz = z - o.z, s = Math.sin(o.h), c = Math.cos(o.h); return [dx * s + dz * c, dx * c - dz * s]; }
  hits(o: Site, x: number, z: number): boolean { const [u, v] = Breakers.local(o, x, z); return u > -1.5 && u < BREAKER_LENGTH[o.model] + 1.5 && Math.abs(v) < 5.6; }
  /** `victims`: autos que pueden quedar debajo; devuelve los aplastados en este paso. */
  step(dt: number, p: VehicleBody, victims: readonly VehicleBody[], visible: (x: number, y: number, z: number) => boolean, loaded: boolean): VehicleBody[] {
    const out: VehicleBody[] = [];
    for (const o of this.sites) {
      const d = Math.hypot(o.x - p.pos.x, o.z - p.pos.z); if (!o.settled && loaded && d < 170 && this.physics) this.settle(o);
      if (o.state === 'up') { if (d < 3.1 && p.speed > 9) { o.state = 'falling'; o.t = 0; o.angle = 0; this.onFall?.(o); } continue; }
      o.t += dt;
      if (o.state === 'falling') { const k = clamp((o.t - CREAK) / (FALL - CREAK), 0, 1); o.angle = 1.5 * k ** 2.7; if (k >= 1) { o.state = 'down'; o.t = 0; this.onLand?.(o); } }
      if (o.state === 'falling' ? o.angle > 0.95 : o.state === 'down' && o.t < CRUSH) for (const b of victims) if (this.hits(o, b.pos.x, b.pos.z)) out.push(b);
      if (o.state === 'down' && o.t > STAY && (d > 70 || !visible(o.x, o.y + 1, o.z))) { o.state = 'gone'; o.t = 0; } else if (o.state === 'gone' && o.t > RESPAWN && (d > 160 || !visible(o.x, o.y + 6, o.z))) { o.state = 'up'; o.angle = 0; }
    }
    return out;
  }
  /** Obstáculos para el tráfico mientras los restos cierran la calle. */
  block(list: { x: number; z: number; r: number; v: number }[]): void { for (const o of this.sites) if (o.state === 'down' || o.state === 'falling') for (const u of [3, 7, 11]) list.push({ x: o.x + Math.sin(o.h) * u, z: o.z + Math.cos(o.h) * u, r: 2, v: 0 }); }
  sync(traffic: TrafficSystem, cam: THREE.Vector3): void { for (const o of this.sites) { if (o.state === 'gone' || Math.hypot(o.x - cam.x, o.z - cam.z) > 620) continue; this.pose(o, (i, p, q) => traffic.put(`${o.model}:${i}`, p, q)); } }
  /** Coloca los tres tramos: mientras cae, cada uno se queda atrás del anterior; al tocar el suelo se quiebran, rebotan y quedan torcidos. */
  pose(o: Site, put: (part: number, p: THREE.Vector3, q: THREE.Quaternion) => void): void {
    const cuts = BREAKER_CUTS[o.model], down = o.state === 'down' ? o.t : 0, fall = o.state === 'falling' ? clamp((o.t - CREAK) / (FALL - CREAK), 0, 1) : 0, hop = o.state === 'down' ? 0.055 * Math.abs(Math.sin(down * 11)) * Math.exp(-down * 5) : 0, shake = o.state === 'falling' ? 0.022 * Math.sin(o.t * 62) * Math.exp(-o.t * 3) : 0, broke = 1 - Math.exp(-down * 14);
    E.set(o.angle - hop, o.h, shake, 'YXZ'); Q.setFromEuler(E); V.set(o.x, o.y, o.z);
    for (const i of PARTS) {
      if (i) { V.add(W.set(0, cuts[i] - cuts[i - 1]!, 0).applyQuaternion(Q)); const r = hash2(o.id, i, 7) - 0.5; E.set(-0.3 * i * Math.sin(Math.PI * fall) * (1 - fall * 0.4) + broke * (0.03 + 0.04 * hash2(o.id, i, 3)), r * 0.5 * broke, r * (0.12 * fall + 0.5 * broke) + (r < 0 ? -1 : 1) * 0.1 * broke, 'XYZ'); Q.multiply(R.setFromEuler(E)); }
      put(i, V, Q);
    }
  }
  reset(): void { for (const o of this.sites) { o.state = 'up'; o.t = o.angle = 0; } }
}
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), E = new THREE.Euler();
