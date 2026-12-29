import { Rng } from '@/shared/random';
import type { Lot } from '../types';
import { Frame, Geo, box, prism, type C3 } from '../streaming/Geo';
import { deco, pylon, rail, stack, stadium } from './landmarks';
import { DRIVE_U, slabsOf, type Slab } from './slabs';
import { CK, type ColliderList } from '../roads/roadMesh';

/** Estilos que interpreta el shader de fachadas (data.x). */
export const FS = { Plain: 0, Glass: 1, Punched: 2, Ribbon: 3, Balcony: 4, Store: 5, Corrugated: 6, Roof: 7, Brick: 8, House: 9, Neon: 10, Metal: 11, Tile: 12, Beacon: 13, Sign: 14 } as const;
const STONE: C3[] = [[0.52, 0.45, 0.36], [0.4, 0.375, 0.35], [0.58, 0.53, 0.45], [0.33, 0.32, 0.315], [0.5, 0.39, 0.3], [0.27, 0.285, 0.31], [0.55, 0.5, 0.41], [0.43, 0.41, 0.36], [0.36, 0.3, 0.255]];
const BRICK: C3[] = [[0.4, 0.17, 0.12], [0.47, 0.23, 0.15], [0.33, 0.18, 0.14], [0.5, 0.33, 0.22], [0.26, 0.155, 0.135], [0.44, 0.27, 0.17]];
const GLASS: C3[] = [[0.1, 0.16, 0.2], [0.07, 0.11, 0.15], [0.14, 0.17, 0.17], [0.09, 0.13, 0.13], [0.16, 0.14, 0.12]];
const STUCCO: C3[] = [[0.68, 0.58, 0.43], [0.66, 0.47, 0.31], [0.7, 0.67, 0.59], [0.55, 0.4, 0.3], [0.5, 0.56, 0.52], [0.68, 0.43, 0.29], [0.43, 0.52, 0.58], [0.64, 0.38, 0.32], [0.62, 0.55, 0.33]];
const TILE: C3[] = [[0.4, 0.17, 0.11], [0.2, 0.2, 0.21], [0.33, 0.21, 0.16], [0.46, 0.24, 0.15]];
const METAL: C3[] = [[0.46, 0.5, 0.52], [0.3, 0.36, 0.4], [0.5, 0.42, 0.34], [0.35, 0.4, 0.36], [0.55, 0.55, 0.53]];
export const NEON: C3[] = [[1, 0.42, 0.12], [1, 0.12, 0.16], [0.2, 0.75, 1], [1, 0.85, 0.5], [0.3, 1, 0.62], [1, 0.25, 0.55]];
export const CONTAINER: C3[] = [[0.5, 0.12, 0.08], [0.09, 0.24, 0.4], [0.62, 0.36, 0.08], [0.16, 0.33, 0.24], [0.5, 0.5, 0.48], [0.3, 0.13, 0.2]];
const ROOF: C3 = [0.22, 0.22, 0.225], FOUND: C3 = [0.34, 0.33, 0.32];
type Poly = [number, number][];
const rect = (w: number, d: number): Poly => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const chamfer = (w: number, d: number, c: number): Poly => [[-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c]];
const round = (w: number, d: number, n = 20): Poly => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = 0.55; return [(Math.sign(c) * Math.abs(c) ** q * w) / 2, (Math.sign(s) * Math.abs(s) ** q * d) / 2]; });

const clamp1 = (x: number, m: number): number => Math.max(-m, Math.min(m, x));
export interface PropSink { add(type: string, x: number, y: number, z: number, yaw: number, scale: number, color?: C3, tilt?: readonly [number, number]): void }

