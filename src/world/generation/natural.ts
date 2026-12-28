import type { DistrictId } from '@/shared/contracts';
import { fbm, noise2, ridged, smoothstep } from '@/shared/random';
export const BOUNDS = { minX: -2816, minZ: -2688, maxX: 5376, maxZ: 1664 };

/** Estuario entre el puerto y Costa Vieja: la costa se mete tierra adentro. */
const estuary = (x: number): number => { const f = smoothstep(1950, 2235, x) * (1 - smoothstep(2235, 2530, x)); return f * (1330 + 46 * Math.sin(x / 31) + 30 * Math.sin(x / 13)); };
export function coastZ(x: number): number {
  const open = 1150 + 90 * Math.sin(x / 640) + 34 * Math.sin(x / 230 + 1), port = open + (1000 - open) * smoothstep(720, 900, x);
  return port + smoothstep(2500, 2900, x) * (70 + 90 * Math.sin((x - 2500) / 460) + 30 * Math.sin(x / 170)) - estuary(x);
}
/** Distancia aproximada a la orilla (m, positiva tierra adentro); corrige las riberas casi paralelas a Z. */
export function shoreDist(x: number, z: number): number { const d = coastZ(x) - z; if (x < 1940 || x > 2540) return d; const g = (coastZ(x + 6) - coastZ(x - 6)) / 12; return d / Math.hypot(1, g); }
/** Centro de la plaza radial de Costa Vieja. */
export const OLDTOWN = { x: 3060, z: 330 };
export function districtAt(x: number, z: number): DistrictId {
  if (x > 2080) { if (z < -1090) return 'ridge'; return Math.hypot(x - OLDTOWN.x, z - OLDTOWN.z) < 560 || (x < 3640 && x > 2500 && z > 500) ? 'oldtown' : 'valley'; }
  if (z < -700) return 'ridge';
  if (x > 830) return 'harbor';
  if (z > 640) return 'oceanfront';
  if (x < -860) return 'heights';
  return 'central';
}
/** 0..1: cuánto es suelo urbano pavimentado (para materiales y vegetación). */
export function urbanness(x: number, z: number): number {
  const c = smoothstep(-900, -760, x) * smoothstep(-690, -600, z) * (1 - smoothstep(1010, 1050, z)) * (1 - smoothstep(780, 860, x));
  const h = smoothstep(880, 960, x) * (1 - smoothstep(1720, 1800, x)) * smoothstep(-60, 20, z);
  return Math.max(c, h, 1 - smoothstep(505, 560, Math.hypot(x - OLDTOWN.x, z - OLDTOWN.z)));
}
/** Relieve natural sin erosión ni carreteras (m sobre el mar). */
export function naturalHeight(x: number, z: number): number {
  const inland = shoreDist(x, z);
  const wx = x + 90 * noise2(x / 420, z / 420, 11), wz = z + 90 * noise2(x / 420 + 40, z / 420, 12);
  let h = 6.5 + 3.2 * noise2(x / 620, z / 620, 3) + 1.2 * noise2(x / 210, z / 210, 4);
  const hills = smoothstep(-880, -1350, x) * (1 - smoothstep(-2050, -2350, x) * 0.6) * smoothstep(60, 620, inland);
  h += hills * (34 + 38 * fbm(wx / 520, wz / 520, 4, 21) + 14 * noise2(x / 900, z / 900, 22));
  // Valle del este: lomas suaves entre los campos y acantilados bajos hacia la punta.
  const town = smoothstep(480, 760, Math.hypot(x - OLDTOWN.x, z - OLDTOWN.z)), hollow = smoothstep(2140, 2560, x) * town;
  h += hollow * smoothstep(20, 420, inland) * (9 + 15 * noise2(wx / 430, wz / 430, 51) + 6 * noise2(x / 170, z / 170, 52)) + smoothstep(3750, 4350, x) * smoothstep(20, 260, inland) * (16 + 14 * noise2(wx / 380, wz / 380, 53));
  const ridge = smoothstep(-820, -1450, z), valley = Math.exp(-(((z + 2080) / 210) ** 2)), far = smoothstep(-2280, -2650, z);
  const peaks = 40 + 330 * ridged(wx / 900, wz / 900, 6, 31);
  h += ridge * peaks * (1 - 0.72 * valley) + far * 170;
  h += ridge * 105 * Math.exp(-(((x - 420) / 230) ** 2)) * valley; // espolón que atraviesa el túnel de Ruta 9
  h += ridge * 110 * Math.exp(-(((x - 2450) / 210) ** 2)) * valley; // y el del túnel de Ruta 9 Norte
  const east = smoothstep(5060, 5330, x), west = smoothstep(-2420, -2780, x);
  h += (east + west) * (60 + 200 * ridged(wx / 700, wz / 700, 5, 41)) * smoothstep(-40, 420, inland);
  const shore = smoothstep(-70, 46, inland);
  h = -14 + (h + 14) * shore;
  if (x > 860 && x < 1860 && inland > 0 && inland < 90) h = Math.max(h, 5.2); // muelle vertical del puerto
  return h;
}
/** Erosión hidráulica por gotas + térmica ligera, in situ. */
export function erode(H: Float32Array, cols: number, rows: number, cell: number, droplets: number, rand: () => number, mask: (i: number) => number): void {
  for (let n = 0; n < droplets; n++) {
    let x = 1 + rand() * (cols - 3), y = 1 + rand() * (rows - 3), dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    if (mask(Math.floor(y) * cols + Math.floor(x)) < 0.05) continue;
    for (let life = 0; life < 42; life++) {
      const xi = Math.floor(x), yi = Math.floor(y), i = yi * cols + xi, u = x - xi, v = y - yi;
      const a = H[i]!, b = H[i + 1]!, c = H[i + cols]!, d = H[i + cols + 1]!;
      const gx = ((b - a) * (1 - v) + (d - c) * v) / cell, gy = ((c - a) * (1 - u) + (d - b) * u) / cell, h = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
      dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92;
      const l = Math.hypot(dx, dy); if (l < 1e-5) break; dx /= l; dy /= l; x += dx; y += dy;
      if (x < 1 || y < 1 || x > cols - 3 || y > rows - 3) break;
      const xj = Math.floor(x), yj = Math.floor(y), j = yj * cols + xj, p = x - xj, q = y - yj;
      const dh = H[j]! * (1 - p) * (1 - q) + H[j + 1]! * p * (1 - q) + H[j + cols]! * (1 - p) * q + H[j + cols + 1]! * p * q - h;
      const cap = Math.max(-dh, 0.02) * speed * water * 5, m = mask(i);
      if (sed > cap || dh > 0) { const dep = (dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.28) * m; sed -= dep; H[i] = a + dep * (1 - u) * (1 - v); H[i + 1] = b + dep * u * (1 - v); H[i + cols] = c + dep * (1 - u) * v; H[i + cols + 1] = d + dep * u * v; }
      else { const er = Math.min((cap - sed) * 0.32, -dh) * m; sed += er; for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) H[i + oy * cols + ox]! -= er * (ox === 0 && oy === 0 ? 0.28 : ox === 0 || oy === 0 ? 0.12 : 0.06); }
      speed = Math.sqrt(Math.max(0.01, speed * speed - dh * 0.6)); water *= 0.985;
    }
  }
  for (let it = 0; it < 6; it++) for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) {
    const i = y * cols + x, m = mask(i); if (m < 0.05) continue;
    for (const o of [1, -1, cols, -cols]) { const d = H[i]! - H[i + o]!, max = cell * 1.05; if (d > max) { const t = (d - max) * 0.22 * m; H[i]! -= t; H[i + o]! += t; } }
  }
}
