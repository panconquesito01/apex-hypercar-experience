/** Banco de pruebas: mide un auto con las mismas leyes que la física del juego, sin motor ni escena. De aquí salen el índice de desempeño y las cifras de la ficha. */
import type { DriveSpec } from './specs';
import type { VehicleClass } from '@/shared/contracts';
import { PROVING } from './proving';
const G = 9.81, clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x)), smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export interface Bench { /** s */ zero100: number; /** s, de 100 a 200; null si no llega. */ mid: number | null; /** s en 400 m. */ quarter: number; /** m de 100 a 0. */ brake100: number; /** g laterales a 80 y a 180 km/h. */ grip80: number; grip180: number; /** km/h reales alcanzables. */ top: number; /** s por vuelta. */ laps: Record<keyof typeof PROVING, number>; index: number }

/** Empuje neto (m/s²) a fondo, con resistencia del aire, tope de adherencia y respuesta del motor. */
function thrust(d: DriveSpec, v: number): number {
  const m = d.mass, late = d.induction.kind === 'turbo' ? 1 - d.induction.gain * 0.22 * (3.4 / Math.max(1.4, d.induction.rate)) * (1 - smooth(8, 40, v)) : 1, curve = d.gears.length === 1 ? 1 : 0.985 - d.shiftTime * 0.32 * (1 - smooth(30, 80, v));
  const p = d.power * late * curve, grip = d.grip * (d.traction ?? 1) * (G + (0.75 * d.downforce * v * v) / m), share = d.frontDrive > 0.1 && d.frontDrive < 0.6 ? 1 : d.frontDrive >= 0.6 ? 0.54 : 0.6;
  return (v > d.topSpeed ? 0 : Math.min(p / Math.max(v, 9) / m, 14, grip * share)) - (d.power * 0.92 * v * v) / d.topSpeed ** 3 / m;
}
const brakes = (d: DriveSpec, v: number): number => Math.min(d.brake * 1.1 * G, d.grip * (G + (0.75 * d.downforce * v * v) / d.mass)) * 1.62 + (d.power * 0.92 * v * v) / d.topSpeed ** 3 / d.mass;
/** Velocidad máxima de paso por una curva cuya velocidad a μg = 1 es `r`. */
function corner(d: DriveSpec, r: number): number { const k = r * r * d.grip * 1.02, a = 1 - (k * 0.75 * d.downforce) / d.mass; return a < 0.08 ? 1e3 : Math.sqrt((k * G) / a) * (1 + 0.04 * (d.turn - 1.25)); }
function lap(d: DriveSpec, c: { step: number; r: readonly number[] }): number {
  const n = c.r.length, v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(corner(d, c.r[i]! / 10), d.topSpeed);
  for (let pass = 0; pass < 2; pass++) { for (let i = 0; i < n * 1; i++) { const j = (i + 1) % n, a = thrust(d, v[i]!); v[j] = Math.min(v[j]!, Math.sqrt(Math.max(1, v[i]! ** 2 + 2 * a * c.step))); } for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n; v[i] = Math.min(v[i]!, Math.sqrt(v[j]! ** 2 + 2 * brakes(d, v[j]!) * c.step)); } }
  let t = 0; for (let i = 0; i < n; i++) t += c.step / Math.max(3, (v[i]! + v[(i + 1) % n]!) / 2); return t;
}
/** Ritmo en los tres circuitos (ciudad, curvas y autopista) → 100..999. La escala está calibrada con el catálogo completo. */
const SCALE: readonly [number, number][] = [[27, 100], [34, 200], [37.8, 300], [40.2, 450], [45, 600], [48.5, 750], [51.2, 850], [54.8, 950], [61, 999]];
export function indexOf(pace: number): number { const S = SCALE; if (pace <= S[0]![0]) return 100; for (let i = 1; i < S.length; i++) { const [a, x] = S[i - 1]!, [b, y] = S[i]!; if (pace <= b) return Math.round(x + ((y - x) * (pace - a)) / (b - a)); } return 999; }
const laps = (d: DriveSpec): Bench['laps'] => ({ city: lap(d, PROVING.city), twisty: lap(d, PROVING.twisty), fast: lap(d, PROVING.fast) });
/** Velocidad media ponderada (m/s). */
const pace = (t: Bench['laps']): number => { const s = (k: keyof typeof PROVING): number => (PROVING[k].step * PROVING[k].r.length) / t[k]; return 0.36 * s('city') + 0.34 * s('twisty') + 0.3 * s('fast') * 0.72; };
const memo = new WeakMap<DriveSpec, number>();
/** Índice de desempeño 100..999, medido en pista y no por fórmula de ficha. */
export function performanceOf(d: DriveSpec): number { let n = memo.get(d); if (n === undefined) { n = indexOf(pace(laps(d))); memo.set(d, n); } return n; }
export const paceOf = (d: DriveSpec): number => pace(laps(d));
export function bench(d: DriveSpec): Bench {
  let v = 0, x = 0, t = 0, z = 0, m: number | null = null, q = 0; const dt = 0.01; while (t < 90 && (!z || !q || (m === null && v < d.topSpeed - 0.4))) { const a = thrust(d, v); v = Math.max(0, v + a * dt); x += v * dt; t += dt; if (!z && v >= 27.78) z = t; if (z && m === null && v >= 55.56) m = t - z; if (!q && x >= 402) q = t; if (a < 0.01 && q) break; }
  let b = 27.78, s = 0; while (b > 0.1) { s += b * dt; b -= brakes(d, b) * dt; } const g = (kmh: number): number => (d.grip * 1.02 * (G + (0.75 * d.downforce * (kmh / 3.6) ** 2) / d.mass)) / G, L = laps(d); return { zero100: z || 90, mid: m, quarter: q || 90, brake100: s, grip80: g(80), grip180: g(180), top: Math.round(d.topSpeed * 3.6), laps: L, index: performanceOf(d) };
}
export const CLASSES: { id: VehicleClass; min: number; max: number }[] = [{ id: 'X', min: 950, max: 999 }, { id: 'S+', min: 850, max: 949 }, { id: 'S', min: 750, max: 849 }, { id: 'A', min: 600, max: 749 }, { id: 'B', min: 450, max: 599 }, { id: 'C', min: 300, max: 449 }, { id: 'D', min: 100, max: 299 }];
export const classOf = (pi: number): VehicleClass => CLASSES.find((c) => pi >= c.min)?.id ?? 'D';
/** Tiempo de un auto en un trazado cualquiera (mismas unidades que `Path`), y velocidad al pasar por ciertos puntos. */
export function predict(d: DriveSpec, p: { step: number; speed: ArrayLike<number>; closed: boolean }, count = 1, traps: readonly number[] = []): { time: number; traps: number[] } {
  const n = p.speed.length, v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(corner(d, Math.min(p.speed[i]!, 120)), d.topSpeed); const run = (start: number): number => {
    const u = v.slice(); if (!p.closed || start === 0) u[0] = start || Math.min(u[0]!, 3); for (let i = 0; i < n - 1; i++) u[i + 1] = Math.min(u[i + 1]!, Math.sqrt(Math.max(1, u[i]! ** 2 + 2 * thrust(d, u[i]!) * p.step))); for (let i = n - 2; i >= 0; i--) u[i] = Math.min(u[i]!, Math.sqrt(u[i + 1]! ** 2 + 2 * brakes(d, u[i + 1]!) * p.step)); let t = 0; for (let i = 0; i < n - 1; i++) t += p.step / Math.max(3, (u[i]! + u[i + 1]!) / 2); last = u; return t; };
  let last: Float64Array = v; const first = run(0); let time = first; if (p.closed && count > 1) time += run(Math.max(12, last[n - 1]!)) * (count - 1); return { time, traps: traps.map((i) => last[Math.max(0, Math.min(n - 1, i))]!) };
}