/** Rótulo luminoso 8:1 con marca del atlas; vertical = banderola perpendicular a la fachada. */
function signBoard(g: Geo, f: Frame, x: number, y: number, z: number, len: number, brand: number, c: C3, vertical = false): void {
  const h = len / 8; g.data(FS.Metal, brand, 0, 0); g.color([0.05, 0.05, 0.055]); if (vertical) box(g, f, x, y - 0.1, z, 0.2, len + 0.2, h + 0.2, 63); else box(g, f, x, y - 0.08, z + 0.07, len + 0.2, h + 0.16, 0.1, 63);
  g.data(FS.Sign, brand, 0, 0); g.color(c);
  if (vertical) for (const s of [1, -1]) g.quad(f.p(x + s * 0.11, y + len, z + (s * h) / 2), f.p(x + s * 0.11, y, z + (s * h) / 2), f.p(x + s * 0.11, y, z - (s * h) / 2), f.p(x + s * 0.11, y + len, z - (s * h) / 2), f.n(s, 0, 0));
  else g.quad(f.p(x + len / 2, y, z), f.p(x - len / 2, y, z), f.p(x - len / 2, y + h, z), f.p(x + len / 2, y + h, z), f.n(0, 0, -1));
}
/** En Brumal dos de cada tres torres son escalonadas. */
const isDeco = (l: Lot): boolean => l.district === 'brumal' && l.seed % 3 !== 0;
const BRICKY: Partial<Record<Lot['district'], number>> = { brumal: 0.72, foundry: 0.9, campus: 1 };
export function buildLot(l: Lot, g: Geo, col: ColliderList, props: PropSink, terrain: (x: number, z: number) => number): void {
  const R = new Rng(l.seed + 17), f = new Frame(l.x, l.y, l.z, l.a), sd = l.seed % 256;
  const st = (style: number, c: C3, fh = 3.5): (() => void) => () => { g.data(style, sd, 0, Math.min(255, fh * 25)); g.color(c); };
  const collide = (w: number, d: number, h: number, u = 0, v = 0, turn = 0, deep = 4): void => { const p = f.p(u, (h - deep) / 2, v); col.push(p[0], p[1], p[2], w / 2, (h + deep) / 2, d / 2, l.a + turn, CK.Building); };
  /** Losa inclinada con faldón: apoya en el terreno nivelado por todos sus lados. */
  const paveY = (q: Slab, u: number, v: number): number => q.y0 + q.gu * u + q.gv * v;
  const pave = (q: Slab, c: C3, skirt = 1.4): void => {
    st(FS.Plain, c)(); const P = (a: number, b: number, h = 0): [number, number, number] => { const u = q.u + a * q.hw, v = q.v + b * q.hd; return [...f.p(u, paveY(q, u, v) + h, v)] as [number, number, number]; };
    g.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), f.n(-q.gu, 1, -q.gv), 0, q.hw * 2, 0, q.hd * 2);
    for (const [a, b, c2, d2, nx, nz] of [[-1, -1, 1, -1, 0, -1], [1, 1, -1, 1, 0, 1], [1, -1, 1, 1, 1, 0], [-1, 1, -1, -1, -1, 0]] as const) g.quad(P(a, b, -skirt), P(c2, d2, -skirt), P(c2, d2), P(a, b), f.n(nx, 0, nz), 0, nx ? q.hd * 2 : q.hw * 2, 0, skirt);
  };
  const grad = (q: Slab): [number, number] => { const [x, , z] = f.n(q.gu, 0, q.gv); return [x, z]; };
  const park = (q: Slab, u: number, v: number, turn: number): void => { const p = f.p(u, paveY(q, u, v), v); props.add('parked', p[0], p[1], p[2], l.a + turn, 1, undefined, grad(q)); col.push(p[0], p[1] + 0.7, p[2], 0.88, 0.7, 2.15, l.a + turn, CK.Building); };
  const slabs = slabsOf(l);
  const plinth = (w: number, d: number): void => { st(FS.Plain, FOUND)(); box(g, f, 0, -6, 0, w + 0.5, 6.12, d + 0.5, 31); };
  const roofKit = (w: number, d: number, y: number, n: number): void => {
    st(FS.Metal, [0.42, 0.43, 0.44])(); for (let i = 0; i < n; i++) { const s = R.range(1.4, 3.2); box(g, f, R.range(-w * 0.34, w * 0.34), y, R.range(-d * 0.34, d * 0.34), s, R.range(1, 2.1), s * R.range(0.7, 1.3)); }
  };
  const parapet = (w: number, d: number, y: number, c: C3, h = 1, t = 0.4, out = 0): void => { st(FS.Plain, c)(); const W = w + out * 2, D = d + out * 2; box(g, f, 0, y, -D / 2 + t / 2, W, h, t, 31 | 32); box(g, f, 0, y, D / 2 - t / 2, W, h, t, 31 | 32); box(g, f, -W / 2 + t / 2, y, 0, t, h, D - t * 2, 31 | 32); box(g, f, W / 2 - t / 2, y, 0, t, h, D - t * 2, 31 | 32); };
  const sign = (y: number, w: number, z: number): void => { signBoard(g, f, R.range(-0.1, 0.1) * w, y - 0.1, z - 0.16, Math.min(w * 0.8, R.range(6.5, 10)), R.int(0, 31), R.pick(NEON)); };
  const awnings = (w: number, z: number): void => { const n = Math.max(1, Math.floor(w / 6)), c = R.pick([...BRICK, ...TILE, [0.1, 0.22, 0.2] as C3, [0.12, 0.14, 0.25] as C3]); for (let i = 0; i < n; i++) if (R.next() < 0.65) { const x = ((i + 0.5) / n - 0.5) * w, a = (w / n) * 0.42; st(FS.Plain, c)(); g.quad(f.p(x - a, 3.25, z), f.p(x + a, 3.25, z), f.p(x + a, 2.7, z - 1.3), f.p(x - a, 2.7, z - 1.3), f.n(0, 0.9, -0.43)); g.quad(f.p(x - a, 3.24, z), f.p(x + a, 3.24, z), f.p(x + a, 2.69, z - 1.3), f.p(x - a, 2.69, z - 1.3), f.n(0, -0.9, 0.43)); g.quad(f.p(x - a, 2.7, z - 1.3), f.p(x + a, 2.7, z - 1.3), f.p(x + a, 2.42, z - 1.31), f.p(x - a, 2.42, z - 1.31), f.n(0, 0, -1)); } };

  /** Volumen real en la fachada: pilastras, cornisas, canaletas y balcones salientes. Azar propio para no alterar el resto. */
  const Q = new Rng(l.seed + 4021);
  const relief = (w: number, d: number, y0: number, y1: number, fh: number, c: C3, style: number): void => {
    const hh = y1 - y0; if (hh < 3) return; st(FS.Plain, c)(); const kind = Q.int(0, 2), proud = Q.range(0.22, 0.42);
    if (kind !== 1) { const n = Math.max(2, Math.round(w / Q.range(5, 7.5))), m = Math.max(1, Math.round(d / 7)); for (let k = 0; k <= n; k++) for (const s of [-1, 1]) box(g, f, clamp1((k / n - 0.5) * w, w / 2 - 0.25), y0, s * (d / 2 + proud / 2 - 0.02), 0.55, hh, proud, 11 | 4); for (let k = 0; k <= m; k++) for (const s of [-1, 1]) box(g, f, s * (w / 2 + proud / 2 - 0.02), y0, clamp1((k / m - 0.5) * d, d / 2 - 0.25), proud, hh, 0.55, 15); }
    const step = kind === 1 ? 1 : 2; for (let y = y0 + fh * step; y < y1 - 1.2; y += fh * step) box(g, f, 0, y - 0.12, 0, w + proud * 1.5, 0.26, d + proud * 1.5, 63);
    box(g, f, 0, y1 - 0.75, 0, w + 0.9, 0.22, d + 0.9, 63);
    if (style === FS.Brick || style === FS.Punched) { const n = Math.floor(w / 6), pick = Q.next(); if (pick < 0.55) for (let y = 4.2 + fh; y < y1 - 2.5; y += fh) for (let k = 0; k < n; k++) { if (Q.next() < 0.45) continue; const x = ((k + 0.5) / n - 0.5) * w; st(FS.Plain, [c[0] * 0.9, c[1] * 0.9, c[2] * 0.9])(); box(g, f, x, y, -d / 2 - 0.55, 2.7, 0.14, 1.1, 63); st(FS.Metal, [0.09, 0.09, 0.1])(); box(g, f, x, y + 0.14, -d / 2 - 1.07, 2.7, 0.9, 0.04, 12 | 16); for (const s of [-1, 1]) box(g, f, x + s * 1.33, y + 0.14, -d / 2 - 0.55, 0.04, 0.9, 1.06, 3 | 16); } }
    st(FS.Metal, [0.2, 0.2, 0.21])(); box(g, f, w / 2 - 0.9, y0, -d / 2 - 0.1, 0.12, hh, 0.12, 11);
  };
  const kit = { g, f, st, collide, R, FS };
  if (l.kind === 'stadium') stadium(l, kit);
  else if (l.kind === 'rail') rail(l, kit);
  else if (l.kind === 'pylon') pylon(l, kit);
  else if (l.kind === 'tower' && isDeco(l)) { const brick = R.next() < 0.4; deco(l, kit, brick ? R.pick(BRICK) : R.pick(STONE), brick, sign); awnings(l.w, -l.d / 2); }
  else if (l.kind === 'tower') {
    const t = R.int(0, 4), glass = t < 3, c = glass ? R.pick(GLASS) : R.pick(STONE), trim = glass ? ([0.5, 0.52, 0.54] as C3) : ([c[0] * 0.8, c[1] * 0.8, c[2] * 0.8] as C3), style = glass ? FS.Glass : t === 3 ? FS.Punched : FS.Ribbon, fh = R.range(3.4, 4.1);
    plinth(l.w, l.d);
    const pod = R.range(9, 17), w0 = l.w, d0 = l.d; prism(g, f, rect(w0, d0), 0, 5.2, null, st(FS.Store, R.pick(STONE), 5.2)); prism(g, f, rect(w0, d0), 5.2, pod, st(FS.Roof, ROOF), st(glass ? FS.Ribbon : style, glass ? R.pick(STONE) : c, fh)); parapet(w0, d0, pod, trim, 0.9, 0.35, 0.25); st(FS.Plain, trim)(); box(g, f, 0, 5, 0, w0 + 0.7, 0.45, d0 + 0.7, 63); sign(5.5, w0, -d0 / 2); collide(w0, d0, pod);
    let y = pod, w = w0 * R.range(0.78, 0.92), d = d0 * R.range(0.78, 0.92); const steps = l.h > 90 ? R.int(2, 3) : R.int(1, 2), shape = R.int(0, 3);
    for (let i = 0; i < steps; i++) {
      const y1 = i === steps - 1 ? l.h : y + (l.h - y) * R.range(0.45, 0.68), poly = shape === 0 ? rect(w, d) : shape === 1 ? chamfer(w, d, Math.min(w, d) * 0.17) : shape === 2 ? round(w, d) : rect(w, d);
      prism(g, f, poly, y, y1, st(FS.Roof, ROOF), st(style, c, fh));
      if (shape === 3 || (shape === 0 && !glass)) { const n = Math.round(w / R.range(3, 5)), m = Math.round(d / 4); st(FS.Plain, trim)(); for (let k = 0; k <= n; k++) for (const s of [-1, 1]) box(g, f, (k / n - 0.5) * w, y, (s * d) / 2, 0.42, y1 - y + 0.8, 0.7, 31); for (let k = 0; k <= m; k++) for (const s of [-1, 1]) box(g, f, (s * w) / 2, y, (k / m - 0.5) * d, 0.7, y1 - y + 0.8, 0.42, 31); }
      if (glass && shape !== 2) { const n = Math.round(w / 3.1), m = Math.round(d / 3.1), cut = shape === 1 ? Math.min(w, d) * 0.17 : 0; st(FS.Metal, trim)(); for (let k = 0; k <= n; k++) { const x = (k / n - 0.5) * w; if (Math.abs(x) > w / 2 - cut) continue; for (const s of [-1, 1]) box(g, f, x, y, s * (d / 2 + 0.1), 0.14, y1 - y, 0.3, s > 0 ? 7 : 11); } for (let k = 0; k <= m; k++) { const z = (k / m - 0.5) * d; if (Math.abs(z) > d / 2 - cut) continue; for (const s of [-1, 1]) box(g, f, s * (w / 2 + 0.1), y, z, 0.3, y1 - y, 0.14, s > 0 ? 13 : 14); } }
      if (shape !== 2) parapet(w, d, y1, trim, 1.3, 0.4, 0.15);
      collide(w, d, y1); y = y1; w *= R.range(0.62, 0.82); d *= R.range(0.62, 0.82);
    }
    st(FS.Metal, [0.3, 0.31, 0.33])(); prism(g, f, rect(w * 0.8, d * 0.8), y, y + R.range(3, 6), st(FS.Roof, ROOF), st(FS.Metal, trim)); roofKit(w, d, y, 4);
    if (l.h > 110 && R.next() < 0.75) { const s = R.range(14, 38); st(FS.Metal, [0.55, 0.56, 0.58])(); box(g, f, 0, y + 3, 0, 1.2, s * 0.6, 1.2); box(g, f, 0, y + 3 + s * 0.6, 0, 0.45, s * 0.4, 0.45); st(FS.Beacon, [1, 0.06, 0.03])(); box(g, f, 0, y + 3 + s, 0, 0.9, 0.9, 0.9); }
    if (R.next() < 0.3) { signBoard(g, f, 0, y - 6.5, -d / 2 / 0.8 - 0.25, w * 0.72, R.int(0, 31), R.pick(NEON)); }
  } else if (l.kind === 'midrise' || l.kind === 'garage') {
    const oldTown = l.district === 'oldtown' || l.district === 'highlands', old = oldTown || l.district === 'campus', brick = R.next() < (BRICKY[l.district] ?? 0.5) && !oldTown, c = oldTown ? R.pick(STUCCO) : brick ? R.pick(BRICK) : R.pick(STONE), fh = R.range(3.1, 3.7), style = R.next() < 0.75 ? (brick ? FS.Brick : FS.Punched) : R.next() < 0.5 ? FS.Ribbon : FS.Balcony, trim: C3 = brick ? [0.6, 0.56, 0.5] : [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72];
    plinth(l.w, l.d); prism(g, f, rect(l.w, l.d), 0, 4.2, null, st(FS.Store, brick ? [0.2, 0.19, 0.18] : c, 4.2));
    const deep = R.next() < 0.35 && l.h > 12, hh = l.h; prism(g, f, rect(l.w, l.d), 4.2, deep ? hh * 0.7 : hh, st(FS.Roof, ROOF), st(style, c, fh)); if (deep) prism(g, f, rect(l.w * 0.8, l.d * 0.75), hh * 0.7, hh, st(FS.Roof, ROOF), st(style, c, fh));
    st(FS.Plain, trim)(); box(g, f, 0, 4.05, 0, l.w + 0.5, 0.4, l.d + 0.5, 63); const top = deep ? hh * 0.7 : hh; parapet(l.w, l.d, top - 0.2, trim, 1.25, 0.4, 0.35);
    if (style === FS.Balcony) for (let y = 4.2 + fh; y < top - 2; y += fh) { st(FS.Plain, trim)(); box(g, f, 0, y - 0.15, -l.d / 2 - 0.65, l.w * 0.86, 0.16, 1.3, 63); st(FS.Metal, [0.16, 0.17, 0.18])(); box(g, f, 0, y, -l.d / 2 - 1.28, l.w * 0.86, 0.95, 0.05, 12 | 16); }
    if (brick && R.next() < 0.45) { const tx = R.range(-l.w * 0.25, l.w * 0.25), tz = R.range(-l.d * 0.2, l.d * 0.2); st(FS.Metal, [0.3, 0.2, 0.14])(); prism(g, f, round(3, 3, 10).map(([a, b]) => [a + tx, b + tz]), top + 2.4, top + 5.6, null); st(FS.Metal, [0.2, 0.15, 0.12])(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) box(g, f, tx + a, top, tz + b, 0.18, 2.5, 0.18, 15); }
    relief(l.w, l.d, 4.45, top, fh, trim, style);
    if (old && !deep) { const o = 0.55, A = l.w / 2 + o, B = l.d / 2 + o, r = Math.min(3.4, B * 0.42), e = top + 0.35, C = Math.max(0.4, A - B * 0.9), L = Math.hypot(B, r), M = Math.hypot(A - C, r); st(FS.Tile, R.pick(TILE))(); for (const s of [-1, 1]) { g.quad(f.p(-A, e, s * B), f.p(A, e, s * B), f.p(C, e + r, 0), f.p(-C, e + r, 0), f.n(0, B / L, (s * r) / L), -A, A, 0, L); const N = f.n((s * r) / M, (A - C) / M, 0), i = g.vert(...f.p(s * A, e, -B), ...N, -B, 0); g.vert(...f.p(s * A, e, B), ...N, B, 0); g.vert(...f.p(s * C, e + r, 0), ...N, 0, M); g.tri(i, i + 1, i + 2); } st(FS.Plain, trim)(); box(g, f, 0, e - 0.25, 0, A * 2, 0.25, B * 2, 63); } else roofKit(l.w, l.d, top, R.int(1, 4)); if (R.next() < 0.6) sign(4.3, l.w, -l.d / 2 - 0.2); awnings(l.w, -l.d / 2); collide(l.w, l.d, hh);
    if (R.next() < 0.18) { const q = Math.min(11, hh * 0.55); signBoard(g, f, l.w * 0.42, 6, -l.d / 2 - 0.85, q, R.int(0, 31), R.pick(NEON), true); }
  } else if (l.kind === 'shop') {
    const c = R.pick(STUCCO); plinth(l.w, l.d); prism(g, f, rect(l.w, l.d), 0, l.h, st(FS.Roof, ROOF), st(FS.Store, c, l.h)); parapet(l.w, l.d, l.h - 0.2, c, 1.1); st(FS.Plain, [0.2, 0.2, 0.21])(); box(g, f, 0, l.h - 1.3, -l.d / 2 - 0.9, l.w * 0.95, 0.25, 1.9, 63); sign(l.h + 0.1, l.w, -l.d / 2 - 0.2); roofKit(l.w, l.d, l.h, 2); collide(l.w, l.d, l.h);
  } else if (l.kind === 'hotel') {
    const c = R.pick(STUCCO), fh = 3.3, trim: C3 = [0.86, 0.84, 0.8]; plinth(l.w, l.d); prism(g, f, rect(l.w, l.d), 0, 5, null, st(FS.Store, trim, 5)); prism(g, f, rect(l.w, l.d), 5, l.h, st(FS.Roof, ROOF), st(FS.Balcony, c, fh)); st(FS.Plain, trim)(); box(g, f, 0, 4.8, -2, l.w + 1, 0.5, l.d + 5, 63);
    const bays = Math.max(3, Math.round(l.w / 5)); for (let y = 5 + fh; y < l.h - 1; y += fh) for (const s of [-1, 1]) { st(FS.Plain, trim)(); box(g, f, 0, y - 0.18, s * (l.d / 2 + 0.75), l.w * 0.97, 0.18, 1.5, 63); st(FS.Glass, [0.13, 0.2, 0.22], 1.1)(); box(g, f, 0, y, s * (l.d / 2 + 1.45), l.w * 0.97, 0.95, 0.05, 12); }
    for (let k = 0; k <= bays; k++) for (const s of [-1, 1]) { st(FS.Plain, c)(); box(g, f, (k / bays - 0.5) * l.w * 0.97, 5, s * (l.d / 2 + 0.72), 0.28, l.h - 5.5, 1.45, 15); }
    parapet(l.w, l.d, l.h, trim, 1.2); roofKit(l.w, l.d, l.h, 3); if (l.h > 34) { signBoard(g, f, 0, l.h + 1.4, -l.d / 2 + 0.6, l.w * 0.7, R.int(0, 31), R.pick(NEON)); } collide(l.w, l.d, l.h);
  } else if (l.kind === 'warehouse') {
    const mill = l.district === 'foundry', c = mill ? R.pick(BRICK) : R.pick(METAL), WALL = mill ? FS.Brick : FS.Corrugated, w = l.w, d = l.d, h = l.h * 0.78, rise = l.h - h, saw = R.next() < 0.35; plinth(w, d); st(FS.Plain, [0.4, 0.39, 0.38])(); prism(g, f, rect(w + 0.1, d + 0.1), 0, 1.2, null); prism(g, f, rect(w, d), 1.2, h, null, st(WALL, c)); if (mill) relief(w, d, 1.2, h, 5, [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85], FS.Metal); if (mill && l.seed % 5 < 2) stack(kit, w * 0.32, d * 0.26, l.h + 14 + (l.seed % 17));
    if (saw) { const n = Math.round(w / 9); for (let k = 0; k < n; k++) { const x0 = (k / n - 0.5) * w, x1 = ((k + 1) / n - 0.5) * w, L = Math.hypot(x1 - x0, rise); st(FS.Glass, [0.18, 0.22, 0.23], 1.5)(); g.quad(f.p(x0, h, -d / 2), f.p(x0, h, d / 2), f.p(x0, h + rise, d / 2), f.p(x0, h + rise, -d / 2), f.n(-1, 0, 0), 0, d, 0, rise); st(FS.Corrugated, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8])(); g.quad(f.p(x0, h + rise, -d / 2), f.p(x0, h + rise, d / 2), f.p(x1, h, d / 2), f.p(x1, h, -d / 2), f.n(rise / L, (x1 - x0) / L, 0), 0, d, 0, L); for (const s of [-1, 1]) { const N = f.n(0, 0, s), i = g.vert(...f.p(x0, h, (s * d) / 2), ...N, x0, h); g.vert(...f.p(x0, h + rise, (s * d) / 2), ...N, x0, h + rise); g.vert(...f.p(x1, h, (s * d) / 2), ...N, x1, h); g.tri(i, i + 1, i + 2); } } }
    else { const L = Math.hypot(d / 2 + 0.6, rise), cr: C3 = [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75]; st(FS.Corrugated, cr)(); for (const s of [-1, 1]) g.quad(f.p(-w / 2 - 0.4, h, s * (d / 2 + 0.6)), f.p(w / 2 + 0.4, h, s * (d / 2 + 0.6)), f.p(w / 2 + 0.4, h + rise, 0), f.p(-w / 2 - 0.4, h + rise, 0), f.n(0, (d / 2) / L, (s * rise) / L), 0, w, 0, L); st(WALL, c)(); for (const s of [-1, 1]) { const N = f.n(s, 0, 0), i = g.vert(...f.p((s * w) / 2, h, -d / 2), ...N, 0, h); g.vert(...f.p((s * w) / 2, h, d / 2), ...N, d, h); g.vert(...f.p((s * w) / 2, h + rise, 0), ...N, d / 2, h + rise); g.tri(i, i + 1, i + 2); } st(FS.Metal, [0.5, 0.5, 0.5])(); for (let k = -2; k <= 2; k++) box(g, f, k * w * 0.17, h + rise - 0.4, 0, 1.3, 1.3, 1.3); }
    const doors = Math.max(2, Math.floor(w / 9)); for (let k = 0; k < doors; k++) { const x = ((k + 0.5) / doors - 0.5) * w; st(FS.Corrugated, R.pick(CONTAINER), 1)(); box(g, f, x, 0.9, -d / 2 - 0.06, 3.8, 4, 0.14, 11 | 16); st(FS.Plain, [0.75, 0.6, 0.1])(); box(g, f, x - 2.2, 0, -d / 2 - 0.4, 0.22, 1.2, 0.22); box(g, f, x + 2.2, 0, -d / 2 - 0.4, 0.22, 1.2, 0.22); }
    for (const q of slabs) pave(q, [0.3, 0.295, 0.29]); collide(w, d, l.h);
  } else if (l.kind === 'house') {
    const c = R.pick(STUCCO), rf = R.pick(TILE), modern = R.next() < 0.4, h = l.h, w = l.w, d = l.d; plinth(w, d);
    if (modern) { const h1 = h * 0.52; prism(g, f, rect(w, d), 0, h1, st(FS.Roof, ROOF), st(FS.House, c, h1)); const ox = R.range(-0.15, 0.15) * w; const poly = rect(w * 0.66, d * 0.86).map(([a, b]) => [a + ox, b - 0.9] as [number, number]); prism(g, f, poly, h1, h, st(FS.Roof, ROOF), st(FS.House, R.next() < 0.5 ? [0.33, 0.22, 0.14] : c, h - h1)); st(FS.Plain, [0.88, 0.87, 0.84])(); box(g, f, ox, h, -0.9, w * 0.66 + 1.2, 0.3, d * 0.86 + 1.2, 63); box(g, f, 0, h1 - 0.1, 0, w + 0.8, 0.3, d + 0.8, 63); }
    else { const e = h * 0.68, r = h - e, o = 0.7; prism(g, f, rect(w, d), 0, e, null, st(FS.House, c, e / (h > 7.5 ? 2 : 1))); const hip = d / 2, L = Math.hypot(d / 2 + o, r); st(FS.Tile, rf)(); const A = w / 2 + o, B = d / 2 + o, C = Math.max(0.5, w / 2 - hip); for (const s of [-1, 1]) { const N = f.n(0, B / L, (s * r) / L); g.quad(f.p(-A, e, s * B), f.p(A, e, s * B), f.p(C, h, 0), f.p(-C, h, 0), N, -A, A, 0, L); const M = f.n((s * r) / L, B / L, 0), i = g.vert(...f.p(s * A, e, -B), ...M, -B, 0); g.vert(...f.p(s * A, e, B), ...M, B, 0); g.vert(...f.p(s * C, h, 0), ...M, 0, L); g.tri(i, i + 1, i + 2); } st(FS.Plain, [0.8, 0.78, 0.74])(); box(g, f, 0, e - 0.22, 0, A * 2, 0.22, B * 2, 47); st(FS.Brick, [0.4, 0.24, 0.18])(); box(g, f, w * 0.28, e, d * 0.14, 1, r + 0.7, 1); }
    { const T: C3 = [0.86, 0.84, 0.8], dx = -w * 0.12; st(FS.Plain, T)(); box(g, f, dx, 2.75, -d / 2 - 0.85, 3, 0.2, 1.8, 63); for (const s of [-1, 1]) box(g, f, dx + s * 1.35, 0, -d / 2 - 1.6, 0.18, 2.75, 0.18, 15); box(g, f, dx, 0, -d / 2 - 0.85, 3, 0.16, 1.8, 31); st(FS.Plain, Q.next() < 0.5 ? [0.26, 0.13, 0.07] : [0.08, 0.13, 0.16])(); box(g, f, dx, 0.16, -d / 2 - 0.04, 1.05, 2.15, 0.1, 11 | 16); st(FS.Plain, T)(); for (const s of [-1, 1]) for (const e of [-1, 1]) box(g, f, s * (w / 2 + 0.02), 0, e * (d / 2 + 0.02), 0.28, modern ? h * 0.52 : h * 0.68, 0.28, 15); }
    { const gu = w * DRIVE_U, T: C3 = [0.8, 0.78, 0.74]; st(FS.Plain, c)(); box(g, f, gu, -1.5, -d / 2 - 0.45, 5.4, 4.45, 1.1, 11); st(FS.Plain, T)(); box(g, f, gu, 2.95, -d / 2 - 0.5, 5.8, 0.24, 1.5, 63); st(FS.Corrugated, [0.7, 0.69, 0.66], 1)(); box(g, f, gu, 0.06, -d / 2 - 1.02, 4.3, 2.4, 0.08, 8); st(FS.Plain, T)(); box(g, f, gu, 2.44, -d / 2 - 1.03, 4.7, 0.18, 0.12, 63); for (const s of [-1, 1]) box(g, f, gu + s * 2.25, 0, -d / 2 - 1.03, 0.2, 2.5, 0.12, 11); }
    for (const q of slabs) pave(q, [0.42, 0.41, 0.4]); collide(w, d, h);
    const n = R.int(1, 3); for (let i = 0; i < n; i++) { const p = f.p(R.range(-w * 0.62, w * DRIVE_U - 4.4), 0, -d / 2 - R.range(3, 6)); props.add('bush', p[0], terrain(p[0], p[2]) - 0.1, p[2], R.range(0, 6), R.range(0.8, 1.6)); } if (R.next() < 0.6 && slabs[0]) park(slabs[0], w * DRIVE_U + R.range(-0.3, 0.3), -d / 2 - 3.9, 0);
  } else if (l.kind === 'tank') {
    const c = R.pick([[0.72, 0.71, 0.68], [0.55, 0.56, 0.55], [0.5, 0.32, 0.22]] as C3[]), r = l.w * 0.86; plinth(l.w, l.d); prism(g, f, round(r, r, 28).map(([a, b]) => { const m = Math.hypot(a, b); return [(a / m) * r / 2, (b / m) * r / 2]; }), 0, l.h, st(FS.Metal, c), st(FS.Metal, c)); st(FS.Metal, [0.2, 0.2, 0.2])(); for (const y of [l.h * 0.33, l.h * 0.66, l.h - 0.2]) prism(g, f, round(r, r, 28).map(([a, b]) => { const m = Math.hypot(a, b); return [(a / m) * (r / 2 + 0.12), (b / m) * (r / 2 + 0.12)]; }), y, y + 0.22, () => undefined); for (let k = 0; k < 8; k++) collide(r * 0.735, r * 0.735, l.h, 0, 0, (k * Math.PI) / 16); collide(l.w, l.d, 0.1); // base en pendiente y cilindro, sin esquinas invisibles
  } else if (l.kind === 'yard') {
    for (const q of slabs) pave(q, [0.27, 0.27, 0.27]); const Y = slabs[0]!, tilt = grad(Y), nx = Math.floor(l.w / 14), nz = Math.floor(l.d / 3.4);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (R.next() < 0.24) continue; const s = R.int(1, 4), u = ((i + 0.5) / nx - 0.5) * l.w, v = ((j + 0.5) / nz - 0.5) * l.d; for (let k = 0; k < s; k++) { const p = f.p(u, paveY(Y, u, v) + k * 2.6, v); props.add('container', p[0], p[1], p[2], l.a, 1, R.pick(CONTAINER), tilt); } const p = f.p(u, paveY(Y, u, v) + s * 1.3, v); col.push(p[0], p[1], p[2], 6.1, s * 1.3, 1.22, l.a, CK.Building); }
  } else if (l.kind === 'parking') {
    const Y = slabs[0]!, n = Math.floor(l.w / 2.8), gate = 4.4; for (const q of slabs) pave(q, [0.17, 0.17, 0.175]);
    const line = (u0: number, u1: number, v0: number, v1: number): void => { g.quad(f.p(u0, paveY(Y, u0, v0) + 0.015, v0), f.p(u1, paveY(Y, u1, v0) + 0.015, v0), f.p(u1, paveY(Y, u1, v1) + 0.015, v1), f.p(u0, paveY(Y, u0, v1) + 0.015, v1), f.n(-Y.gu, 1, -Y.gv)); };
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const u = (i / n - 0.5) * (l.w - 0.6), m = u + (l.w - 0.6) / n / 2, inGate = (x: number): boolean => s < 0 && Math.abs(x) < gate; st(FS.Plain, [0.62, 0.62, 0.6])(); if (!inGate(u)) line(u - 0.05, u + 0.05, s * (l.d / 2 - 5.4), s * (l.d / 2 - 0.5)); const full = R.next() < 0.55; if (i < n && full && !inGate(m)) park(Y, m, s * (l.d / 2 - 2.9), s > 0 ? Math.PI : 0); }
    // Bordillo perimetral con la boca de entrada abierta hacia la calle.
    st(FS.Plain, [0.5, 0.49, 0.47])(); const curb = (u0: number, v0: number, u1: number, v1: number): void => { const t = 0.12, dx = u1 === u0 ? t : 0, dz = v1 === v0 ? t : 0, h = (u: number, v: number, k: number): [number, number, number] => [...f.p(u, paveY(Y, u, v) + k, v)] as [number, number, number]; g.quad(h(u0 - dx, v0 - dz, 0.16), h(u1 - dx, v1 - dz, 0.16), h(u1 + dx, v1 + dz, 0.16), h(u0 + dx, v0 + dz, 0.16), f.n(0, 1, 0)); for (const k of [-1, 1]) g.quad(h(u0 + dx * k, v0 + dz * k, -0.3), h(u1 + dx * k, v1 + dz * k, -0.3), h(u1 + dx * k, v1 + dz * k, 0.16), h(u0 + dx * k, v0 + dz * k, 0.16), f.n(dx ? k : 0, 0, dz ? k : 0)); };
    const W = l.w / 2 - 0.12, D = l.d / 2 - 0.12; curb(-W, D, W, D); curb(-W, -D, -W, D); curb(W, -D, W, D); curb(-W, -D, -gate, -D); curb(gate, -D, W, -D);
  } else if (l.kind === 'lighthouse' && l.district === 'oldtown') { // Torre del Reloj, en la plaza
    const S: C3 = [0.62, 0.52, 0.38], T: C3 = [0.78, 0.72, 0.6], W = 7; plinth(l.w, l.d); st(FS.Plain, [0.5, 0.47, 0.42])(); for (let k = 0; k < 3; k++) box(g, f, 0, k * 0.28, 0, l.w - k * 1.1, 0.3, l.d - k * 1.1);
    prism(g, f, rect(W, W), 0.84, 25, null, st(FS.Punched, S, 4.6)); st(FS.Plain, T)(); for (const y of [0.84, 9, 17, 24.6]) box(g, f, 0, y, 0, W + 0.7, 0.55, W + 0.7, 63); for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, f, x * (W / 2), 0.84, z * (W / 2), 0.7, 24, 0.7, 15);
    prism(g, f, rect(W + 0.4, W + 0.4), 25.1, 30.4, st(FS.Roof, ROOF), st(FS.Plain, S)); const R2 = 1.95, cy = 27.8; for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), at = (u: number, h: number, o: number): [number, number, number] => [...f.p(u * c + (W / 2 + 0.2 + o) * s, cy + h, -u * s + (W / 2 + 0.2 + o) * c)] as [number, number, number], N = f.n(s, 0, c), disc = (r: number, o: number): void => { const m = g.vert(...at(0, 0, o), ...N, 0, 0), i0 = g.n; for (let k = 0; k < 24; k++) { const t = (k / 24) * Math.PI * 2; g.vert(...at(Math.cos(t) * r, Math.sin(t) * r, o), ...N, 0, 0); } for (let k = 0; k < 24; k++) g.tri(m, i0 + k, i0 + ((k + 1) % 24)); }, hand = (t: number, r: number, w: number): void => { const x = Math.sin(t), y = Math.cos(t); g.quad(at(-y * w, x * w, 0.09), at(y * w, -x * w, 0.09), at(x * r + y * w * 0.5, y * r - x * w * 0.5, 0.09), at(x * r - y * w * 0.5, y * r + x * w * 0.5, 0.09), N); }; st(FS.Metal, [0.1, 0.1, 0.1])(); disc(R2 + 0.2, 0.03); st(FS.Beacon, [0.95, 0.88, 0.7])(); disc(R2, 0.06); st(FS.Metal, [0.05, 0.05, 0.05])(); for (let k = 0; k < 12; k++) { const t = (k / 12) * Math.PI * 2, x = Math.sin(t), y = Math.cos(t), w = 0.05; g.quad(at(x * 1.6 - y * w, y * 1.6 + x * w, 0.085), at(x * 1.6 + y * w, y * 1.6 - x * w, 0.085), at(x * 1.85 + y * w, y * 1.85 - x * w, 0.085), at(x * 1.85 - y * w, y * 1.85 + x * w, 0.085), N); } hand(5.3, 1.05, 0.09); hand(1.05, 1.55, 0.06); }
    st(FS.Plain, T)(); box(g, f, 0, 30.3, 0, W + 1.3, 0.5, W + 1.3, 63); st(FS.Tile, TILE[0]!)(); { const A = W / 2 + 0.5, e = 30.8, r = l.h - e, L = Math.hypot(A, r); for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), P = (u: number, v: number, h: number): readonly [number, number, number] => f.p(u * c + v * s, h, -u * s + v * c), N = f.n((s * r) / L, A / L, (c * r) / L), i = g.vert(...P(-A, A, e), ...N, -A, 0); g.vert(...P(A, A, e), ...N, A, 0); g.vert(...P(0, 0, l.h), ...N, 0, L); g.tri(i, i + 1, i + 2); } }
    collide(W + 0.4, W + 0.4, 30); collide(l.w - 1, l.d - 1, 0.8);
  } else if (l.kind === 'lighthouse') {
    plinth(l.w, l.d); const ring = (r: number): [number, number][] => Array.from({ length: 18 }, (_, i) => [Math.cos((i / 18) * Math.PI * 2) * r, Math.sin((i / 18) * Math.PI * 2) * r]), bands = 6, top = l.h - 5;
    st(FS.Plain, [0.62, 0.6, 0.55])(); box(g, f, 0, 0, 0, l.w, 1.1, l.d);
    for (let k = 0; k < bands; k++) prism(g, f, ring(3.9 - k * 0.27), 1.1 + (k / bands) * (top - 1.1), 1.1 + ((k + 1) / bands) * (top - 1.1), st(FS.Plain, [0.8, 0.78, 0.74]), st(FS.Plain, k % 2 ? [0.55, 0.09, 0.07] : [0.82, 0.8, 0.76]));
    st(FS.Metal, [0.12, 0.12, 0.13])(); prism(g, f, ring(3.5), top, top + 0.3, st(FS.Metal, [0.2, 0.2, 0.2])); prism(g, f, ring(1.7), top + 0.3, top + 3.1, st(FS.Metal, [0.14, 0.14, 0.15]), st(FS.Beacon, [1, 0.72, 0.36])); prism(g, f, ring(2.2), top + 3.1, top + 3.5, st(FS.Metal, [0.5, 0.08, 0.06]), st(FS.Metal, [0.5, 0.08, 0.06])); prism(g, f, ring(1.1), top + 3.5, l.h, st(FS.Metal, [0.5, 0.08, 0.06]), st(FS.Metal, [0.5, 0.08, 0.06]));
    collide(7.6, 7.6, l.h); collide(l.w, l.d, 1.1);
  } else if (l.kind === 'crane') {
    const c: C3 = R.next() < 0.5 ? [0.62, 0.2, 0.06] : [0.16, 0.3, 0.42]; st(FS.Metal, c)(); for (const x of [-11, 11]) for (const z of [-7, 7]) { box(g, f, x, -4, z, 1.4, 36, 1.4); const p = f.p(x, 8, z); col.push(p[0], p[1], p[2], 0.8, 10, 0.8, l.a, CK.Building); } for (const z of [-7, 7]) { box(g, f, 0, 12, z, 23, 1.2, 1); box(g, f, 0, 30, z, 23, 1.6, 1.2); } for (const x of [-11, 11]) { box(g, f, x, 14, 0, 1, 1.2, 14); box(g, f, x, 30, 0, 1, 1.6, 14); } for (const x of [-2.4, 2.4]) box(g, f, x, 31.6, 14, 1.1, 2, 78, 63); box(g, f, 0, 33.6, -2, 5, 4, 8); box(g, f, 0, 33, 4, 1.4, 15, 1.4); st(FS.Beacon, [1, 0.06, 0.03])(); box(g, f, 0, 48, 4, 0.8, 0.8, 0.8);
  }
}
/** Volumen simplificado para HLOD y proxies de sombra. */
export function buildFar(l: Lot, g: Geo): void {
  if (l.kind === 'parking' || l.kind === 'yard' || l.kind === 'rail') return;
  const R = new Rng(l.seed + 17), f = new Frame(l.x, l.y, l.z, l.a); g.data(1, l.seed % 256, 0, 0);
  const avg = (c: C3): C3 => c;
  if (l.kind === 'stadium') { g.data(0, 0, 0, 0); g.color([0.42, 0.22, 0.16]); prism(g, f, Array.from({ length: 16 }, (_, i) => [Math.cos((i / 8) * Math.PI) * l.w * 0.5, Math.sin((i / 8) * Math.PI) * l.d * 0.5] as [number, number]), -3, 21, () => g.color([0.5, 0.5, 0.51])); return; }
  if (l.kind === 'pylon') { g.data(0, 0, 0, 0); g.color([0.4, 0.13, 0.085]); for (const s of [-1, 1]) box(g, f, s * (l.w / 2 + 0.6), -20, 0, 3, 20 + l.h, 3.4, 31); for (const y of [l.h * 0.5, l.h * 0.93]) box(g, f, 0, y, 0, l.w, 2.4, 2.4, 63); return; }
  if (l.kind === 'tower' && isDeco(l)) { g.color(R.next() < 0.4 ? R.pick(BRICK) : R.pick(STONE)); for (const [k, y0, y1] of [[1, -5, 0.44], [0.8, 0.44, 0.68], [0.6, 0.68, 0.86], [0.36, 0.86, 1.04]] as const) box(g, f, 0, y0 < 0 ? y0 : y0 * l.h, 0, l.w * k, y0 < 0 ? y1 * l.h - y0 : (y1 - y0) * l.h, l.d * k, 31); return; }
  if (l.kind === 'tower') { const t = R.int(0, 4), glass = t < 3, c = glass ? R.pick(GLASS) : R.pick(STONE); g.color(avg(c)); box(g, f, 0, -5, 0, l.w, 18, l.d, 31); box(g, f, 0, 12, 0, l.w * 0.84, l.h * 0.62 - 12, l.d * 0.84, 31); box(g, f, 0, l.h * 0.6, 0, l.w * 0.7, l.h * 0.4 + 2, l.d * 0.7, 31); return; }
  if (l.kind === 'house') { g.data(2, 0, 0, 0); g.color(R.pick(STUCCO)); box(g, f, 0, -4, 0, l.w, l.h * 0.7 + 4, l.d, 15); g.data(0, 0, 0, 0); g.color(R.pick(TILE)); const e = l.h * 0.7; for (const s of [-1, 1]) g.quad(f.p(-l.w / 2, e, (s * l.d) / 2), f.p(l.w / 2, e, (s * l.d) / 2), f.p(l.w * 0.2, l.h, 0), f.p(-l.w * 0.2, l.h, 0), f.n(0, 0.8, s * 0.6)); return; }
  if (l.kind === 'crane') { g.data(0, 0, 0, 0); g.color([0.45, 0.2, 0.1]); for (const x of [-11, 11]) box(g, f, x, 0, 0, 1.6, 32, 12, 15); box(g, f, 0, 31, 14, 5, 2.4, 78, 63); return; }
  const c = l.kind === 'midrise' ? (R.next() < (BRICKY[l.district] ?? 0.5) && l.district !== 'oldtown' && l.district !== 'highlands' ? R.pick(BRICK) : l.district === 'oldtown' || l.district === 'highlands' ? R.pick(STUCCO) : R.pick(STONE)) : l.kind === 'warehouse' ? R.pick(l.district === 'foundry' ? BRICK : METAL) : R.pick(STUCCO); if (l.kind === 'warehouse' || l.kind === 'tank') g.data(0, 0, 0, 0); g.color(c); box(g, f, 0, -5, 0, l.w, l.h + 5, l.d, 31);
}
