/** Funciones puras de mezcla y acústica. Sin Web Audio: se prueban en Node. */

export const SPEED_OF_SOUND = 343;

export function finite(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}
/** Limita a [min, max]; NaN e infinitos devuelven `fallback` (por defecto, `min`). */
export function clamp(v: number, min: number, max: number, fallback = min): number {
  if (!Number.isFinite(v)) return fallback;
  return v < min ? min : v > max ? max : v;
}
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deslizador 0..1 -> ganancia. Cuadrática: el 50 % suena aproximadamente a la mitad (-12 dB). */
export function volumeCurve(v: number): number {
  const c = clamp(v, 0, 1);
  return c * c;
}

/** Frecuencia de encendido de un motor de cuatro tiempos (Hz). */
export function firingFrequency(rpm: number, cylinders: number): number {
  return (Math.max(0, finite(rpm)) / 120) * Math.max(1, finite(cylinders, 8));
}
export function rpmRatio(rpm: number, idle: number, max: number): number {
  return max > idle ? clamp((rpm - idle) / (max - idle), 0, 1) : 0;
}

/**
 * Relación de frecuencia Doppler moderada. (dx,dy,dz) va del oyente a la fuente; velocidades en m/s.
 * `amount` atenúa el efecto real y el resultado se limita para no volverse caricaturesco.
 */
export function dopplerRatio(
  dx: number, dy: number, dz: number, svx: number, svy: number, svz: number, lvx: number, lvy: number, lvz: number, amount = 0.6,
): number {
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (!(d > 0.01) || !Number.isFinite(d)) return 1;
  const source = (svx * dx + svy * dy + svz * dz) / d; // > 0: la fuente se aleja
  const listener = (lvx * dx + lvy * dy + lvz * dz) / d; // > 0: el oyente se acerca
  const real = (SPEED_OF_SOUND + clamp(listener, -150, 150, 0)) / (SPEED_OF_SOUND + clamp(source, -150, 150, 0));
  return clamp(1 + (real - 1) * amount, 0.7, 1.4, 1);
}

/** Atenuación inversa con desvanecimiento exacto a 0 en `max` para liberar voces sin cortes. */
export function distanceGain(d: number, ref: number, max: number): number {
  if (!Number.isFinite(d) || d >= max) return 0;
  const inv = ref / Math.max(ref, d);
  return inv * (1 - smoothstep(max * 0.6, max, d));
}

/** Panorama -1..1 (derecha positiva) respecto al frente del oyente, en ejes Three.js (Y arriba). */
export function panFor(dx: number, dz: number, fx: number, fz: number): number {
  const d = Math.sqrt(dx * dx + dz * dz), f = Math.sqrt(fx * fx + fz * fz);
  if (!(d > 0.01) || !(f > 1e-4)) return 0;
  const side = (dx * -fz + dz * fx) / (d * f); // derecha = frente × arriba
  return clamp(side * 0.7 * Math.min(1, d / 4), -0.7, 0.7, 0);
}

/** Tonos de una sirena electrónica: lamento largo, aullido corto y ráfaga. */
export type SirenTone = 'wail' | 'yelp' | 'phaser';
const SIREN: Readonly<Record<SirenTone, { lo: number; hi: number; rate: number; up: number }>> = { wail: { lo: 540, hi: 1420, rate: 0.21, up: 0.42 }, yelp: { lo: 600, hi: 1450, rate: 3.1, up: 0.4 }, phaser: { lo: 800, hi: 1550, rate: 8.5, up: 0.3 } };
/** Barrido como el de un oscilador real que carga y descarga: sube rápido, se asienta arriba y cae alargándose. `phase` en ciclos. */
export function sirenFrequency(phase: number, tone: SirenTone): number {
  const q = SIREN[tone], p = phase - Math.floor(phase), k = 3.2, n = 1 - Math.exp(-k), up = p < q.up, s = up ? (1 - Math.exp((-k * p) / q.up)) / n : 1 - (1 - Math.exp((-k * (p - q.up)) / (1 - q.up))) / n;
  return q.lo * (q.hi / q.lo) ** s;
}
export const sirenRate = (tone: SirenTone): number => SIREN[tone].rate;
/** De lejos solo se oye el lamento; de cerca cada patrulla va cambiando de tono a su aire. */
export function sirenTone(d: number, clock: number): SirenTone { if (d > 90) return 'wail'; const c = ((clock % 13) + 13) % 13; return c < 6 ? 'yelp' : c < 8 ? 'phaser' : 'wail'; }

export type Surface = 'asphalt' | 'concrete' | 'dirt' | 'grass';
export interface RoadTone { readonly freq: number; readonly q: number; readonly gain: number; readonly grit: number; readonly squeal: number }
/** Color del rodado por superficie; `squeal` es cuánto chirría el neumático en ella. */
export const ROAD_TONES: Readonly<Record<Surface, RoadTone>> = {
  asphalt: { freq: 260, q: 0.6, gain: 0.5, grit: 0, squeal: 1 },
  concrete: { freq: 420, q: 0.8, gain: 0.62, grit: 0.05, squeal: 0.9 },
  dirt: { freq: 190, q: 0.45, gain: 0.95, grit: 0.6, squeal: 0.08 },
  grass: { freq: 140, q: 0.4, gain: 0.8, grit: 0.32, squeal: 0.03 },
};
export function roadTone(surface: Surface): RoadTone {
  return ROAD_TONES[surface] ?? ROAD_TONES.asphalt;
}

/** Ganancia de viento por velocidad (m/s): inaudible en ciudad, dominante sobre 250 km/h. */
export function windGain(speed: number): number {
  const s = clamp(speed / 95, 0, 1.15);
  return s * s * 0.55;
}

/** Curva de saturación simétrica con f(0) = 0. */
export function driveCurve(amount: number, size = 1025): Float32Array<ArrayBuffer> {
  const c = new Float32Array(size), norm = Math.tanh(amount);
  for (let i = 0; i < size; i++) c[i] = Math.tanh(((i / (size - 1)) * 2 - 1) * amount) / norm;
  return c;
}
/** Techo final: lineal hasta `knee`, asintótico a `ceiling`. La entrada llega dividida por `range`. */
export function ceilingCurve(range = 4, knee = 0.7, ceiling = 0.96, size = 8193): Float32Array<ArrayBuffer> {
  const c = new Float32Array(size), room = ceiling - knee;
  for (let i = 0; i < size; i++) {
    const x = ((i / (size - 1)) * 2 - 1) * range, a = Math.abs(x);
    c[i] = Math.sign(x) * (a <= knee ? a : knee + room * Math.tanh((a - knee) / room));
  }
  return c;
}

export function midiToHz(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** Generador determinista (mulberry32). */
export function createRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
