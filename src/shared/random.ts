/** Aleatoriedad y ruido deterministas; compartidos por generador, workers y juego. */
export function hash2(x: number, y: number, seed = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed * 2654435761) >>> 0 || 1; }
  next(): number { let t = (this.s = (this.s + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  int(a: number, b: number): number { return Math.floor(this.range(a, b + 1)); }
  pick<T>(l: readonly T[]): T { return l[Math.floor(this.next() * l.length)]!; }
}
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Suavizado exponencial independiente del framerate. */
export const damp = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));
export const angleDelta = (a: number, b: number): number => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return lerp(lerp(hash2(xi, yi, seed), hash2(xi + 1, yi, seed), u), lerp(hash2(xi, yi + 1, seed), hash2(xi + 1, yi + 1, seed), u), v) * 2 - 1;
}
export function fbm(x: number, y: number, oct: number, seed = 0): number {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, y, seed + i); const nx = x * 1.62 + y * 1.18; y = y * 1.62 - x * 1.18; x = nx; a *= 0.5; }
  return s;
}
export function ridged(x: number, y: number, oct: number, seed = 0): number {
  let a = 0.5, s = 0, w = 1;
  for (let i = 0; i < oct; i++) { const n = (1 - Math.abs(noise2(x, y, seed + i))) ** 2 * w; s += a * n; w = clamp(n * 1.8, 0, 1); const nx = x * 1.62 + y * 1.18; y = y * 1.62 - x * 1.18; x = nx; a *= 0.5; }
  return s;
}
