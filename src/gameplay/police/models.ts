import { Geo, box, type RawGeo } from '@/world/streaming/Geo';
import { O, PM, lathe, limb, set, tube } from '@/world/props/propKit';
import type { C3, V3 } from '@/world/streaming/Geo';
import type { Scrap } from '@/rendering/effects/Debris';

export type BreakerModel = 'andamio' | 'valla' | 'tanque' | 'grua' | 'gas';
export const BREAKER_LIST: readonly BreakerModel[] = ['andamio', 'valla', 'tanque', 'grua', 'gas'];
/** Alto de cada estructura: hasta dónde llega sobre la calle al caer. */
export const BREAKER_LENGTH: Record<BreakerModel, number> = { andamio: 14, valla: 13.5, tanque: 14.5, grua: 15, gas: 13.5 };
/** Alturas donde se quiebra: cada estructura son tres tramos que caen encadenados. */
export const BREAKER_CUTS: Record<BreakerModel, readonly [number, number, number]> = { andamio: [0, 4.2, 8.4], valla: [0, 4, 7.4], tanque: [0, 4.4, 8.6], grua: [0, 4.6, 9.2], gas: [0, 4, 7.6] };
export const PARTS = [0, 1, 2] as const;
const STEEL: C3 = [0.42, 0.44, 0.46], RUST: C3 = [0.4, 0.2, 0.1], WARN: C3 = [0.95, 0.62, 0.05], WHITE: C3 = [0.85, 0.84, 0.8], DARK: C3 = [0.12, 0.12, 0.13], CRANE: C3 = [0.9, 0.55, 0.04];

