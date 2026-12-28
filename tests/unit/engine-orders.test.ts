import { describe, expect, it } from 'vitest';
import { CHARACTER } from '@/vehicles/config/character';
import { DRIVE } from '@/vehicles/config/specs';
import { SR, render } from '../voices';

/** Reparto de energía por orden del cigüeñal (0,5 a 24) al 80 % del régimen y a fondo, y comparación de cada auto con su motor real. */
function orders(id: string): { top: number; share: (o: number) => number; rough: number } {
  const a = DRIVE.get(id)!.audio, x = render(a, 0.8, 1, 1.5), hz = (a.idleRpm + (a.maxRpm - a.idleRpm) * 0.8) / 60, e: number[] = [];
  for (let k = 1; k <= 48; k++) { let c = 0, s = 0; const w = (Math.PI * k * hz) / SR; for (let i = 0; i < x.length; i++) { const v = x[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length)); c += v * Math.cos(w * i); s += v * Math.sin(w * i); } e.push(c * c + s * s); }
  const all = e.reduce((p, v) => p + v, 0), bank = a.cylinders / 2;
  return { top: (e.indexOf(Math.max(...e)) + 1) / 2, share: (o) => e[o * 2 - 1]! / all, rough: e.reduce((p, v, i) => p + ((i + 1) % bank ? v : 0), 0) / all };
}
describe('órdenes del motor (sintetizador real)', () => {
  it('doce y dieciséis cilindros cantan en múltiplos de su bancada', () => {
    for (const [id, v] of Object.entries(CHARACTER)) if (v.voice.cylinders >= 12) expect(orders(id).top % (v.voice.cylinders / 2), id).toBe(0);
  }, 30000);
  it('el V8 cruzado borbotea y el plano no', () => {
    const cross = ['ccx', 'agera-rs'].map((id) => orders(id).rough), flat = ['jesko-absolut', 'bmw-m3-gtr', 'ferrari-f40', 'cc850'].map((id) => orders(id).rough);
    expect(Math.min(...cross)).toBeGreaterThan(0.15); expect(Math.max(...flat)).toBeLessThan(0.14);
  }, 30000);
  it('tres, cuatro y seis cilindros conservan su orden de encendido', () => { expect(orders('bmw-i8').share(1.5)).toBeGreaterThan(0.2); expect(orders('bmw-m3-e30').top).toBe(2); expect(orders('bmw-m4-csl').top).toBe(3); }, 30000);
});
