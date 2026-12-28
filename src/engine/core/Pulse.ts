import { clamp, damp } from '@/shared/random';
/** Velocidad del mundo con el pulso activo. */
export const PULSE_SCALE = 0.32;
const DRAIN = 5, REFILL = 26, MIN = 0.12;
/** Cámara lenta con reserva propia: dura unos cinco segundos reales y se recarga despacio, solo rodando rápido. */
export class Pulse {
  level = 1; on = false; /** 0..1 suavizado, para imagen y sonido. */ mix = 0;
  toggle(speed: number): boolean { if (this.on) this.on = false; else if (this.level > MIN && speed > 4) this.on = true; else return false; return true; }
  /** Avanza en tiempo real y devuelve la escala del mundo. */
  update(dt: number, speed: number, allowed: boolean): number {
    if (!allowed) this.on = false;
    if (this.on) { this.level = Math.max(0, this.level - dt / DRAIN); if (this.level <= 0 || speed < 2) this.on = false; } else this.level = Math.min(1, this.level + (dt / REFILL) * clamp((speed - 14) / 20, 0, 1.4));
    this.mix = damp(this.mix, this.on ? 1 : 0, 9, dt); if (this.mix < 0.004) this.mix = 0; return 1 + (PULSE_SCALE - 1) * this.mix;
  }
  reset(): void { this.level = 1; this.on = false; this.mix = 0; }
}
