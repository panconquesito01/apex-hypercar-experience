import type { Rng } from '@/shared/random';
import type { Lot } from '../types';
import { box, prism, type C3, type Frame, type Geo, type V3 } from '../streaming/Geo';
type Style = (style: number, c: C3, fh?: number) => () => void;
type Collide = (w: number, d: number, h: number, u?: number, v?: number, turn?: number, deep?: number) => void;
interface Kit { g: Geo; f: Frame; st: Style; collide: Collide; R: Rng; FS: Record<'Plain' | 'Punched' | 'Brick' | 'Store' | 'Roof' | 'Metal' | 'Beacon' | 'Ribbon' | 'Corrugated' | 'Tile', number> }
const ring = (a: number, b: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * a, Math.sin((i / n) * Math.PI * 2) * b]);
/** Banda entre dos óvalos a distinta altura; `out` = 1 mira hacia fuera, −1 hacia dentro. */
function band(g: Geo, f: Frame, n: number, a0: number, b0: number, y0: number, a1: number, b1: number, y1: number, out: number): void {
  const P = ring(a0, b0, n), Q = ring(a1, b1, n); for (let i = 0; i < n; i++) { const j = (i + 1) % n, m = ((i + 0.5) / n) * Math.PI * 2, run = Math.hypot(a1 - a0, b1 - b0) / 1.41, rise = y1 - y0, l = Math.hypot(run, rise) || 1, k = (Math.abs(rise) / l) * out, N: V3 = f.n(Math.cos(m) * k, run / l, Math.sin(m) * k); g.quad(f.p(P[i]![0], y0, P[i]![1]), f.p(P[j]![0], y0, P[j]![1]), f.p(Q[j]![0], y1, Q[j]![1]), f.p(Q[i]![0], y1, Q[i]![1]), N, 0, (a0 * 6.28) / n, 0, l); }
}
/** Estadio ovalado: fachada con arcos, gradería, visera y cuatro torres de luz. */
export function stadium(l: Lot, k: Kit): void {
  const { g, f, st, collide, FS } = k, N = 44, A = l.w / 2, B = l.d / 2, brick: C3 = [0.42, 0.2, 0.14], stone: C3 = [0.62, 0.57, 0.48];
  st(FS.Brick, brick, 5)(); band(g, f, N, A, B, -3, A, B, 17, 1); st(FS.Plain, stone)(); band(g, f, N, A - 1.1, B - 1.1, -3, A - 1.1, B - 1.1, 3.4, -1); for (const y of [0, 8.4, 16.6]) band(g, f, N, A + 0.5, B + 0.5, y, A + 0.5, B + 0.5, y + 0.8, 1); band(g, f, N, A + 0.5, B + 0.5, 17.4, A - 2, B - 2, 17.4, 1);
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; box(g, f, Math.cos(a) * (A + 0.3), -3, Math.sin(a) * (B + 0.3), 1.5, 21, 1.5, 15); }
  const rows = 9, fa = A - 34, fb = B - 34; for (let i = 0; i < rows; i++) { const t = i / rows, u = (i + 1) / rows, c: C3 = i % 3 === 2 ? [0.5, 0.5, 0.5] : i % 2 ? [0.1, 0.2, 0.34] : [0.13, 0.25, 0.42]; st(FS.Plain, c)(); band(g, f, N, fa + (A - 2 - fa) * t, fb + (B - 2 - fb) * t, 1 + t * 15, fa + (A - 2 - fa) * t, fb + (B - 2 - fb) * t, 1 + u * 15, -1); band(g, f, N, fa + (A - 2 - fa) * t, fb + (B - 2 - fb) * t, 1 + u * 15, fa + (A - 2 - fa) * u, fb + (B - 2 - fb) * u, 1 + u * 15, 1); }
  st(FS.Plain, stone)(); band(g, f, N, fa, fb, 0, fa, fb, 1.1, -1); st(FS.Plain, [0.33, 0.13, 0.09])(); band(g, f, N, fa, fb, 0.14, fa - 7, fb - 7, 0.14, 1); st(FS.Plain, [0.09, 0.2, 0.06])(); { const p = ring(fa - 7, fb - 7, N), c = g.vert(...f.p(0, 0.14, 0), ...f.n(0, 1, 0), 0, 0), s = g.n; for (const [x, z] of p) g.vert(...f.p(x, 0.14, z), ...f.n(0, 1, 0), x, z); for (let i = 0; i < N; i++) g.tri(c, s + i, s + ((i + 1) % N)); }
  st(FS.Metal, [0.72, 0.73, 0.74])(); band(g, f, N, A - 1, B - 1, 21.5, A - 17, B - 17, 24.5, 1); st(FS.Metal, [0.4, 0.41, 0.42])(); { const P = ring(A - 1, B - 1, N), Q = ring(A - 17, B - 17, N); for (let i = 0; i < N; i++) { const j = (i + 1) % N; g.quad(f.p(P[i]![0], 21.4, P[i]![1]), f.p(P[j]![0], 21.4, P[j]![1]), f.p(Q[j]![0], 24.4, Q[j]![1]), f.p(Q[i]![0], 24.4, Q[i]![1]), f.n(0, -1, 0)); if (i % 2 === 0) box(g, f, P[i]![0] * 0.985, 17, P[i]![1] * 0.985, 0.4, 4.6, 0.4, 15); } }
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const u = x * A * 0.78, v = z * B * 0.86; st(FS.Metal, [0.5, 0.51, 0.52])(); box(g, f, u, 0, v, 1.1, 40, 1.1, 15); box(g, f, u, 39, v, 9, 5, 0.6, 63); st(FS.Beacon, [1, 0.95, 0.82])(); for (let i = -2; i <= 2; i++) for (const y of [39.6, 41.6]) box(g, f, u + i * 1.7, y, v - z * 0.4, 1.2, 1.2, 0.3, z > 0 ? 8 : 4); }
  for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * Math.PI * 2, dx = -Math.sin(a) * A, dz = Math.cos(a) * B; collide(Math.hypot(dx, dz) * ((Math.PI * 2) / N) + 0.3, 1.2, 17, Math.cos(a) * (A - 0.5), Math.sin(a) * (B - 0.5), -Math.atan2(dz, dx), 2.8); }
}
/** Tramo de patio ferroviario: cuatro vías con vagones estacionados. */
export function rail(l: Lot, k: Kit): void {
  const { g, f, st, collide, R, FS } = k; st(FS.Plain, [0.24, 0.22, 0.2])(); box(g, f, 0, -1.6, 0, l.w, 1.75, l.d, 31);
  for (const v of [-12, -4.2, 4.2, 12]) {
    st(FS.Plain, [0.17, 0.12, 0.085])(); for (let u = -l.w / 2 + 1; u < l.w / 2; u += 2) box(g, f, u, 0.15, v, 0.3, 0.1, 2.5, 17); st(FS.Metal, [0.46, 0.4, 0.36])(); for (const s of [-0.72, 0.72]) box(g, f, 0, 0.25, v + s, l.w, 0.16, 0.08, 28);
    for (let i = 0; i < 4; i++) { if (R.next() < 0.36) continue; const u = -l.w / 2 + 7.5 + i * 15, L = 13.6, t = R.next(), c = R.pick([[0.36, 0.13, 0.08], [0.16, 0.2, 0.24], [0.3, 0.24, 0.12], [0.13, 0.22, 0.17], [0.42, 0.4, 0.36]] as C3[]);
      st(FS.Metal, [0.09, 0.09, 0.095])(); box(g, f, u, 0.3, v, L, 1, 2.5, 63); for (const e of [-1, 1]) box(g, f, u + e * 4.6, 0.4, v, 2.6, 0.62, 1.9, 15);
      if (t < 0.5) { st(FS.Corrugated, c, 1)(); box(g, f, u, 1.3, v, L - 0.5, 2.9, 2.7, 15); st(FS.Metal, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7])(); box(g, f, u, 4.2, v, L - 0.3, 0.25, 2.9, 63); box(g, f, u, 1.5, v, 2.6, 2.5, 2.84, 12); }
      else if (t < 0.78) { st(FS.Metal, c)(); for (let q = 0; q < 10; q++) { const a = (q / 10) * Math.PI * 2, b = ((q + 1) / 10) * Math.PI * 2, r = 1.35, y = 2.75; g.quad(f.p(u - 6.3, y + Math.sin(a) * r, v + Math.cos(a) * r), f.p(u + 6.3, y + Math.sin(a) * r, v + Math.cos(a) * r), f.p(u + 6.3, y + Math.sin(b) * r, v + Math.cos(b) * r), f.p(u - 6.3, y + Math.sin(b) * r, v + Math.cos(b) * r), f.n(0, Math.sin((a + b) / 2), Math.cos((a + b) / 2))); } for (const e of [-1, 1]) box(g, f, u + e * 6.2, 1.75, v, 0.2, 2, 2, 63); box(g, f, u, 4, v, 1.4, 0.5, 1.4); }
      else { st(FS.Metal, c)(); box(g, f, u, 1.3, v, L - 0.4, 1.5, 0.12, 63); for (const e of [-1, 1]) box(g, f, u, 1.3, v + e * 1.3, L - 0.4, 1.5, 0.12, 63); st(FS.Plain, [0.055, 0.055, 0.06])(); box(g, f, u, 1.3, v, L - 0.8, 1.25, 2.5, 16); }
      collide(L, 2.6, t < 0.78 ? 4 : 2.7, u, v, 0, -0.4); }
  }
}
/** Torre del puente atirantado: pórtico y abanico de cables a cada lado del tablero. */
export function pylon(l: Lot, k: Kit): void {
  const { g, f, st, collide, FS } = k, c: C3 = [0.4, 0.13, 0.085], half = l.w / 2 + 0.6; st(FS.Metal, c)();
  for (const s of [-1, 1]) { box(g, f, s * half, -26, 0, 3, 26 + l.h * 0.55, 3.6, 15); box(g, f, s * half, l.h * 0.55, 0, 2.3, l.h * 0.45, 2.8, 31); collide(3, 3.6, 14, s * half, 0); } for (const y of [-3.4, l.h * 0.5, l.h * 0.93]) box(g, f, 0, y, 0, half * 2, y < 0 ? 2 : 2.4, 2.4, 63);
  for (let q = -4; q <= 4; q++) box(g, f, q * 3.4, l.h * 0.56, 0, 0.35, l.h * 0.37, 0.35, 15);
  st(FS.Metal, [0.62, 0.6, 0.56])(); for (const s of [-1, 1]) for (const e of [-1, 1]) for (let q = 1; q <= 6; q++) { const y0 = l.h * (0.58 + q * 0.062), v1 = e * (l.d / 2) * (q / 6.15), a = f.p(s * half, y0, 0), b = f.p(s * (half - 1.6), 0.6, v1), t = 0.13; g.quad([a[0], a[1] + t, a[2]], [b[0], b[1] + t, b[2]], [b[0], b[1] - t, b[2]], [a[0], a[1] - t, a[2]], f.n(s, 0, 0)); g.quad([a[0], a[1] + t, a[2]], [b[0], b[1] + t, b[2]], [b[0], b[1] - t, b[2]], [a[0], a[1] - t, a[2]], f.n(-s, 0, 0)); }
  st(FS.Beacon, [1, 0.06, 0.03])(); for (const s of [-1, 1]) box(g, f, s * half, l.h, 0, 0.9, 0.9, 0.9);
}
/** Rascacielos escalonado de Brumal: cuerpos que se estrechan, pilastras hasta arriba y corona de cobre. */
export function deco(l: Lot, k: Kit, c: C3, brick: boolean, sign: (y: number, w: number, z: number) => void): void {
  const { g, f, st, collide, R, FS } = k, trim: C3 = [Math.min(1, c[0] * 1.35 + 0.05), Math.min(1, c[1] * 1.35 + 0.05), Math.min(1, c[2] * 1.35 + 0.04)], fh = R.range(3.3, 3.8), tiers = l.h > 85 ? 5 : l.h > 55 ? 4 : 3, W = [1, 0.84, 0.66, 0.47, 0.3], Y = tiers === 5 ? [0, 0.4, 0.63, 0.8, 0.92, 1] : tiers === 4 ? [0, 0.48, 0.74, 0.9, 1] : [0, 0.6, 0.86, 1], copper: C3 = [0.2, 0.38, 0.31];
  st(FS.Plain, [0.34, 0.33, 0.32])(); box(g, f, 0, -6, 0, l.w + 0.5, 6.1, l.d + 0.5, 15); prism(g, f, [[-l.w / 2, -l.d / 2], [l.w / 2, -l.d / 2], [l.w / 2, l.d / 2], [-l.w / 2, l.d / 2]], 0, 5.4, null, st(FS.Store, trim, 5.4));
  for (let i = 0; i < tiers; i++) {
    const w = l.w * W[i]!, d = l.d * W[i]!, y0 = i ? l.h * Y[i]! : 5.4, y1 = l.h * Y[i + 1]!, a = w / 2, b = d / 2; prism(g, f, [[-a, -b], [a, -b], [a, b], [-a, b]], y0, y1, st(FS.Roof, [0.22, 0.22, 0.225]), st(brick ? FS.Brick : FS.Punched, c, fh));
    st(FS.Plain, trim)(); const n = Math.max(2, Math.round(w / 4.4)), m = Math.max(2, Math.round(d / 4.4)); for (let q = 0; q <= n; q++) for (const s of [-1, 1]) box(g, f, (q / n - 0.5) * w, y0, s * (b + 0.12), 0.6, y1 - y0 + (q % 2 ? 0.8 : 2), 0.75, 31); for (let q = 0; q <= m; q++) for (const s of [-1, 1]) box(g, f, s * (a + 0.12), y0, (q / m - 0.5) * d, 0.75, y1 - y0 + (q % 2 ? 0.8 : 2), 0.6, 31);
    box(g, f, 0, y1 - 1.1, 0, w + 1, 0.5, d + 1, 63); if (i === 0) box(g, f, 0, 5, 0, w + 1.2, 0.6, d + 1.2, 63); collide(w, d, y1);
  }
  const t = l.w * W[tiers - 1]! * 0.42, b = l.d * W[tiers - 1]! * 0.42, top = l.h, r = R.range(6, 13), N = 4; st(FS.Tile, copper)(); const P: [number, number][] = [[-t, -b], [t, -b], [t, b], [-t, b]]; for (let q = 0; q < N; q++) { const [x0, z0] = P[q]!, [x1, z1] = P[(q + 1) % N]!, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, L = Math.hypot(mx, mz) || 1, h = Math.hypot(r, L), No = f.n(((mx / L) * r) / h, L / h, ((mz / L) * r) / h), i = g.vert(...f.p(x0, top, z0), ...No, 0, 0); g.vert(...f.p(x1, top, z1), ...No, t * 2, 0); g.vert(...f.p(0, top + r, 0), ...No, t, h); g.tri(i, i + 1, i + 2); }
  st(FS.Metal, [0.5, 0.47, 0.4])(); box(g, f, 0, top + r - 0.6, 0, 0.5, l.h * 0.09 + 3, 0.5, 15); st(FS.Beacon, [1, 0.06, 0.03])(); box(g, f, 0, top + r + l.h * 0.09 + 2.4, 0, 0.8, 0.8, 0.8); sign(5.7, l.w, -l.d / 2 - 0.4);
}
/** Chimenea de ladrillo con anillos claros. */
export function stack(k: Kit, u: number, v: number, h: number): void { const { g, f, st, collide, FS } = k; for (let i = 0; i < 5; i++) { const r = 2.1 - i * 0.2, y = (h * i) / 5; prism(g, f, ring(r, r, 12).map(([a, b]) => [a + u, b + v]), y, (h * (i + 1)) / 5, st(FS.Roof, [0.05, 0.05, 0.05]), st(FS.Plain, i === 3 ? [0.6, 0.56, 0.5] : [0.36, 0.16, 0.11])); } st(FS.Beacon, [1, 0.06, 0.03])(); box(g, f, u, h, v, 0.6, 0.6, 0.6); collide(3.6, 3.6, h, u, v); }
