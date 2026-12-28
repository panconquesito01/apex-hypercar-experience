/** Formateo puro de valores para la interfaz (es-419). */
const int = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
const dec1 = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const NBSP = '\u00a0';
export const fmtInt = (n: number): string => int.format(Math.round(n));
export const fmtDec = (n: number): string => dec1.format(n);
export const fmtCredits = (n: number): string => `${fmtInt(n)}${NBSP}CR`;
export const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** 83.456 -> "1:23.45". Trunca: un cronómetro nunca muestra un tiempo que aún no transcurre. */
export function fmtTime(seconds: number, decimals: 0 | 1 | 2 = 2): string {
  const k = 10 ** decimals;
  const total = Math.max(0, Math.floor(seconds * k + 1e-6));
  const whole = Math.floor(total / k);
  const head = `${Math.floor(whole / 60)}:${pad2(whole % 60)}`;
  return decimals === 0 ? head : `${head}.${String(total % k).padStart(decimals, '0')}`;
}
export function fmtDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)}${NBSP}h ${pad2(m % 60)}${NBSP}min` : `${m}${NBSP}min ${pad2(Math.floor(seconds % 60))}${NBSP}s`;
}
export function fmtClock(hour: number): string {
  const minutes = Math.floor((((hour % 24) + 24) % 24) * 60 + 1e-6);
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}
export type Units = 'kmh' | 'mph';
export const toSpeed = (ms: number, u: Units): number => ms * (u === 'mph' ? 2.2369363 : 3.6);
export const speedUnit = (u: Units): string => (u === 'mph' ? 'mph' : 'km/h');
export function fmtDistance(m: number, u: Units): string {
  if (u === 'mph') { const mi = m / 1609.344; return mi >= 0.2 ? `${fmtDec(mi)}${NBSP}mi` : `${fmtInt(m * 3.28084)}${NBSP}ft`; }
  return m >= 1000 ? `${fmtDec(m / 1000)}${NBSP}km` : `${fmtInt(m)}${NBSP}m`;
}
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export interface Hsl { h: number; s: number; l: number }
export function hexToHsl(hex: string): Hsl {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: Math.round(h * 60) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}
export function hslToHex({ h, s, l }: Hsl): string {
  const S = s / 100, L = l / 100, a = S * Math.min(L, 1 - L);
  const f = (n: number): string => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
