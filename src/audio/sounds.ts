/** Síntesis fuera de línea de efectos puntuales y percusión. Matemática pura sobre Float32Array. */
import type { OneShot } from '@/shared/contracts';
import { createRandom, midiToHz } from './math';

export type DrumName = 'kick' | 'snare' | 'hat' | 'open' | 'crash' | 'tom';
export type SoundName = OneShot | DrumName | 'nitroEnd';
export type Samples = Float32Array<ArrayBuffer>;

const TAU = Math.PI * 2;
type Voice = (t: number, dt: number) => number;

/** Paso bajo + paso alto de un polo encadenados; `tilt` devuelve la banda resultante. */
function band(sr: number): (x: number, low: number, high: number) => number {
  let a = 0, b = 0, c = 0, lastLow = -1, lastHigh = -1, kl = 0, kh = 0;
  return (x, low, high) => {
    if (high !== lastHigh) { kh = 1 - Math.exp((-TAU * high) / sr); lastHigh = high; }
    if (low !== lastLow) { kl = 1 - Math.exp((-TAU * low) / sr); lastLow = low; }
    a += (x - a) * kh; b += (a - b) * kh; c += (b - c) * kl;
    return b - c;
  };
}
/** Acumulador de fase: permite barridos de frecuencia sin saltos. */
function osc(shape: 'sine' | 'tri' | 'saw' = 'sine'): (hz: number, dt: number) => number {
  let p = 0;
  return (hz, dt) => {
    p += hz * dt; p -= Math.floor(p);
    if (shape === 'sine') return Math.sin(p * TAU);
    if (shape === 'tri') return 1 - 4 * Math.abs(p - 0.5);
    const w = hz * dt; let s = 1 - 2 * p; // sierra con corrección polyBLEP contra el aliasing
    if (p < w) { const x = p / w; s += x + x - x * x - 1; } else if (p > 1 - w) { const x = (p - 1) / w; s += x * x + x + x + 1; }
    return s;
  };
}
const env = (t: number, attack: number, decay: number): number => (t < 0 ? 0 : (1 - Math.exp(-t / attack)) * Math.exp(-t / decay));

function bell(notes: readonly number[], spacing: number, decay: number, shimmer = 0.25): Voice {
  const ph = notes.map(() => osc()), up = notes.map(() => osc());
  return (t, dt) => {
    let s = 0;
    for (let i = 0; i < notes.length; i++) {
      const at = t - i * spacing; if (at < 0) continue;
      const hz = midiToHz(notes[i] ?? 69);
      s += ((ph[i]?.(hz, dt) ?? 0) + shimmer * (up[i]?.(hz * 2.005, dt) ?? 0) * Math.exp(-at / (decay * 0.4))) * env(at, 0.003, decay);
    }
    return s;
  };
}

interface Recipe { readonly length: number; readonly peak: number; build(sr: number, rnd: () => number): Voice }

