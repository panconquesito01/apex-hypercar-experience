import { clamp, hash2, noise2, smoothstep } from '@/shared/random';
import type { RoadNetwork } from '../roads/RoadNetwork';

/** Separación entre hileras, largo de cada tramo de espaldera y ancho de los caminos entre viñas (m). */
export const ROW = 3, SPAN = 6, TRACK = 5.5;
const CELL = 112;
/** Viña a la que pertenece un punto: peso 0..1, distancia al eje de su hilera 0 (u), avance por la hilera (v), rumbo y tono de otoño 0..1. */
export interface VineSpot { w: number; u: number; v: number; a: number; hue: number; id: number }
interface Plot { x: number; z: number; a: number; hue: number; on: boolean }
export const newVine = (): VineSpot => ({ w: 0, u: 0, v: 0, a: 0, hue: 0, id: -1 });

/** Dónde se cultiva: a los lados de la Ruta 16 y en toda la Vuelta de los Viñedos. */
export function wineZone(x: number, z: number): number {
  if (z > -3000 || z < -4960 || x < 1480 || x > 4900) return 0; const n = 0.16 * noise2(x / 260, z / 260, 71);
  const a = Math.hypot((x - 2480) / 1000, (z + 3560) / 390) + n, b = Math.hypot((x - 3930) / 860, (z + 4010) / 760) + n; return 1 - smoothstep(0.9, 1, Math.min(a, b));
}
/** Mosaico de viñas irregulares (Voronoi) separadas por caminos; las hileras siguen la curva de nivel de cada ladera. */
export class Vineyards {
  private readonly plots = new Map<number, Plot>();
  constructor(private readonly net: RoadNetwork) {}
  private plot(i: number, j: number): Plot {
    const k = (i + 512) * 2048 + j + 1024, old = this.plots.get(k); if (old) return old;
    const x = (i + 0.5 + (hash2(i, j, 81) - 0.5) * 0.72) * CELL, z = (j + 0.5 + (hash2(i, j, 82) - 0.5) * 0.72) * CELL, H = (dx: number, dz: number): number => this.net.terrainHeight(x + dx, z + dz), gx = (H(26, 0) - H(-26, 0)) / 52, gz = (H(0, 26) - H(0, -26)) / 52, m = Math.hypot(gx, gz);
    const level = Math.atan2(-gz, gx), a = m > 0.035 ? level + (hash2(i, j, 83) < 0.24 ? Math.PI / 2 : 0) + (hash2(i, j, 84) - 0.5) * 0.24 : hash2(i, j, 83) * Math.PI;
    const p = { x, z, a, hue: hash2(i, j, 85), on: m < 0.4 && hash2(i, j, 86) > 0.09 }; this.plots.set(k, p); return p;
  }
  at(x: number, z: number, o: VineSpot): number {
    o.w = 0; o.id = -1; const zone = wineZone(x, z); if (zone <= 0) return 0;
    const I = Math.floor(x / CELL), J = Math.floor(z / CELL); let b: Plot | null = null, bd = 1e18, bi = 0, bj = 0;
    for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) { const p = this.plot(i, j), d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = p; bi = i; bj = j; } }
    if (!b) return 0; let edge = 1e9; for (let i = bi - 2; i <= bi + 2; i++) for (let j = bj - 2; j <= bj + 2; j++) { if (i === bi && j === bj) continue; const p = this.plot(i, j); edge = Math.min(edge, ((p.x - x) ** 2 + (p.z - z) ** 2 - bd) / (2 * Math.hypot(p.x - b.x, p.z - b.z))); }
    const s = Math.sin(b.a), c = Math.cos(b.a), dx = x - b.x, dz = z - b.z; o.u = dx * c - dz * s; o.v = dx * s + dz * c; o.a = b.a; o.hue = b.hue; o.id = (bi + 512) * 2048 + bj + 1024;
    return (o.w = b.on ? smoothstep(TRACK / 2 - 0.8, TRACK / 2 + 0.8, edge) * smoothstep(0.35, 0.6, zone) : 0);
  }
  /** Igual que `at`, sin taludes, calles ni cunetas. */
  planted(x: number, z: number, o: VineSpot): number {
    if (this.at(x, z, o) <= 0) return 0; const h = this.net, gx = (h.terrainHeight(x + 3, z) - h.terrainHeight(x - 3, z)) / 6, gz = (h.terrainHeight(x, z + 3) - h.terrainHeight(x, z - 3)) / 6;
    return (o.w *= (1 - smoothstep(0.42, 0.52, Math.hypot(gx, gz))) * smoothstep(4.2, 6, h.clearance(x, z)));
  }
  /** Recorre los tramos de espaldera cuyo centro cae en el rectángulo; `end` marca los cabeceros (−1 inicio, 1 final, 2 suelto). */
  each(x0: number, z0: number, x1: number, z1: number, blocked: (x: number, z: number) => boolean, f: (x: number, z: number, a: number, hue: number, end: number, seed: number) => void): void {
    const o = newVine(), seen = new Set<number>(), r = SPAN / 2; for (let i = Math.floor(x0 / CELL) - 1; i <= Math.floor(x1 / CELL) + 1; i++) for (let j = Math.floor(z0 / CELL) - 1; j <= Math.floor(z1 / CELL) + 1; j++) {
      const id = (i + 512) * 2048 + j + 1024; if (seen.has(id)) continue; seen.add(id); const p = this.plot(i, j); if (!p.on || wineZone(p.x, p.z) <= 0) continue;
      const s = Math.sin(p.a), c = Math.cos(p.a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) { const u = (x - p.x) * c - (z - p.z) * s, v = (x - p.x) * s + (z - p.z) * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const L = CELL * 1.05; u0 = Math.max(u0, -L); u1 = Math.min(u1, L); v0 = Math.max(v0, -L); v1 = Math.min(v1, L);
      for (let k = Math.ceil(u0 / ROW); k <= u1 / ROW; k++) {
        const X = (v: number): number => p.x + k * ROW * c + v * s, Z = (v: number): number => p.z - k * ROW * s + v * c, memo = new Map<number, boolean>(), m0 = Math.floor(v0 / SPAN), m1 = Math.ceil(v1 / SPAN);
        const ok = (m: number): boolean => { const q = memo.get(m); if (q !== undefined) return q; const v = (m + 0.5) * SPAN; let t = true; for (const e of [0, -r, r]) { const x = X(v + e), z = Z(v + e); if (this.planted(x, z, o) < 0.5 || o.id !== id || blocked(x, z)) { t = false; break; } } memo.set(m, t); return t; };
        for (let m = m0; m <= m1; m++) { const v = (m + 0.5) * SPAN, x = X(v), z = Z(v); if (x < x0 || x >= x1 || z < z0 || z >= z1 || !ok(m)) continue; const a = !ok(m - 1), b = !ok(m + 1); f(x, z, p.a, p.hue, a && b ? 2 : a ? -1 : b ? 1 : 0, clamp(hash2(k, m, id & 1023), 0, 1)); }
      }
    }
  }
}
/** Color de la hoja en vendimia tardía, por viña: granate, teja, oro y verde oliva. */
const AUTUMN: readonly (readonly [number, number, number])[] = [[0.34, 0.035, 0.03], [0.5, 0.12, 0.03], [0.62, 0.3, 0.035], [0.6, 0.42, 0.06], [0.27, 0.3, 0.06]];
export function vineColor(hue: number, v: number): [number, number, number] {
  const q = clamp(hue + (v - 0.5) * 0.16, 0, 0.999) * (AUTUMN.length - 1), i = Math.floor(q), t = q - i, k = 0.82 + 0.36 * v; return [0, 1, 2].map((n) => (AUTUMN[i]![n]! + (AUTUMN[i + 1]![n]! - AUTUMN[i]![n]!) * t) * k) as [number, number, number];
}
