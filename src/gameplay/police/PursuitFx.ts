import type * as THREE from 'three';
import type { OneShot } from '@/shared/contracts';
import type { CarDecals, Particles } from '@/rendering/effects/Effects';
import type { Debris, Scrap } from '@/rendering/effects/Debris';
import { WRECK_LIFE, type Unit } from './PoliceSystem';
import { POLICE_CARS } from './PoliceCars';
import { FALL, type Site } from './Breakers';
import { BREAKER_LENGTH, type BreakerModel } from './models';

type Play = (name: OneShot, o: { gain?: number; x: number; y: number; z: number; rate?: number }) => void;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a), FAR = 160;
const PIECES: Record<BreakerModel, readonly Scrap[]> = { andamio: ['d-tubo', 'd-tabla', 'd-tubo', 'd-tabla'], valla: ['d-chapa', 'd-tubo', 'd-tabla'], tanque: ['d-chapa', 'd-tubo'], grua: ['d-tubo', 'd-tubo', 'd-chapa'], gas: ['d-chapa', 'd-panel', 'd-tubo'] };
/** Cuánto arde una patrulla destruida (s): se apaga justo al desaparecer. */
const BURN = WRECK_LIFE;

/** Lo que se ve y se oye al destruir patrullas y derribar estructuras. */
export class PursuitFx {
  /** Avisa de una sacudida: fuerza 0..1 según la distancia a la cámara. */ onShake: ((k: number) => void) | null = null;
  private readonly flashes: { x: number; y: number; z: number; t: number; life: number; k: number }[] = [];
  constructor(private readonly particles: Particles, private readonly debris: Debris, private readonly play: Play) {}
  private shake(x: number, z: number, cam: THREE.Vector3, k: number): void { const d = Math.hypot(x - cam.x, z - cam.z), f = k * Math.max(0, 1 - d / 90); if (f > 0.03) this.onShake?.(f); }
  private fireball(x: number, y: number, z: number, vx: number, vz: number, k: number): void {
    const p = this.particles; for (let i = 0; i < 34 * k; i++) p.emit('fire', x + rnd(-1.1, 1.1) * k, y + rnd(0, 1), z + rnd(-1.1, 1.1) * k, vx * 0.5 + rnd(-6, 6) * k, rnd(0.5, 8) * k, vz * 0.5 + rnd(-6, 6) * k, rnd(0.3, 0.85) * k, rnd(0.3, 0.9), 1);
    for (let i = 0; i < 18 * k; i++) p.emit('soot', x + rnd(-1.6, 1.6) * k, y + rnd(1, 3) * k, z + rnd(-1.6, 1.6) * k, vx * 0.4 + rnd(-4, 4) * k, rnd(1.5, 7) * k, vz * 0.4 + rnd(-4, 4) * k, rnd(0.35, 0.75) * k, rnd(1.4, 3.2), 0.5);
    this.flashes.push({ x, y: y + 0.6, z, t: 0, life: 0.45, k: 2.2 * k });
  }
  private sparks(x: number, y: number, z: number, vx: number, vz: number, n: number, floor: number): void { for (let i = 0; i < n; i++) this.particles.emit('spark', x, y, z, vx * 0.6 + rnd(-8, 8), rnd(1, 9), vz * 0.6 + rnd(-8, 8), rnd(0.012, 0.03), rnd(0.5, 1.5), 1, floor); }
  /** Una patrulla se destruye. */
  wreck(u: Unit, cam: THREE.Vector3): void {
    const b = u.body, P = b.pos, V = b.vel, d = Math.hypot(P.x - cam.x, P.z - cam.z), at = { x: P.x, y: P.y + 0.6, z: P.z }; this.play('crumple', { ...at, gain: 1.3 }); this.play('explosion', { ...at, gain: 1.1, rate: rnd(0.94, 1.1) }); this.shake(P.x, P.z, cam, 0.8); if (d > FAR) return;
    const hx = Math.sin(b.heading), hz = Math.cos(b.heading); this.fireball(P.x + hx * 1.5, P.y + 0.7, P.z + hz * 1.5, V.x, V.z, 1); this.sparks(P.x, P.y + 0.5, P.z, V.x, V.z, 55, P.y);
    this.debris.burst(['d-panel', 'd-chapa', 'd-chapa'], 5, P.x, P.y + 0.7, P.z, V.x * 0.7, V.z * 0.7, 5); this.debris.throw('d-llanta', P.x + hz, P.y + 0.4, P.z - hx, V.x * 0.9 + hz * 3, 4.5, V.z * 0.9 - hx * 3); this.debris.throw('d-defensa', P.x + hx * 2.5, P.y + 0.5, P.z + hz * 2.5, V.x * 1.05 + hx * 3, 4, V.z * 1.05 + hz * 3);
  }
  /** La base cede: cruje, suelta chispas y polvo. */
  fall(s: Site, cam: THREE.Vector3): void { this.play('creak', { x: s.x, y: s.y + 3, z: s.z, gain: 1.2 }); this.sparks(s.x, s.y + 0.5, s.z, 0, 0, 36, s.y); this.debris.burst(PIECES[s.model], 4, s.x, s.y + 1, s.z, 0, 0, 4); this.shake(s.x, s.z, cam, 0.5); if (s.model === 'gas') { this.fireball(s.x, s.y + 1, s.z, 0, 0, 1.7); this.play('explosion', { x: s.x, y: s.y + 1, z: s.z, gain: 1.5, rate: 0.85 }); this.shake(s.x, s.z, cam, 1); } }
  /** Toca el suelo: polvo a lo largo, pedazos y, según lo que sea, agua o fuego. */
  land(s: Site, cam: THREE.Vector3): void {
    const L = BREAKER_LENGTH[s.model], fx = Math.sin(s.h), fz = Math.cos(s.h), p = this.particles, mid = { x: s.x + fx * L * 0.6, y: s.y + 0.4, z: s.z + fz * L * 0.6 }; this.play('collapse', { ...mid, gain: 1.3, rate: rnd(0.92, 1.05) }); this.shake(mid.x, mid.z, cam, 1); if (Math.hypot(mid.x - cam.x, mid.z - cam.z) > FAR) return;
    for (let i = 0; i < 54; i++) { const u = rnd(1, L), v = rnd(-2.6, 2.6), out = Math.sign(v) * rnd(1, 6); p.emit(s.model === 'tanque' && u > 7 ? 'smoke' : 'dust', s.x + fx * u + fz * v, s.y + 0.2, s.z + fz * u - fx * v, fz * out + rnd(-1, 1), rnd(0.4, 2.6), -fx * out + rnd(-1, 1), rnd(0.35, 0.8), rnd(1.2, 2.8), 0.5); }
    for (const u of [0.45, 0.65, 0.9]) { const x = s.x + fx * L * u, z = s.z + fz * L * u; this.sparks(x, s.y + 0.3, z, 0, 0, 14, s.y); this.debris.burst(PIECES[s.model], 5, x, s.y + 0.6, z, fx * 2, fz * 2, 4.5); }
    if (s.model === 'tanque') for (let i = 0; i < 90; i++) { const a = rnd(0, 6.283), v = rnd(2, 12); p.emit('spray', mid.x + fx * 3, s.y + 0.5, mid.z + fz * 3, Math.sin(a) * v + fx * 4, rnd(1.5, 7), Math.cos(a) * v + fz * 4, rnd(0.25, 0.6), rnd(0.7, 1.6), 0.5); } // revienta con toda el agua adentro
    if (s.model === 'gas') this.fireball(mid.x, s.y + 0.6, mid.z, fx * 3, fz * 3, 1.3);
  }
  /** Humo y fuego continuos según el daño de cada patrulla. */
  update(dt: number, units: readonly Unit[], sites: readonly Site[], cam: THREE.Vector3): void {
    if (dt <= 0) return; const p = this.particles;
    for (const u of units) {
      const b = u.body, hurt = 1 - u.health; if (hurt < 0.35 || Math.hypot(b.pos.x - cam.x, b.pos.z - cam.z) > 130) continue; const q = b.rot, c = POLICE_CARS[u.heavy ? 'suv' : 'sedan'], z = c.l * 0.3, y = c.hood; // punto del capó en el mundo
      const x0 = b.pos.x + 2 * (q.x * q.z + q.w * q.y) * z + 2 * (q.x * q.y - q.w * q.z) * y, y0 = b.pos.y + 2 * (q.y * q.z - q.w * q.x) * z + (1 - 2 * (q.x * q.x + q.z * q.z)) * y, z0 = b.pos.z + (1 - 2 * (q.x * q.x + q.y * q.y)) * z + 2 * (q.y * q.z + q.w * q.x) * y, dead = u.wreck >= 0, burn = dead ? Math.max(0, 1 - u.wreck / BURN) : 0;
      const rate = dead ? 9 + 12 * burn : 6 + 22 * (hurt - 0.35); if (Math.random() < dt * rate) p.emit(dead || hurt > 0.6 ? 'soot' : 'smoke', x0 + rnd(-0.4, 0.4), y0, z0 + rnd(-0.4, 0.4), b.vel.x * 0.35 + rnd(-0.5, 0.5), rnd(0.8, 2), b.vel.z * 0.35 + rnd(-0.5, 0.5), rnd(0.28, 0.5), rnd(1.3, 2.6), 0.3 + 0.35 * hurt);
      if (burn > 0) { if (Math.random() < dt * 34 * burn) p.emit('fire', x0 + rnd(-0.55, 0.55), y0 - 0.1, z0 + rnd(-0.55, 0.55), b.vel.x * 0.7 + rnd(-0.4, 0.4), rnd(0.6, 1.8), b.vel.z * 0.7 + rnd(-0.4, 0.4), rnd(0.25, 0.5) * (0.5 + 0.5 * burn), rnd(0.3, 0.6), 0.9); this.flashes.push({ x: x0, y: y0 + 0.3, z: z0, t: 0, life: 0.03, k: 0.5 * burn }); }
      else if (hurt > 0.65 && Math.random() < dt * 5) this.sparks(x0, y0, z0, b.vel.x, b.vel.z, 4, b.pos.y);
    }
    for (const s of sites) if (s.state === 'falling' && s.t < FALL && Math.random() < dt * 40) p.emit('dust', s.x + rnd(-1.6, 1.6), s.y + 0.2, s.z + rnd(-1.6, 1.6), rnd(-2, 2), rnd(0.3, 1.6), rnd(-2, 2), 0.4, 1.4, 0.45); else if (s.model === 'gas' && s.state === 'down' && s.t < 8 && Math.hypot(s.x - cam.x, s.z - cam.z) < 130 && Math.random() < dt * 40) { const f = Math.random() < 0.6; p.emit(f ? 'fire' : 'soot', s.x + rnd(-1.1, 1.1), s.y + (f ? 0.3 : 1), s.z + rnd(-1.1, 1.1), rnd(-0.6, 0.6), rnd(0.8, 2.6), rnd(-0.6, 0.6), rnd(0.35, 0.75), f ? rnd(0.4, 0.8) : 2.4, f ? 0.95 : 0.6); }
    for (let i = this.flashes.length - 1; i >= 0; i--) if ((this.flashes[i]!.t += dt) > this.flashes[i]!.life) this.flashes.splice(i, 1);
    this.debris.update(dt);
  }
  draw(d: CarDecals): void { for (const f of this.flashes) { const k = f.k * (1 - f.t / (f.life + 0.02)) * rnd(0.75, 1); d.glow(f.x, f.y, f.z, 1.1 * k, 0.48 * k, 0.13 * k, 1.6 + 2.2 * f.k); } }
  clear(): void { this.flashes.length = 0; this.debris.clear(); }
}
