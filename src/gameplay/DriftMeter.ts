import type { DriftHud } from '@/shared/contracts';
import { clamp } from '@/shared/random';
import type { VehicleBody } from '@/physics/VehicleBody';

/** Nombre del derrape según los puntos cobrados. */
export const DRIFT_RANKS: [number, string][] = [[12000, 'Leyenda'], [7000, 'Brutal'], [3500, 'Gran derrape'], [1200, 'Buen derrape'], [0, 'Derrape']];
/** Puntos por segundo de un derrape: velocidad por ángulo. La misma cuenta sirve para los eventos y para la calle. */
export const driftRate = (speed: number, angle: number): number => speed * Math.min(1.1, Math.abs(angle)) * 34;
/** Pausa en la que se puede enlazar con el siguiente derrape antes de cobrar (s). */
const GRACE = 1.1, MIN = 250;

/** Cadena de derrape: acumula mientras la cola va suelta, permite enlazar curvas y se pierde con un choque. */
export class DriftMeter {
  readonly hud: DriftHud = { state: 'idle', points: 0, mult: 1, angle: 0, grace: 0, label: '', links: 0 }; private side = 0; private show = 0; private combo = 0;
  onBank: ((points: number, label: string) => void) | null = null;
  reset(): void { this.combo = this.show = this.side = 0; Object.assign(this.hud, { state: 'idle', points: 0, mult: 1, angle: 0, grace: 0, label: '', links: 0 }); }
  step(dt: number, b: Pick<VehicleBody, 'drifting' | 'speed' | 'driftAngle' | 'shock' | 'surface'>): void {
    const h = this.hud; h.angle = b.drifting ? Math.abs(b.driftAngle) : 0;
    if (h.state === 'banked' || h.state === 'lost') { if ((this.show -= dt) > 0 && !b.drifting) return; this.reset(); }
    if (h.state === 'live' && b.shock > 0.35) { if (h.points < MIN) { this.reset(); return; } h.state = 'lost'; h.label = 'Perdido'; this.show = 1.4; return; }
    if (b.drifting && b.speed > 6 && Math.abs(b.driftAngle) > 0.12) {
      const s = Math.sign(b.driftAngle); if (h.state === 'live' && s !== this.side && this.side) { h.links++; this.combo = Math.min(4, this.combo + 0.5); } // enlazar de lado a lado vale más que alargar
      this.side = s; h.state = 'live'; h.grace = 1; this.combo = Math.min(4, this.combo + dt * 0.55); h.mult = 1 + this.combo; h.points += driftRate(b.speed, b.driftAngle) * dt * h.mult; return;
    }
    if (h.state !== 'live') return;
    if ((h.grace -= dt / GRACE) > 0) return;
    if (h.points < MIN) { this.reset(); return; }
    h.points = Math.round(h.points / 10) * 10; h.label = DRIFT_RANKS.find(([n]) => h.points >= n)![1]; h.state = 'banked'; h.grace = 0; this.show = 1.8; this.onBank?.(h.points, h.label);
  }
}
/** Lo que deja cobrar un derrape: nitro siempre; en la calle, además, unos créditos. */
export const driftReward = (points: number): { nitro: number; credits: number } => ({ nitro: clamp(points / 14000, 0.05, 0.45), credits: Math.min(250, Math.round(points / 250) * 10) });
