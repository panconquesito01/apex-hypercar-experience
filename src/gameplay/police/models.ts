import { Geo, box, type RawGeo } from '@/world/streaming/Geo';
import { O, PM, lathe, limb, set, tube } from '@/world/props/propKit';
import type { C3, V3 } from '@/world/streaming/Geo';

export type BreakerModel = 'andamio' | 'valla' | 'tanque';
/** Alto de cada estructura: hasta dónde llega sobre la calle al caer. */
export const BREAKER_LENGTH: Record<BreakerModel, number> = { andamio: 14, valla: 13.5, tanque: 14.5 };
const STEEL: C3 = [0.42, 0.44, 0.46], RUST: C3 = [0.4, 0.2, 0.1], WARN: C3 = [0.95, 0.62, 0.05];
const bar = (g: Geo, a: V3, b: V3, r: number): void => limb(g, a, b, r, r, 6);

/** Estructuras derribables. Base en el origen; caen hacia +Z. */
export function breakerGeometry(kind: BreakerModel): RawGeo {
  const g = new Geo();
  if (kind === 'andamio') {
    set(g, PM.Plain, 0.5, 0.7, STEEL); const W = 1.9, D = 1.1, H = 12.6, L = 6;
    for (const x of [-W, 0, W]) for (const z of [-D, D]) bar(g, [x, 0, z], [x, H, z], 0.05);
    for (let i = 1; i <= L; i++) { const y = (H / L) * i; for (const z of [-D, D]) { bar(g, [-W, y, z], [W, y, z], 0.04); bar(g, [i % 2 ? -W : W, y - H / L, z], [i % 2 ? W : -W, y, z], 0.03); } for (const x of [-W, W]) bar(g, [x, y, -D], [x, y, D], 0.04); }
    set(g, PM.Wood, 0.85, 0, [0.62, 0.46, 0.28]); for (let i = 1; i <= L; i++) box(g, O, 0, (H / L) * i + 0.03, 0, W * 2 - 0.1, 0.06, D * 2 - 0.1, 63);
    set(g, PM.Plain, 0.55, 0.5, RUST); for (let i = 0; i < 9; i++) tube(g, -2.6, H + 0.22 + Math.floor(i / 5) * 0.24, -0.72 + (i % 5) * 0.34, 0.12, 'x', 5.2, 8);
    set(g, PM.Plain, 0.6, 0, WARN); for (const x of [-W, W]) box(g, O, x, 0, D + 0.06, 0.3, 1.1, 0.06, 63);
  } else if (kind === 'valla') {
    set(g, PM.Plain, 0.5, 0.7, STEEL); for (const x of [-2.4, 2.4]) { bar(g, [x, 0, 0.35], [x, 13, 0], 0.13); bar(g, [x, 0, -1.3], [x, 9.5, -0.1], 0.08); for (let i = 1; i < 6; i++) bar(g, [x, i * 1.5, 0.3 - i * 0.03], [x, i * 1.5 + 0.7, -1.2 + i * 0.17], 0.035); }
    for (const y of [8.2, 10.6, 12.8]) bar(g, [-4.6, y, -0.1], [4.6, y, -0.1], 0.06); set(g, PM.Plain, 0.6, 0.3, [0.12, 0.12, 0.13]); box(g, O, 0, 7.9, 0.12, 9.6, 5.4, 0.2, 63);
    g.data(PM.Ad, 130, 0, 90); g.color([0.95, 0.95, 0.95]); g.quad([-4.65, 8.05, 0.24], [4.65, 8.05, 0.24], [4.65, 13.15, 0.24], [-4.65, 13.15, 0.24], [0, 0, 1]); set(g, PM.Wood, 0.9, 0, [0.5, 0.4, 0.28]); box(g, O, 0, 7.8, 0.7, 9, 0.06, 0.8, 63);
    set(g, PM.Plain, 0.6, 0, WARN); for (const x of [-2.4, 2.4]) box(g, O, x, 0, 0.5, 0.42, 1.2, 0.08, 63);
  } else {
    set(g, PM.Plain, 0.5, 0.6, STEEL); const f = 1.9; for (const x of [-f, f]) for (const z of [-f, f]) bar(g, [x, 0, z], [x * 0.78, 9.2, z * 0.78], 0.11);
    for (const y of [3, 6]) { const k = f * (1 - (y / 9.2) * 0.22); for (const s of [-1, 1]) { bar(g, [-k, y, s * k], [k, y, s * k], 0.05); bar(g, [s * k, y, -k], [s * k, y, k], 0.05); bar(g, [-k, y, s * k], [k * 0.92, y + 3, s * k * 0.92], 0.03); } }
    set(g, PM.Paint, 0.45, 0.2, [0.62, 0.14, 0.1]); lathe(g, 0, 0, [[0.05, 8.7], [1.9, 9.25], [2.35, 9.5], [2.35, 12.7]], 18); set(g, PM.Paint, 0.45, 0.2, [0.85, 0.84, 0.8]); lathe(g, 0, 0, [[2.42, 12.7], [2.42, 12.95], [1.2, 13.9], [0.02, 14.3]], 18);
    set(g, PM.Plain, 0.6, 0, WARN); for (const x of [-f, f]) box(g, O, x, 0, f + 0.16, 0.34, 1.2, 0.08, 63);
  }
  return g.finish()!;
}
/** Helicóptero de vigilancia de Port Meridian: cabina, botalón, deriva y patines. +Z al frente. */
export function heliGeometry(): RawGeo {
  const g = new Geo(), dark: C3 = [0.03, 0.045, 0.08], white: C3 = [0.8, 0.82, 0.85];
  const hull = (z0: number, z1: number, a: readonly [number, number, number], b: readonly [number, number, number], c: C3, m: number = PM.Paint): void => { set(g, m, 0.3, 0.2, c); const n = 12, P = (q: readonly [number, number, number], z: number, t: number): V3 => [Math.cos(t) * q[0], q[2] + Math.sin(t) * q[1], z]; for (let i = 0; i < n; i++) { const t = (i / n) * 6.28319, u = ((i + 1) / n) * 6.28319, k = (t + u) / 2; g.quad(P(a, z0, t), P(a, z0, u), P(b, z1, u), P(b, z1, t), [Math.cos(k), Math.sin(k), (a[0] - b[0]) / Math.max(0.3, Math.abs(z1 - z0)) * 0.6 * Math.sign(z1 - z0)]); } };
  hull(-1.6, 0.4, [0.75, 0.8, 1.6], [1.0, 1.08, 1.45], dark); hull(0.4, 1.7, [1.0, 1.08, 1.45], [0.86, 0.9, 1.35], [0.02, 0.025, 0.03], PM.Glass); hull(1.7, 2.7, [0.86, 0.9, 1.35], [0.1, 0.12, 1.0], [0.02, 0.025, 0.03], PM.Glass); hull(-6.2, -1.6, [0.13, 0.15, 1.95], [0.75, 0.8, 1.6], dark);
  set(g, PM.Paint, 0.35, 0.1, white); box(g, O, 0, 1.75, -5.9, 0.09, 1.7, 0.8, 63); box(g, O, 0, 1.95, -5.3, 1.9, 0.07, 0.45, 63); box(g, O, 0, 2.45, -0.5, 0.7, 0.32, 1.7, 63); tube(g, 0, 2.75, -0.4, 0.09, 'y', 0.5, 8);
  set(g, PM.Plain, 0.4, 0.8, STEEL); for (const s of [-1, 1]) { bar(g, [s * 1.05, 0.05, -1.7], [s * 1.05, 0.05, 1.9], 0.05); for (const z of [-0.9, 0.9]) bar(g, [s * 0.6, 0.7, z], [s * 1.05, 0.05, z], 0.04); }
  set(g, PM.HeadLight, 0.1, 0.1, [0.9, 0.92, 0.95]); lathe(g, 0, 1.55, [[0.02, 0.2], [0.24, 0.26], [0.2, 0.52]], 10);
  return g.finish()!;
}
export function rotorGeometry(): RawGeo { const g = new Geo(); set(g, PM.Plain, 0.6, 0.2, [0.05, 0.05, 0.055]); for (const a of [0, Math.PI / 2]) { const c = Math.cos(a), s = Math.sin(a); limb(g, [-5 * c, 0, -5 * s], [5 * c, 0, 5 * s], 0.09, 0.09, 4); } return g.finish()!; }
