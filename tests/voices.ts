import { readFileSync } from 'node:fs';
import type { EngineAudioProfile } from '@/shared/contracts';
/** Ejecuta el AudioWorklet real del juego en Node para medir cómo suena cada auto. */
export const SR = 24000;
type Params = Record<string, Float32Array>;
interface Proc { port: { onmessage: ((e: { data: unknown }) => void) | null }; process(i: unknown[], o: Float32Array[][], p: Params): boolean }
let make: (() => Proc) | null = null;
function engine(): Proc {
  if (!make) {
    class Base { port = { onmessage: null }; }
    const src = readFileSync('public/assets/audio/engine-worklet.js', 'utf8');
    new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', src)(Base, (_: string, C: new () => Proc) => { make = () => new C(); }, SR);
  }
  return make!();
}
/** Audio mono a un régimen relativo (0 = ralentí, 1 = corte); descarta el primer 0,4 s. */
export function render(a: EngineAudioProfile, rn: number, load: number, seconds = 1): Float32Array {
  const e = engine(); e.port.onmessage!({ data: { ...a } });
  const k = (v: number): Float32Array => new Float32Array([v]), rpm = a.idleRpm + (a.maxRpm - a.idleRpm) * rn;
  const p: Params = { rpm: k(rpm), idleRpm: k(a.idleRpm), maxRpm: k(a.maxRpm), load: k(load), throttle: k(Math.min(1, load)), brightness: k(a.brightness), pitch: k(a.pitch), limiter: k(0), cut: k(0), on: k(1) };
  const skip = Math.round(0.4 * SR / 128), n = Math.round(seconds * SR / 128), out = new Float32Array(n * 128), L = new Float32Array(128), R = new Float32Array(128);
  for (let i = 0; i < skip + n; i++) { e.process([], [[L, R]], p); if (i >= skip) for (let j = 0; j < 128; j++) out[(i - skip) * 128 + j] = (L[j]! + R[j]!) / 2; }
  return out;
}
export const rms = (x: Float32Array): number => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
/** Espectro en dB por sextos de octava (50 Hz a 10 kHz), sin el nivel global: solo timbre y tono. */
export function timbre(x: Float32Array): number[] {
  const N = 4096, bands = Array.from({ length: 46 }, (_, i) => 50 * 2 ** (i / 6)), acc = new Float64Array(bands.length - 1), re = new Float64Array(N), im = new Float64Array(N);
  for (let at = 0; at + N <= x.length; at += N / 2) {
    for (let i = 0; i < N; i++) { let r = 0; for (let b = 0, q = i; b < 12; b++, q >>= 1) r = (r << 1) | (q & 1); re[r] = x[at + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[r] = 0; }
    for (let len = 2; len <= N; len <<= 1) for (let h = len >> 1, k = 0; k < h; k++) { const c = Math.cos((-2 * Math.PI * k) / len), s = Math.sin((-2 * Math.PI * k) / len); for (let i = k; i < N; i += len) { const j = i + h, tr = re[j]! * c - im[j]! * s, ti = re[j]! * s + im[j]! * c; re[j] = re[i]! - tr; im[j] = im[i]! - ti; re[i] = re[i]! + tr; im[i] = im[i]! + ti; } }
    for (let i = 0; i < acc.length; i++) { const a = Math.round((bands[i]! * N) / SR), b = Math.max(a + 1, Math.round((bands[i + 1]! * N) / SR)); let s = 0; for (let q = a; q < b; q++) s += re[q]! ** 2 + im[q]! ** 2; acc[i] = acc[i]! + s; }
  }
  const top = Math.max(...acc), db = Array.from(acc, (v) => Math.max(-50, 10 * Math.log10(v / top + 1e-12))), mean = db.reduce((s, v) => s + v, 0) / db.length;
  return db.map((v) => v - mean);
}
export const distance = (a: number[], b: number[]): number => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]!) ** 2, 0) / a.length);
