import * as THREE from 'three';
import { hash2, lerp } from '@/shared/random';

const N = 512;
const vnoise = (x: number, y: number, per: number, seed: number): number => { const xi = Math.floor(x), yi = Math.floor(y), u0 = x - xi, v0 = y - yi, u = u0 * u0 * (3 - 2 * u0), v = v0 * v0 * (3 - 2 * v0), w = (a: number): number => ((a % per) + per) % per; return lerp(lerp(hash2(w(xi), w(yi), seed), hash2(w(xi + 1), w(yi), seed), u), lerp(hash2(w(xi), w(yi + 1), seed), hash2(w(xi + 1), w(yi + 1), seed), u), v); };
/** R fbm, G grano, B grietas (Worley), A manchas. Teselable. */
export function createNoiseTextures(anisotropy: number): { noise: THREE.DataTexture; detail: THREE.DataTexture } {
  const d = new Uint8Array(N * N * 4), h = new Float32Array(N * N);
  const pts = Array.from({ length: 64 }, (_, i) => [(i % 8) + hash2(i, 1, 77), Math.floor(i / 8) + hash2(i, 2, 77)] as const);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N, v = y / N; let f = 0, a = 0.5; for (let o = 0, p = 4; o < 5; o++, p *= 2, a *= 0.5) f += a * vnoise(u * p, v * p, p, o);
    const grain = hash2(x, y, 5) * 0.45 + vnoise(u * 256, v * 256, 256, 6) * 0.55;
    const wx = u * 8 + (vnoise(u * 16, v * 16, 16, 8) - 0.5) * 0.7, wy = v * 8 + (vnoise(u * 16, v * 16, 16, 9) - 0.5) * 0.7; let d1 = 9, d2 = 9;
    for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const cx = Math.floor(wx) + q, cy = Math.floor(wy) + r, p = pts[(((cy % 8) + 8) % 8) * 8 + (((cx % 8) + 8) % 8)]!, dx = cx + (p[0] % 1) - wx, dy = cy + (p[1] % 1) - wy, k = Math.hypot(dx, dy); if (k < d1) { d2 = d1; d1 = k; } else if (k < d2) d2 = k; }
    const crack = Math.max(0, 1 - (d2 - d1) * 22) * (vnoise(u * 6, v * 6, 6, 10) > 0.52 ? 1 : 0);
    d[i * 4] = Math.min(255, f * 262); d[i * 4 + 1] = grain * 255; d[i * 4 + 2] = crack * 255; d[i * 4 + 3] = vnoise(u * 10, v * 10, 10, 11) * 255; h[i] = grain * 0.8 + vnoise(u * 128, v * 128, 128, 12) * 0.7 - crack * 0.6;
  }
  const n = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = (a: number, b: number): number => h[(((y + b) % N + N) % N) * N + ((x + a) % N + N) % N]!, dx = (g(-1, 0) - g(1, 0)) * 1.4, dy = (g(0, -1) - g(0, 1)) * 1.4, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4; n[i] = (dx / l * 0.5 + 0.5) * 255; n[i + 1] = (dy / l * 0.5 + 0.5) * 255; n[i + 2] = (0.5 / l + 0.5) * 255; n[i + 3] = 255; }
  const mk = (a: Uint8Array): THREE.DataTexture => { const t = new THREE.DataTexture(a as Uint8Array<ArrayBuffer>, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropy; t.needsUpdate = true; return t; };
  return { noise: mk(d), detail: mk(n) };
}

const BRANDS = ['BAR AURORA', 'Café Limonar', 'MERIDIAN', 'NOVA ÓPTICA', 'Hotel Faro', 'SONIDO 9', 'La Ribera', 'KINTO RAMEN', 'BANCO SUR', 'Teatro Prisma', 'FARMACIA 24', 'Luna Roja', 'ELECTRÓNICA VÓLT', 'Panadería Sol', 'PORT RADIO', 'Casa Índigo', 'TALLER ÓXIDO', 'Mariscos Bahía', 'CINE ATLAS', 'Flores Nadia', 'GIMNASIO TITÁN', 'Librería Norte', 'APEX MOTOR', 'El Mirador', 'NEÓN CLUB', 'Té & Humo', 'RELOJES ORIO', 'Pizzería Vento', 'MODA KAIA', 'Discos Marea', 'HOTEL CÓNDOR', 'Bodega 47'];
/** Atlas 2×16 de rótulos ficticios (canal rojo = trazo). */
export function createSignAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const fonts = ['900 46px "Arial Black", Arial, sans-serif', 'italic 700 50px Georgia, serif', '700 52px "Trebuchet MS", Arial, sans-serif', '300 48px "Segoe UI", Arial, sans-serif', 'italic 900 48px "Segoe UI", Arial, sans-serif'];
  BRANDS.forEach((b, i) => { x.font = fonts[(i * 7) % fonts.length]!; x.fillText(b, (i % 2) * 512 + 256, Math.floor(i / 2) * 64 + 34, 470); if (i % 5 === 0) { x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect((i % 2) * 512 + 8, Math.floor(i / 2) * 64 + 5, 496, 54); } });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; return t;
}
