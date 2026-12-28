import type { WeatherKind } from '@/shared/contracts';
import { Rng, damp } from '@/shared/random';
export interface WeatherState { cloud: number; haze: number; rain: number; fog: number; fogHeight: number; wind: number; saturation: number; warmth: number }
const P: Record<WeatherKind, WeatherState> = {
  clear: { cloud: 0.05, haze: 1, rain: 0, fog: 0.00021, fogHeight: 420, wind: 0.25, saturation: 1.06, warmth: 0.25 }, cloudy: { cloud: 0.7, haze: 1.7, rain: 0, fog: 0.00034, fogHeight: 420, wind: 0.5, saturation: 0.98, warmth: 0 },
  rain: { cloud: 0.92, haze: 2.4, rain: 0.6, fog: 0.00062, fogHeight: 230, wind: 0.6, saturation: 0.95, warmth: -0.15 }, storm: { cloud: 1, haze: 3, rain: 1, fog: 0.00095, fogHeight: 260, wind: 1, saturation: 0.88, warmth: -0.3 },
  fog: { cloud: 0.75, haze: 3.4, rain: 0, fog: 0.0034, fogHeight: 95, wind: 0.12, saturation: 0.9, warmth: 0 },
};
/** Transiciones suaves; la humedad sube con la lluvia y se seca lentamente. */
export class Weather {
  kind: WeatherKind = 'clear'; readonly state: WeatherState = { ...P.clear }; wetness = 0; flash = 0; thunder = 0; private timer = 420; private bolt = 9; auto = true; private readonly rng = new Rng(90210);
  onThunder: ((delay: number) => void) | null = null;
  set(k: WeatherKind, instant = false): void { this.kind = k; this.timer = 300 + this.rng.next() * 420; if (instant) { Object.assign(this.state, P[k]); this.wetness = P[k].rain > 0 ? 0.6 + 0.4 * P[k].rain : 0; } }
  update(dt: number): void {
    const t = P[this.kind], s = this.state; for (const k of Object.keys(t) as (keyof WeatherState)[]) s[k] = damp(s[k], t[k], 0.14, dt);
    this.wetness = s.rain > 0.05 ? Math.min(0.45 + 0.55 * s.rain, this.wetness + dt * 0.03 * (0.4 + s.rain)) : Math.max(0, this.wetness - dt * 0.006);
    if (this.auto && (this.timer -= dt) < 0) { const r = this.rng.next(); this.set(this.kind === 'storm' ? 'rain' : r < 0.42 ? 'clear' : r < 0.68 ? 'cloudy' : r < 0.86 ? 'rain' : r < 0.94 ? 'fog' : 'storm'); }
    this.flash = Math.max(0, this.flash - dt * 5); if (this.kind === 'storm' && s.rain > 0.7 && (this.bolt -= dt) < 0) { this.bolt = 6 + this.rng.next() * 16; this.flash = 1; this.onThunder?.(0.6 + this.rng.next() * 3); }
  }
}