/** Tramo `part` de una estructura, con el origen en su punto de quiebre; cae hacia +Z. */
export function breakerGeometry(kind: BreakerModel, part: number): RawGeo {
  const g = new Geo(), cuts = BREAKER_CUTS[kind], y0 = cuts[part]!, y1 = cuts[part + 1] ?? 99, top = part === 2;
  // Las barras largas se cortan en la frontera de cada tramo; el resto va entero en el tramo de su altura.
  const bar = (a: V3, b: V3, r: number, n = 6): void => { const [p, q] = a[1] <= b[1] ? [a, b] : [b, a]; if (p[1] === q[1]) { if (p[1] >= y0 && p[1] < y1) limb(g, p, q, r, r, n); return; } const at = (y: number): V3 => { const k = (y - p[1]) / (q[1] - p[1]); return [p[0] + (q[0] - p[0]) * k, y, p[2] + (q[2] - p[2]) * k]; }, lo = Math.max(p[1], y0), hi = Math.min(q[1], y1); if (hi - lo > 0.01) limb(g, at(lo), at(hi), r, r, n); };
  const has = (y: number): boolean => y >= y0 && y < y1, bx = (x: number, y: number, z: number, w: number, h: number, d: number): void => { if (has(y)) box(g, O, x, y, z, w, h, d, 63); };
  /** Escalera de mano vertical. */
  const ladder = (x: number, z: number, from: number, to: number): void => { set(g, PM.Plain, 0.45, 0.7, STEEL); for (const s of [-0.2, 0.2]) bar([x + s, from, z], [x + s, to, z], 0.025, 5); for (let y = from + 0.3; y < to; y += 0.4) bar([x - 0.2, y, z], [x + 0.2, y, z], 0.016, 4); };
  if (kind === 'andamio') {
    set(g, PM.Plain, 0.5, 0.7, STEEL); const W = 1.9, D = 1.1, H = 12.6, L = 6;
    for (const x of [-W, 0, W]) for (const z of [-D, D]) { bar([x, 0, z], [x, H + 1, z], 0.05); if (part === 0) lathe(g, x, z, [[0.16, 0], [0.16, 0.04], [0.07, 0.1]], 8); }
    for (let i = 1; i <= L; i++) { const y = (H / L) * i; for (const z of [-D, D]) { bar([-W, y, z], [W, y, z], 0.04); bar([-W, y + 0.95, z], [W, y + 0.95, z], 0.028, 5); bar([i % 2 ? -W : W, y - H / L, z], [i % 2 ? W : -W, y, z], 0.03); } for (const x of [-W, W]) bar([x, y, -D], [x, y, D], 0.04); }
    set(g, PM.Wood, 0.85, 0, [0.62, 0.46, 0.28]); for (let i = 1; i <= L; i++) for (const z of [-0.72, 0, 0.72]) bx(0, (H / L) * i + 0.03, z, W * 2 - 0.1, 0.05, 0.66);
    ladder(1.45, -0.5, 0.1, H); set(g, PM.Plain, 0.95, 0, [0.08, 0.3, 0.2]); for (let i = 1; i < L; i += 2) bx(0, (H / L) * i + 0.1, D + 0.07, W * 2, H / L - 0.35, 0.015); // malla de obra
    set(g, PM.Plain, 0.55, 0.5, RUST); if (top) for (let i = 0; i < 9; i++) tube(g, -2.6, H + 0.22 + Math.floor(i / 5) * 0.24, -0.72 + (i % 5) * 0.34, 0.12, 'x', 5.2, 8);
    set(g, PM.Concrete, 0.95, 0, [0.6, 0.58, 0.54]); for (const [x, y] of [[-1.1, 4.3], [0.9, 8.5]] as const) bx(x, y, 0.2, 0.9, 0.5, 0.6); // sacos de cemento
    set(g, PM.Plain, 0.6, 0, WARN); for (const x of [-W, W]) bx(x, 0, D + 0.06, 0.3, 1.1, 0.06);
  } else if (kind === 'valla') {
    set(g, PM.Plain, 0.5, 0.7, STEEL); for (const x of [-2.4, 2.4]) { bar([x, 0, 0.35], [x, 13, 0], 0.15, 8); bar([x, 0, -1.3], [x, 9.5, -0.1], 0.09); for (let i = 1; i < 6; i++) bar([x, i * 1.5, 0.3 - i * 0.03], [x, i * 1.5 + 0.7, -1.2 + i * 0.17], 0.035); }
    bar([-2.4, 0.6, -1.2], [2.4, 6.6, -0.45], 0.04); bar([2.4, 0.6, -1.2], [-2.4, 6.6, -0.45], 0.04); for (const y of [2.6, 5.2]) bar([-2.4, y, 0.25], [2.4, y, 0.25], 0.05);
    for (const y of [8.2, 10.6, 12.8]) bar([-4.6, y, -0.1], [4.6, y, -0.1], 0.06); set(g, PM.Plain, 0.6, 0.3, DARK); bx(0, 7.9, 0.12, 9.6, 5.4, 0.2);
    if (top) { g.data(PM.Ad, 130, 0, 90); g.color([0.95, 0.95, 0.95]); g.quad([-4.65, 8.05, 0.24], [4.65, 8.05, 0.24], [4.65, 13.15, 0.24], [-4.65, 13.15, 0.24], [0, 0, 1]); }
    set(g, PM.Wood, 0.9, 0, [0.5, 0.4, 0.28]); bx(0, 7.8, 0.75, 9.4, 0.06, 0.9); set(g, PM.Plain, 0.5, 0.6, STEEL); bar([-4.7, 8.7, 1.18], [4.7, 8.7, 1.18], 0.025, 5); for (let x = -4.7; x < 5; x += 2.35) bar([x, 7.85, 1.18], [x, 8.7, 1.18], 0.022, 5);
    set(g, PM.Plain, 0.4, 0.6, DARK); for (const x of [-3.2, 0, 3.2]) { bar([x, 7.9, 0.4], [x, 7.95, 1.75], 0.03, 5); bx(x, 7.95, 1.7, 0.6, 0.18, 0.26); } set(g, PM.HeadLight, 0.1, 0.1, [0.95, 0.9, 0.8]); for (const x of [-3.2, 0, 3.2]) bx(x, 8.135, 1.7, 0.5, 0.03, 0.2);
    set(g, PM.Plain, 0.6, 0, WARN); for (const x of [-2.4, 2.4]) bx(x, 0, 0.5, 0.42, 1.2, 0.08);
  } else if (kind === 'tanque') {
    set(g, PM.Plain, 0.5, 0.6, STEEL); const f = 1.9; for (const x of [-f, f]) for (const z of [-f, f]) { bar([x, 0, z], [x * 0.78, 9.2, z * 0.78], 0.13, 8); if (part === 0) lathe(g, x, z, [[0.34, 0], [0.34, 0.18], [0.16, 0.22]], 8); }
    for (const y of [3, 6]) { const k = f * (1 - (y / 9.2) * 0.22); for (const s of [-1, 1]) { bar([-k, y, s * k], [k, y, s * k], 0.06); bar([s * k, y, -k], [s * k, y, k], 0.06); bar([-k, y, s * k], [k * 0.92, y + 3, s * k * 0.92], 0.035); bar([k, y, s * k], [-k * 0.92, y + 3, s * k * 0.92], 0.035); } }
    set(g, PM.Paint, 0.5, 0.3, RUST); bar([0, 0, 0], [0, 8.8, 0], 0.22, 10); ladder(1.62, 1.75, 0.6, 9);
    if (top) {
      set(g, PM.Paint, 0.45, 0.2, [0.62, 0.14, 0.1]); lathe(g, 0, 0, [[0.05, 8.7], [1.9, 9.25], [2.35, 9.5], [2.35, 12.7]], 22); set(g, PM.Paint, 0.45, 0.2, WHITE); lathe(g, 0, 0, [[2.42, 12.7], [2.42, 12.95], [1.2, 13.9], [0.02, 14.3]], 22); lathe(g, 0, 0, [[2.38, 10.5], [2.385, 11.6], [2.36, 11.62]], 22);
      set(g, PM.Plain, 0.45, 0.7, DARK); for (const y of [9.7, 10.35, 11.75, 12.4]) lathe(g, 0, 0, [[2.36, y], [2.41, y + 0.02], [2.41, y + 0.09], [2.36, y + 0.11]], 22);
      set(g, PM.Plain, 0.5, 0.6, STEEL); lathe(g, 0, 0, [[2.3, 9.42], [3, 9.42], [3, 9.48], [2.3, 9.48]], 22); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28319, b = ((i + 1) / 16) * 6.28319, p = (t: number, y: number): V3 => [Math.cos(t) * 2.95, y, Math.sin(t) * 2.95]; bar(p(a, 9.48), p(a, 10.4), 0.022, 5); bar(p(a, 10.4), p(b, 10.4), 0.022, 5); }
    }
    set(g, PM.Plain, 0.6, 0, WARN); for (const x of [-f, f]) bx(x, 0, f + 0.16, 0.34, 1.2, 0.08);
  } else if (kind === 'grua') {
    set(g, PM.Concrete, 0.95, 0, [0.6, 0.6, 0.58]); bx(0, 0, 0, 3, 0.5, 3); set(g, PM.Paint, 0.5, 0.3, CRANE); const m = 0.62, H = 12.4;
    for (const x of [-m, m]) for (const z of [-m, m]) bar([x, 0.4, z], [x, H, z], 0.075); for (let i = 0; i < 9; i++) { const y = 0.7 + i * 1.3, a = i % 2 ? m : -m; for (const s of [-m, m]) { bar([-m, y, s], [m, y, s], 0.04); bar([s, y, -m], [s, y, m], 0.04); bar([a, y, s], [-a, y + 1.3, s], 0.035); bar([s, y, a], [s, y + 1.3, -a], 0.035); } } ladder(0, 0.1, 0.6, H - 0.4);
    if (top) {
      set(g, PM.Paint, 0.5, 0.3, CRANE); for (const s of [-0.5, 0.5]) bar([-3.4, H, s], [7.2, H, s], 0.06); bar([-1.6, H + 1, 0], [7, H + 0.75, 0], 0.055); for (let i = 0; i < 11; i++) { const x = -3 + i * 0.93, k = i % 2 ? 0.5 : -0.5; bar([x, H, -0.5], [x, H, 0.5], 0.03, 5); if (x > -1.7 && x < 6.6) { bar([x, H, k], [x + 0.46, H + 0.9, 0], 0.03, 5); bar([x + 0.46, H + 0.9, 0], [x + 0.93, H, -k], 0.03, 5); } }
      bar([0, H, 0], [0, 14.8, 0], 0.09); set(g, PM.Plain, 0.4, 0.8, DARK); bar([5.6, H + 0.8, 0], [0, 14.7, 0], 0.02, 5); bar([-3.2, H, 0], [0, 14.7, 0], 0.02, 5); bar([5, 9.9, 0], [5, H, 0], 0.018, 5); bx(5, 9.6, 0, 0.3, 0.35, 0.2);
      set(g, PM.Concrete, 0.95, 0, [0.55, 0.55, 0.53]); bx(-2.8, H - 1.1, 0, 1, 1.2, 1.1); set(g, PM.Paint, 0.4, 0.2, WHITE); bx(0.2, H - 1.75, 0.95, 1.1, 1.6, 1); set(g, PM.Glass, 0.1, 0.1, [0.02, 0.025, 0.03]); bx(0.2, H - 1.15, 1.42, 0.95, 0.85, 0.1); set(g, PM.Red, 0.4, 0, [1, 0.1, 0.05]); bx(0, 14.8, 0, 0.18, 0.18, 0.18);
    }
    set(g, PM.Plain, 0.6, 0, WARN); for (const x of [-1.2, 1.2]) bx(x, 0.5, 1.45, 0.4, 0.9, 0.08);
  } else {
    // Tótem de combustible: panel de precios sobre dos columnas y cilindros de gas en la base.
    set(g, PM.Paint, 0.4, 0.3, WHITE); for (const x of [-1.35, 1.35]) { bar([x, 0, -0.1], [x, 12.8, -0.1], 0.2, 10); if (part === 0) lathe(g, x, -0.1, [[0.42, 0], [0.42, 0.25], [0.22, 0.3]], 10); }
    set(g, PM.Plain, 0.55, 0.3, DARK); bx(0, 7.7, 0, 3.7, 5.2, 0.55); set(g, PM.Paint, 0.35, 0.2, [0.78, 0.1, 0.06]); bx(0, 12.9, 0, 3.9, 0.45, 0.65); bx(0, 7.6, 0, 3.8, 0.16, 0.62); bx(0, 4.3, 0, 3, 1.5, 0.4);
    if (top) { g.data(PM.Ad, 130, 0, 90); g.color([0.95, 0.95, 0.95]); g.quad([-1.7, 10.4, 0.29], [1.7, 10.4, 0.29], [1.7, 12.75, 0.29], [-1.7, 12.75, 0.29], [0, 0, 1]); set(g, PM.HeadLight, 0.2, 0, [0.9, 0.55, 0.12]); for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) bx(-0.1 + k * 0.42, 8.05 + i * 0.78, 0.28, 0.26, 0.42, 0.03); set(g, PM.Paint, 0.5, 0, WHITE); for (let i = 0; i < 3; i++) bx(-1.1, 8.1 + i * 0.78, 0.28, 0.85, 0.3, 0.03); }
    if (part === 0) { set(g, PM.Concrete, 0.95, 0, [0.6, 0.6, 0.58]); bx(0, 0, 0.1, 4, 0.16, 1.7); for (const [i, x] of [-0.75, 0, 0.75].entries()) { set(g, PM.Paint, 0.3, 0.3, i === 1 ? [0.78, 0.1, 0.06] : WHITE); lathe(g, x, 0.35, [[0.05, 0.18], [0.3, 0.24], [0.33, 0.4], [0.33, 1.75], [0.24, 1.98], [0.06, 2.05]], 14); set(g, PM.Plain, 0.4, 0.8, DARK); lathe(g, x, 0.35, [[0.07, 2.05], [0.09, 2.2], [0.02, 2.24]], 8); } }
    set(g, PM.Plain, 0.6, 0, WARN); for (const x of [-1.7, 1.7]) bx(x, 0.16, 0.8, 0.36, 1, 0.08);
  }
  const out = g.finish()!; for (let i = 1; i < out.position.length; i += 3) out.position[i]! -= y0; out.min[1] -= y0; out.max[1] -= y0; return out;
}
/** Escombro centrado en su origen y acostado sobre Y. */
export function scrapGeometry(kind: Scrap): RawGeo {
  const g = new Geo(); if (kind === 'd-llanta') { set(g, PM.Plain, 0.9, 0, [0.03, 0.03, 0.032]); lathe(g, 0, 0, [[0.18, -0.1], [0.31, -0.1], [0.33, -0.05], [0.33, 0.05], [0.31, 0.1], [0.18, 0.1]], 14); set(g, PM.Plain, 0.4, 0.8, STEEL); lathe(g, 0, 0, [[0.02, -0.05], [0.19, -0.08], [0.19, 0.08], [0.02, 0.05]], 10); }
  else if (kind === 'd-tubo') { set(g, PM.Plain, 0.5, 0.7, STEEL); tube(g, -0.8, 0, 0, 0.05, 'x', 1.6, 7); }
  else if (kind === 'd-tabla') { set(g, PM.Wood, 0.9, 0, [0.6, 0.44, 0.27]); box(g, O, 0, -0.03, 0, 1.5, 0.06, 0.24, 63); }
  else if (kind === 'd-defensa') { set(g, PM.Paint, 0.45, 0.2, [0.05, 0.055, 0.065]); box(g, O, 0, -0.1, 0, 1.5, 0.2, 0.1, 63); box(g, O, 0.68, -0.1, -0.16, 0.12, 0.2, 0.3, 63); }
  else { set(g, PM.Paint, 0.4, 0.3, kind === 'd-panel' ? WHITE : [0.05, 0.055, 0.065]); for (const s of [-1, 1]) { const n: V3 = [s * 0.35, 0.94, 0]; for (const e of [1, -1]) g.quad([0, 0.1 + e * 0.008, -0.32], [s * 0.45, -0.05 + e * 0.008, -0.3], [s * 0.42, -0.06 + e * 0.008, 0.3], [0, 0.1 + e * 0.008, 0.34], [n[0] * e, n[1] * e, 0]); } }
  return g.finish()!;
}
const bar = (g: Geo, a: V3, b: V3, r: number): void => limb(g, a, b, r, r, 6);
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
