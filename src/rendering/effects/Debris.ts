import * as THREE from 'three';
import { Rng } from '@/shared/random';

/** Piezas sueltas que saltan de una patrulla o de una estructura. */
export type Scrap = 'd-panel' | 'd-chapa' | 'd-llanta' | 'd-tubo' | 'd-tabla' | 'd-defensa';
export const SCRAPS: readonly Scrap[] = ['d-panel', 'd-chapa', 'd-llanta', 'd-tubo', 'd-tabla', 'd-defensa'];
export const SCRAP_CAP = 24;
/** Media altura al quedar acostada. */
const REST: Record<Scrap, number> = { 'd-panel': 0.05, 'd-chapa': 0.05, 'd-llanta': 0.13, 'd-tubo': 0.06, 'd-tabla': 0.05, 'd-defensa': 0.12 };
const MAX = 72, LIFE = 14;
interface Piece { kind: Scrap; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; t: number; still: boolean }
const AX = new THREE.Vector3(), DQ = new THREE.Quaternion(), P = new THREE.Vector3(), rng = new Rng(91);
const r = (a: number, b: number): number => a + rng.next() * (b - a);

/** Escombros con gravedad y rebote. Solo decoran: no chocan con los autos. */
export class Debris {
  readonly pieces: Piece[] = [];
  constructor(private readonly ground: (x: number, z: number, y: number) => number) {}
  throw(kind: Scrap, x: number, y: number, z: number, vx: number, vy: number, vz: number): void {
    if (this.pieces.length >= MAX) this.pieces.shift();
    this.pieces.push({ kind, p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(vx, vy, vz), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r(0, 6), r(0, 6), r(0, 6))), w: new THREE.Vector3(r(-9, 9), r(-6, 6), r(-9, 9)), t: 0, still: false });
  }
  /** `n` piezas al azar de una lista, abiertas alrededor de un punto. */
  burst(kinds: readonly Scrap[], n: number, x: number, y: number, z: number, vx: number, vz: number, force: number): void { for (let i = 0; i < n; i++) this.throw(kinds[Math.floor(rng.next() * kinds.length)]!, x + r(-0.7, 0.7), y + r(0, 0.6), z + r(-0.7, 0.7), vx + r(-force, force), r(0.35, 1.1) * force, vz + r(-force, force)); }
  update(dt: number): void {
    let o = 0; for (const c of this.pieces) {
      c.t += dt; if (c.t > LIFE) continue; this.pieces[o++] = c; if (c.still) continue;
      c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); const a = c.w.length(); if (a > 0.01) c.q.premultiply(DQ.setFromAxisAngle(AX.copy(c.w).divideScalar(a), a * dt)).normalize();
      const g = this.ground(c.p.x, c.p.z, c.p.y) + REST[c.kind]; if (c.p.y < g && c.v.y < 0) {
        c.p.y = g; c.v.y *= -0.34; c.v.x *= 0.62; c.v.z *= 0.62; c.w.multiplyScalar(0.55);
        if (c.v.length() < 0.9) { c.still = true; AX.set(0, 1, 0).applyQuaternion(c.q); c.q.premultiply(DQ.setFromUnitVectors(AX, P.set(0, AX.y < 0 ? -1 : 1, 0))); } // queda acostada
      }
    } this.pieces.length = o;
  }
  /** Al final de su vida se hunde en vez de desaparecer de golpe. */
  draw(put: (kind: Scrap, p: THREE.Vector3, q: THREE.Quaternion) => void): void { for (const c of this.pieces) { P.copy(c.p); P.y -= Math.max(0, c.t - LIFE + 1.5) * 0.4; put(c.kind, P, c.q); } }
  clear(): void { this.pieces.length = 0; }
}