const RECIPES: Readonly<Record<SoundName, Recipe>> = {
  impact: { length: 0.75, peak: 0.95, build: (sr, r) => {
    const body = osc(), f1 = band(sr), f2 = band(sr), m = [osc(), osc(), osc()], hz = [311, 547, 863];
    return (t, dt) => {
      const n = r() * 2 - 1;
      let s = body(48 + 90 * Math.exp(-t / 0.03), dt) * env(t, 0.001, 0.11) * 1.1 + f1(n, 90, 1900) * env(t, 0.0008, 0.07) * 2.2 + f2(n, 1500, 7000) * env(t - 0.02, 0.004, 0.13) * 0.5;
      for (let i = 0; i < 3; i++) s += (m[i]?.(hz[i] ?? 300, dt) ?? 0) * env(t, 0.001, 0.09 - i * 0.02) * 0.2;
      return Math.tanh(s * 1.5);
    };
  } },
  scrape: { length: 0.55, peak: 0.6, build: (sr, r) => {
    const f = band(sr), g = band(sr); let hold = 0, next = 0;
    return (t) => {
      if (t >= next) { hold = 0.4 + 0.6 * r(); next = t + 0.006 + 0.016 * r(); }
      const n = r() * 2 - 1;
      return (f(n, 700, 2600) * hold * 1.4 + g(n * hold, 2600, 6500) * 0.8) * Math.min(1, t / 0.03) * Math.min(1, (0.55 - t) / 0.2);
    };
  } },
  shift: { length: 0.26, peak: 0.6, build: (sr, r) => {
    const f = band(sr), g = band(sr), o = osc();
    return (t, dt) => {
      const n = r() * 2 - 1;
      return f(n, 900, 4200) * (env(t, 0.0006, 0.008) + 0.7 * env(t - 0.045, 0.0006, 0.012)) * 1.4 + o(105 - 160 * t, dt) * env(t - 0.045, 0.002, 0.045) * 0.7 + g(n, 1800, 6000) * env(t - 0.05, 0.01, 0.05) * 0.5;
    };
  } },
  blowoff: { length: 0.62, peak: 0.6, build: (sr, r) => {
    const f = band(sr), o = osc();
    return (t, dt) => {
      const flutter = 0.72 + 0.28 * Math.cos(TAU * (24 * t - 9 * t * t)), top = 7500 * Math.exp(-t / 0.35) + 900;
      return f(r() * 2 - 1, top * 0.32, top) * env(t, 0.006, 0.15) * flutter * 1.7 + o(3400 * Math.exp(-t / 0.22) + 500, dt) * env(t, 0.004, 0.06) * 0.12;
    };
  } },
  nitroStart: { length: 0.9, peak: 0.75, build: (sr, r) => {
    const f = band(sr), o = osc(), g = band(sr);
    return (t, dt) => { const n = r() * 2 - 1; return f(n, 500 + 2500 * t, 3000 + 6000 * Math.min(1, t * 3)) * env(t, 0.05, 0.28) * 1.4 + o(42 + 70 * Math.exp(-t / 0.08), dt) * env(t, 0.004, 0.2) + g(n, 60, 420) * env(t, 0.01, 0.25) * 1.6; };
  } },
  nitroEnd: { length: 0.35, peak: 0.35, build: (sr, r) => { const f = band(sr); return (t) => f(r() * 2 - 1, 600, 5000 * Math.exp(-t / 0.12) + 700) * env(t, 0.008, 0.08); } },
  rotor: { length: 0.5, peak: 0.6, build: (sr, r) => { const f = band(sr), g = band(sr); return (t) => { const beat = Math.exp(-((t * 16) % 1) * 5), n = r() * 2 - 1; return (f(n, 40, 260) * 2.4 + g(n, 400, 1500) * 0.35) * beat * Math.min(1, t / 0.02) * Math.min(1, (0.5 - t) / 0.03); }; } },
  collapse: { length: 2.4, peak: 0.95, build: (sr, r) => {
    const f = band(sr), g = band(sr), o = osc(); let hit = 0, next = 0;
    return (t, dt) => { if (t >= next) { hit = t; next = t + 0.05 + 0.13 * r(); } const n = r() * 2 - 1; return Math.tanh(f(n, 40, 420) * env(t - 0.85, 0.01, 0.5) * 3.2 + o(46, dt) * env(t - 0.85, 0.004, 0.35) * 1.2 + g(n, 900, 5200) * env(t - hit, 0.001, 0.035) * Math.min(1, t * 1.6) * Math.exp(-Math.max(0, t - 1) / 0.5) * 1.1); };
  } },
  /** Fogonazo grave con cola que rueda y chapa que cae. */
  explosion: { length: 2.8, peak: 0.98, build: (sr, r) => {
    const f = band(sr), g = band(sr), h = band(sr), o = osc(); let hit = 0, next = 0.35;
    return (t, dt) => { if (t >= next) { hit = t; next = t + 0.07 + 0.2 * r(); } const n = r() * 2 - 1; return Math.tanh(f(n, 30, 260 + 5200 * Math.exp(-t / 0.05)) * env(t, 0.002, 0.34) * 4 + o(34 + 70 * Math.exp(-t / 0.09), dt) * env(t, 0.003, 0.3) * 1.6 + g(n, 60, 420) * env(t - 0.12, 0.08, 0.7) * 1.6 + h(n, 1400, 6200) * env(t - hit, 0.001, 0.03) * Math.min(1, Math.max(0, t - 0.3) * 4) * Math.exp(-t / 0.8) * 0.8); };
  } },
  /** Carrocería que se aplasta: golpe seco, vidrio y metal que resuena. */
  crumple: { length: 1.5, peak: 0.95, build: (sr, r) => {
    const f = band(sr), g = band(sr), o = osc(), rings = [211, 347, 523, 811, 1270].map((hz) => ({ hz: hz * (0.96 + 0.08 * r()), o: osc(), d: 0.1 + 0.22 * r() })); let hit = 0, next = 0.04;
    return (t, dt) => { if (t >= next) { hit = t; next = t + 0.02 + 0.09 * r() * (1 + t * 3); } const n = r() * 2 - 1; let m = 0; for (const q of rings) m += q.o(q.hz, dt) * env(t, 0.001, q.d); return Math.tanh(f(n, 80, 900) * env(t, 0.002, 0.13) * 3.4 + o(58, dt) * env(t, 0.002, 0.14) + m * 0.34 + g(n, 2600, 9000) * env(t - hit, 0.0008, 0.022) * Math.exp(-t / 0.4) * 1.5); };
  } },
  /** Metal que cruje antes de ceder. */
  creak: { length: 1.3, peak: 0.6, build: (sr, r) => {
    const o = osc('saw'), f = band(sr), g = band(sr); let hz = 90, next = 0;
    return (t, dt) => { if (t >= next) { next = t + 0.03 + 0.07 * r(); hz = 70 + 170 * r() + 120 * t; } const k = env(t, 0.03, 0.55); return Math.tanh(f(o(hz, dt), 260, 1900) * k * 2.4 + g(r() * 2 - 1, 700, 3200) * k * 0.35); };
  } },
  squelch: { length: 0.12, peak: 0.4, build: (sr, r) => { const f = band(sr); return (t) => f(r() * 2 - 1, 900, 4200) * (env(t, 0.001, 0.025) + 0.6 * env(t - 0.05, 0.001, 0.018)); } },
  pulseIn: { length: 0.9, peak: 0.6, build: (sr, r) => { const f = band(sr), o = osc(); return (t, dt) => o(150 * Math.exp(-t / 0.22) + 38, dt) * env(t, 0.006, 0.3) + f(r() * 2 - 1, 200, 5200 * Math.exp(-t / 0.2) + 250) * env(t, 0.01, 0.22) * 0.8; } },
  pulseOut: { length: 0.55, peak: 0.45, build: (sr, r) => { const f = band(sr), o = osc(); return (t, dt) => o(45 + 190 * t, dt) * env(t, 0.12, 0.12) * 0.7 + f(r() * 2 - 1, 250, 500 + 6500 * t) * env(t, 0.2, 0.1) * 0.8; } },
  checkpoint: { length: 0.7, peak: 0.5, build: () => bell([76, 83], 0.075, 0.18) },
  win: { length: 2.6, peak: 0.7, build: (sr) => {
    const notes = [64, 67, 71, 76, 79, 83], tops = bell(notes, 0.11, 0.7), saws = [52, 59, 64, 68, 71].map((m) => ({ o: osc('saw'), hz: midiToHz(m) })), f = band(sr);
    return (t, dt) => { let s = 0; for (const v of saws) s += v.o(v.hz, dt); return tops(t, dt) * 0.5 + f(s, 60, 700 + 2600 * Math.exp(-Math.max(0, t - 0.6) / 0.5)) * env(t - 0.6, 0.02, 0.7) * 0.45; };
  } },
  lose: { length: 1.9, peak: 0.55, build: (sr) => {
    const seq = [64, 62, 59, 52], o = seq.map(() => osc('saw')), f = band(sr);
    return (t, dt) => { let s = 0; for (let i = 0; i < 4; i++) s += (o[i]?.(midiToHz(seq[i] ?? 52), dt) ?? 0) * env(t - i * 0.23, 0.008, i === 3 ? 0.5 : 0.16); return f(s, 50, 1300); };
  } },
  busted: { length: 2.2, peak: 0.85, build: (sr, r) => {
    const a = osc('saw'), b = osc('saw'), c = osc(), f = band(sr), g = band(sr);
    return (t, dt) => Math.tanh(f(a(midiToHz(40), dt) + b(midiToHz(41) * (1 - 0.02 * t), dt), 45, 1600 * Math.exp(-t / 0.6) + 250) * env(t, 0.004, 0.6) * 1.1 + c(38 + 60 * Math.exp(-t / 0.05), dt) * env(t, 0.002, 0.4) + g(r() * 2 - 1, 200, 3000) * env(t, 0.001, 0.08));
  } },
  thunder: { length: 4.6, peak: 0.9, build: (sr, r) => {
    const f = band(sr), g = band(sr), rolls = Array.from({ length: 7 }, (_, i) => ({ at: 0.12 + i * 0.42 + r() * 0.3, a: (0.4 + 0.6 * r()) * Math.exp(-i * 0.28), d: 0.25 + 0.45 * r() }));
    return (t) => {
      const n = r() * 2 - 1; let e = 0;
      for (const v of rolls) e += v.a * env(t - v.at, 0.05, v.d);
      return Math.tanh((f(n, 22, 170 + 260 * Math.exp(-t / 0.7)) * e * 5 + g(n, 500, 5000) * (env(t, 0.002, 0.05) + 0.6 * env(t - 0.07, 0.002, 0.09)) * 0.9) * 1.2) * Math.min(1, (4.6 - t) / 0.8);
    };
  } },
  /** Obturador: espejo que sube, cortina y el silbido del destello cargando. */
  shutter: { length: 0.75, peak: 0.8, build: (sr, r) => { const f = band(sr), g = band(sr), o = osc(), w = osc(); return (t, dt) => { const n = r() * 2 - 1; return f(n, 900, 7000) * (env(t, 0.0005, 0.012) + 0.8 * env(t - 0.075, 0.0005, 0.018)) + g(n, 200, 900) * env(t, 0.0005, 0.02) * 0.7 + o(140, dt) * env(t, 0.0008, 0.02) * 0.5 + w(3200 + 5200 * t, dt) * env(t - 0.12, 0.05, 0.22) * 0.05; }; } },
  hover: { length: 0.07, peak: 0.16, build: () => { const o = osc(); return (t, dt) => o(1450 + 300 * t, dt) * env(t, 0.002, 0.012); } },
  select: { length: 0.22, peak: 0.36, build: (sr, r) => { const v = bell([71, 78], 0.035, 0.05), f = band(sr); return (t, dt) => v(t, dt) + f(r() * 2 - 1, 1500, 6000) * env(t, 0.0008, 0.006) * 0.5; } },
  back: { length: 0.2, peak: 0.3, build: () => bell([71, 64], 0.04, 0.045, 0.1) },
  error: { length: 0.34, peak: 0.4, build: (sr) => { const a = osc('saw'), b = osc('saw'), f = band(sr); return (t, dt) => f(a(155, dt) + b(164, dt), 80, 1100) * (env(t, 0.003, 0.05) + env(t - 0.13, 0.003, 0.06)); } },
  purchase: { length: 1.1, peak: 0.5, build: (sr, r) => { const v = bell([76, 80, 83, 88], 0.06, 0.28), f = band(sr); return (t, dt) => v(t, dt) * 0.6 + f(r() * 2 - 1, 4000, 10000) * env(t - 0.18, 0.004, 0.12) * 0.35; } },
  countdown: { length: 0.42, peak: 0.55, build: () => { const a = osc(), b = osc('tri'); return (t, dt) => (a(440, dt) + 0.4 * b(880, dt)) * env(t, 0.003, 0.085); } },
  go: { length: 1.1, peak: 0.7, build: (sr, r) => { const a = osc(), b = osc('saw'), f = band(sr), g = band(sr); return (t, dt) => (a(880, dt) + f(b(440, dt), 100, 3000) * 0.6) * env(t, 0.003, 0.26) + g(r() * 2 - 1, 1500, 9000) * env(t, 0.002, 0.14) * 0.4; } },
  horn: { length: 0.62, peak: 0.6, build: (sr) => {
    const a = osc('saw'), b = osc('saw'), f = band(sr);
    return (t, dt) => { const w = Math.min(1, t / 0.02); return Math.tanh(f(a(415 * (0.96 + 0.04 * w), dt) + b(523 * (0.96 + 0.04 * w), dt), 280, 3400) * 1.6) * w * Math.min(1, (0.62 - t) / 0.06); };
  } },
  kick: { length: 0.42, peak: 0.95, build: (sr, r) => { const o = osc(), f = band(sr); return (t, dt) => Math.tanh((o(46 + 190 * Math.exp(-t / 0.018) + 40 * Math.exp(-t / 0.07), dt) * env(t, 0.0008, 0.13) + f(r() * 2 - 1, 1200, 6000) * env(t, 0.0004, 0.004) * 0.6) * 1.7); } },
  snare: { length: 0.36, peak: 0.85, build: (sr, r) => { const a = osc(), b = osc(), f = band(sr); return (t, dt) => Math.tanh((a(185 + 90 * Math.exp(-t / 0.012), dt) * env(t, 0.0008, 0.06) * 0.8 + b(331, dt) * env(t, 0.0008, 0.035) * 0.35 + f(r() * 2 - 1, 900, 9000) * env(t, 0.0008, 0.095) * 1.3) * 1.4); } },
  hat: { length: 0.09, peak: 0.42, build: (sr, r) => { const f = band(sr); return (t) => f(r() * 2 - 1, 6500, 15000) * env(t, 0.0005, 0.018); } },
  open: { length: 0.34, peak: 0.4, build: (sr, r) => { const f = band(sr); return (t) => f(r() * 2 - 1, 5500, 14000) * env(t, 0.001, 0.1); } },
  crash: { length: 2.0, peak: 0.5, build: (sr, r) => { const f = band(sr), m = [3187, 4391, 5323].map((hz) => ({ hz, o: osc() })); return (t, dt) => { let s = f(r() * 2 - 1, 3000, 13000) * env(t, 0.001, 0.5); for (const v of m) s += v.o(v.hz, dt) * 0.05 * env(t, 0.001, 0.35); return s; }; } },
  tom: { length: 0.4, peak: 0.8, build: (sr, r) => { const o = osc(), f = band(sr); return (t, dt) => Math.tanh((o(98 + 80 * Math.exp(-t / 0.03), dt) * env(t, 0.001, 0.12) + f(r() * 2 - 1, 400, 3000) * env(t, 0.0008, 0.02) * 0.4) * 1.4); } },
};

