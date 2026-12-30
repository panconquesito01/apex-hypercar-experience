import { clamp } from '@/shared/random';
import type { PhysicsWorld, Touch } from '@/physics/PhysicsWorld';
import type { VehicleBody } from '@/physics/VehicleBody';
import type { CarDecals, Particles } from './Effects';

/** Por debajo de esta velocidad de resbalón (m/s) la chapa no echa chispas. */
export const SCRAPE_MIN = 3;
/** Chispas por segundo según lo rápido que resbala la carrocería contra lo que toca. */
export const scrapeRate = (slide: number): number => (slide < SCRAPE_MIN ? 0 : Math.min(420, 24 + slide * 10));
const rnd = (a: number, b: number): number => a + Math.random() * (b - a), FAR = 90;

/** Chispas de carrocería: continuas mientras un auto se raya y en estallido cuando choca. */
export class Scrapes {
  private readonly debt = new Map<number, number>(); private readonly seen = new Set<number>(); private readonly glows: { x: number; y: number; z: number; t: number; k: number }[] = []; private readonly list: Touch[] = [];
  constructor(private readonly physics: PhysicsWorld, private readonly particles: Particles) {}
  /** Un paso de física para un auto. Devuelve la velocidad a la que se está rayando (0 si no roza). Llamar a `begin` antes del primero. */
  begin(): void { this.seen.clear(); }
  step(dt: number, b: VehicleBody, cam: { x: number; y: number; z: number }, main: boolean): number {
    const h = b.body.handle; this.seen.add(h); if (b.speed < SCRAPE_MIN && !main) return 0; if (Math.hypot(b.pos.x - cam.x, b.pos.z - cam.z) > FAR) return 0;
    let top = 0; this.physics.touching(b.body, this.list);
    for (const c of this.list) {
      if (this.seen.has(c.other) && c.other !== h) continue; // el otro auto ya soltó las chispas de este roce
      const rx = b.vel.x - c.vx, rz = b.vel.z - c.vz, into = rx * c.nx + rz * c.nz, sx = rx - c.nx * into, sz = rz - c.nz * into, slide = Math.hypot(sx, sz), rate = scrapeRate(c.moving ? slide * 2.6 + (slide > 0.8 ? 3 : 0) : slide) * (main ? 1 : 0.6); if (!rate) continue; // dos autos a la par resbalan poco entre sí, pero la chapa igual se raya
      const y = clamp(c.y, b.pos.y + 0.28, b.pos.y + 0.72); let n = (this.debt.get(h) ?? 0) + rate * dt; top = Math.max(top, slide);
      for (; n >= 1; n--) {
        if (c.wood) { if (Math.random() < 0.25) this.particles.emit('chip', c.x, y, c.z, sx * 0.3 + rnd(-2, 2), rnd(1, 3.5), sz * 0.3 + rnd(-2, 2), rnd(0.015, 0.035), 0.8, 1, b.pos.y); continue; }
        const f = rnd(0.25, 0.85), o = rnd(0.2, 3), w = 1.2 + slide * 0.05; // salen arrastradas por el auto, abiertas hacia afuera del muro, y se van quedando atrás
        this.particles.emit('spark', c.x + rnd(-0.12, 0.12), y + rnd(-0.12, 0.16), c.z + rnd(-0.12, 0.12), c.vx + sx * f + c.nx * o + rnd(-w, w), rnd(-0.6, 3.6), c.vz + sz * f + c.nz * o + rnd(-w, w), rnd(0.009, 0.021), rnd(0.3, 0.95), 1, b.pos.y);
      }
      this.debt.set(h, n); if (!c.wood) this.glow(c.x + c.nx * 0.12, y, c.z + c.nz * 0.12, clamp(slide / 26, 0.25, 1));
    }
    return top;
  }
  /** Golpe en un punto. `dv` es el cambio de velocidad (m/s) y (nx, nz) hacia dónde rebota el auto. */
  burst(x: number, y: number, z: number, nx: number, nz: number, vx: number, vz: number, dv: number, floor: number): void {
    const n = Math.min(60, Math.round(6 + dv * 7)), w = 2.5 + Math.min(6, dv);
    for (let i = 0; i < n; i++) this.particles.emit('spark', x, y + rnd(-0.1, 0.25), z, vx * 0.5 + nx * rnd(0.5, 4) + rnd(-w, w), rnd(0.5, 2.5 + Math.min(5, dv)), vz * 0.5 + nz * rnd(0.5, 4) + rnd(-w, w), rnd(0.011, 0.026), rnd(0.4, 1.2), 1, floor);
    this.glow(x, y, z, clamp(dv / 5, 0.4, 1.6));
  }
  private glow(x: number, y: number, z: number, k: number): void { if (this.particles.density > 0 && this.glows.length < 24) this.glows.push({ x, y, z, t: 0.07, k }); }
  /** Resplandor donde roza: parpadea y se apaga solo. */
  draw(d: CarDecals, dt: number): void { let o = 0; for (const g of this.glows) { const f = g.k * rnd(0.45, 1) * clamp(g.t / 0.07, 0, 1); d.glow(g.x, g.y, g.z, 0.5 * f, 0.2 * f, 0.055 * f, 0.5 + 0.3 * g.k); if ((g.t -= dt) > 0) this.glows[o++] = g; } this.glows.length = o; }
  clear(): void { this.debt.clear(); this.glows.length = 0; }
}