/** Sonidos largos sin contenido útil sobre ~10 kHz: a media tasa cuestan la mitad en CPU y memoria. */
const HALF_RATE: ReadonlySet<SoundName> = new Set<SoundName>(['thunder', 'win', 'lose', 'busted', 'horn', 'checkpoint', 'purchase', 'countdown', 'tom', 'error', 'back']);
export function soundRate(name: SoundName, sampleRate: number): number { return HALF_RATE.has(name) ? Math.max(8000, sampleRate / 2) : sampleRate; }

export const SOUND_NAMES = Object.keys(RECIPES) as SoundName[];

/** Sintetiza un sonido mono, normalizado a su pico y con extremos a cero (sin clics). */
export function renderSound(name: SoundName, sampleRate: number): Samples {
  const recipe = RECIPES[name], n = Math.max(64, Math.floor(recipe.length * sampleRate)), dt = 1 / sampleRate;
  const out = new Float32Array(n), voice = recipe.build(sampleRate, createRandom(0xa9e1 + name.length * 101 + name.charCodeAt(0)));
  let peak = 1e-6;
  for (let i = 0; i < n; i++) { const v = voice(i * dt, dt); out[i] = v; const a = Math.abs(v); if (a > peak) peak = a; }
  const scale = recipe.peak / peak, tail = Math.min(n >> 1, Math.floor(0.012 * sampleRate));
  for (let i = 0; i < n; i++) out[i] = (out[i] ?? 0) * scale * Math.min(1, i / 16, (n - 1 - i) / tail);
  return out;
}

export type NoiseColor = 'white' | 'pink' | 'drops';
/** Ruido en bucle: la cola se funde con el inicio, así el empalme es inaudible. */
export function renderNoiseLoop(color: NoiseColor, seconds: number, sampleRate: number, seed = 7): Samples {
  const n = Math.floor(seconds * sampleRate), fade = Math.floor(0.05 * sampleRate), raw = new Float32Array(n + fade), rnd = createRandom(seed);
  if (color === 'drops') {
    const count = Math.floor(seconds * 240);
    for (let d = 0; d < count; d++) {
      const at = Math.floor(rnd() * n), hz = 1100 + 4200 * rnd(), a = 0.12 + 0.88 * Math.pow(rnd(), 3), len = Math.floor(0.007 * sampleRate);
      for (let i = 0; i < len && at + i < raw.length; i++) raw[at + i] = (raw[at + i] ?? 0) + a * Math.sin((TAU * hz * i) / sampleRate) * Math.exp((-6 * i) / len);
    }
  } else {
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = rnd() * 2 - 1;
      if (color === 'white') { raw[i] = w * 0.5; continue; }
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
    }
  }
  const out = raw.slice(0, n);
  for (let i = 0; i < fade; i++) { const t = i / fade; out[i] = (raw[i] ?? 0) * Math.sqrt(t) + (raw[n + i] ?? 0) * Math.sqrt(1 - t); }
  return out;
}

/** Respuesta al impulso de un túnel de hormigón: ecos tempranos + cola que se oscurece. */
export function renderTunnelImpulse(seconds: number, sampleRate: number, channel: 0 | 1): Samples {
  const n = Math.floor(seconds * sampleRate), out = new Float32Array(n), rnd = createRandom(91 + channel * 17);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate, cut = 5200 * Math.exp(-t * 2.2) + 500;
    lp += (rnd() * 2 - 1 - lp) * (1 - Math.exp((-TAU * cut) / sampleRate));
    out[i] = lp * Math.exp((-6.2 * t) / seconds) * Math.min(1, t / 0.012) * 0.8 * Math.min(1, (n - i) / (0.05 * sampleRate));
  }
  const taps = channel === 0 ? [0.011, 0.023, 0.041, 0.067] : [0.013, 0.027, 0.037, 0.071];
  for (let k = 0; k < taps.length; k++) { const at = Math.floor((taps[k] ?? 0) * sampleRate); for (let i = 0; i < 24; i++) if (at + i < n) out[at + i] = (out[at + i] ?? 0) + (0.7 - k * 0.13) * Math.exp(-i / 6); }
  return out;
}
