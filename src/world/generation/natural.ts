import type { DistrictId } from '@/shared/contracts';
import { fbm, noise2, ridged, smoothstep } from '@/shared/random';
export const BOUNDS = { minX: -2816, minZ: -8832, maxX: 5376, maxZ: 1664 };

/** Estuario entre el puerto y Costa Vieja: la costa se mete tierra adentro. */
const estuary = (x: number): number => { const f = smoothstep(1950, 2235, x) * (1 - smoothstep(2235, 2530, x)); return f * (1330 + 46 * Math.sin(x / 31) + 30 * Math.sin(x / 13)); };
export function coastZ(x: number): number {
  const open = 1150 + 90 * Math.sin(x / 640) + 34 * Math.sin(x / 230 + 1), port = open + (1000 - open) * smoothstep(720, 900, x);
  return port + smoothstep(2500, 2900, x) * (70 + 90 * Math.sin((x - 2500) / 460) + 30 * Math.sin(x / 170)) - estuary(x);
}
/** Marco de Brumal, la ciudad del norte: u a lo largo del río, v hacia la ribera sur. */
const BR = { x: 1250, z: -6700, c: Math.cos(-0.2), s: Math.sin(-0.2) };
export const brumal = (u: number, v: number): [number, number] => [BR.x + u * BR.c - v * BR.s, BR.z + u * BR.s + v * BR.c];
export const brumalInv = (x: number, z: number): [number, number] => [(x - BR.x) * BR.c + (z - BR.z) * BR.s, -(x - BR.x) * BR.s + (z - BR.z) * BR.c];
/** Norte de esta línea todo pertenece a la cuenca de Brumal. */
export const NORTH = -2900;
export const LAKE = { u: -2050, v: 0, ru: 1000, rv: 950 }, RESERVOIR = { u: 2600, v: 0, ru: 400, rv: 400 }, RIVER = { u0: -1300, u1: 2350, half: 46 };
/** Laguna Espejo, en Tierras Altas. */
export const LAGOON = { x: -70, z: -4370, r: 165 };
export const riverV = (u: number): number => 28 * Math.sin(u / 240);
/** Distancia a las aguas interiores (positiva en tierra). */
function inlandWater(x: number, z: number): number {
  const [u, v] = brumalInv(x, z), pond = (l: typeof LAKE): number => { const a = Math.atan2((v - l.v) / l.rv, (u - l.u) / l.ru), k = 1 + 0.035 * Math.sin(a * 5 + 1) + 0.02 * Math.sin(a * 11); return (Math.hypot((u - l.u) / l.ru, (v - l.v) / l.rv) - k) * Math.min(l.ru, l.rv); };
  const along = Math.max(RIVER.u0 - u, u - RIVER.u1, 0), river = Math.hypot(Math.max(0, Math.abs(v - riverV(u)) - RIVER.half), along) + (along ? 0 : Math.min(0, Math.abs(v - riverV(u)) - RIVER.half)); return Math.min(pond(LAKE), pond(RESERVOIR), river, Math.hypot(x - LAGOON.x, z - LAGOON.z) - LAGOON.r * (1 + 0.12 * Math.sin(3 * Math.atan2(z - LAGOON.z, x - LAGOON.x))));
}
/** Contornos de lagos y río para el mapa. */
export function waterOutlines(): Float32Array[] {
  const pond = (l: typeof LAKE): Float32Array => Float32Array.from(Array.from({ length: 73 }, (_, i) => { const a = (i / 72) * Math.PI * 2, k = 1 + 0.035 * Math.sin(a * 5 + 1) + 0.02 * Math.sin(a * 11); return brumal(l.u + l.ru * k * Math.cos(a), l.v + l.rv * k * Math.sin(a)); }).flat());
  const n = 80, bank = (s: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const u = RIVER.u0 + ((RIVER.u1 - RIVER.u0) * i) / n; return brumal(u, riverV(u) + s * RIVER.half); }); return [Float32Array.from([...bank(-1), ...bank(1).reverse()].flat()), pond(LAKE), pond(RESERVOIR), Float32Array.from(Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * Math.PI * 2, r = LAGOON.r * (1 + 0.12 * Math.sin(3 * a)); return [LAGOON.x + r * Math.cos(a), LAGOON.z + r * Math.sin(a)]; }).flat())];
}
/** Zona edificada de Brumal, 0..1 con borde suave. */
function brumalTown(x: number, z: number): number { if (z > NORTH) return 0; const [u, v] = brumalInv(x, z); return smoothstep(-1010, -930, u) * (1 - smoothstep(960, 1040, u)) * smoothstep(-800, -730, v) * (1 - smoothstep(690, 760, v)); }
/** Distancia aproximada a la orilla (m, positiva tierra adentro); corrige las riberas casi paralelas a Z. */
export function shoreDist(x: number, z: number): number { if (z < NORTH) return Math.min(1200, inlandWater(x, z)); const d = coastZ(x) - z; if (x < 1940 || x > 2540) return d; const g = (coastZ(x + 6) - coastZ(x - 6)) / 12; return d / Math.hypot(1, g); }
/** Centro de la plaza radial de Costa Vieja. */
export const OLDTOWN = { x: 3060, z: 330 };
export function districtAt(x: number, z: number): DistrictId {
  if (z < NORTH) { if (brumalTown(x, z) > 0.5) { const [u, v] = brumalInv(x, z); return v < 0 ? 'brumal' : u > -20 ? 'foundry' : 'campus'; } return z > -5000 ? 'highlands' : 'lakeside'; }
  if (x > 2080) { if (z < -1090) return 'ridge'; return Math.hypot(x - OLDTOWN.x, z - OLDTOWN.z) < 560 || (x < 3640 && x > 2500 && z > 500) ? 'oldtown' : 'valley'; }
  if (z < -700) return 'ridge';
  if (x > 830) return 'harbor';
  if (z > 640) return 'oceanfront';
  if (x < -860) return 'heights';
  return 'central';
}
/** 0..1: cuánto es suelo urbano pavimentado (para materiales y vegetación). */
export function urbanness(x: number, z: number): number {
  if (z < NORTH) { const [u, v] = brumalInv(x, z); return brumalTown(x, z) * (v > 60 ? smoothstep(-60, 20, u) : 1); }
  const c = smoothstep(-900, -760, x) * smoothstep(-690, -600, z) * (1 - smoothstep(1010, 1050, z)) * (1 - smoothstep(780, 860, x));
  const h = smoothstep(880, 960, x) * (1 - smoothstep(1720, 1800, x)) * smoothstep(-60, 20, z);
  return Math.max(c, h, 1 - smoothstep(505, 560, Math.hypot(x - OLDTOWN.x, z - OLDTOWN.z)));
}
/** Macizos de Tierras Altas: x, z, semiejes y peso. */
const MASSIFS: readonly (readonly [number, number, number, number, number])[] = [[-1850, -2850, 620, 380, 1], [200, -2930, 520, 330, 0.95], [2300, -2920, 640, 360, 1], [4550, -2900, 560, 420, 1], [-2350, -4350, 260, 900, 0.7], [2600, -4350, 520, 380, 0.75], [330, -4830, 420, 260, 0.6], [4950, -4700, 320, 800, 0.8], [-1350, -4850, 380, 260, 0.55]];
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
  const edge = 260 * noise2(x / 760, z / 1400, 63) + 90 * noise2(x / 240, z / 500, 64), basin = smoothstep(-4600, -5250, z + edge), rim = smoothstep(-8030, -8600, z + edge * 0.9), high = smoothstep(-2240, -2620, z) * (1 - basin), massif = high > 0 ? Math.min(1, MASSIFS.reduce((a, q) => a + q[4] * Math.exp(-(((wx - q[0]) / q[2]) ** 2) - ((wz - q[1]) / q[3]) ** 2), 0)) : 0, ridge = smoothstep(-820, -1450, z) * (1 - smoothstep(-2240, -2620, z)) + high * massif * 0.92 + rim, valley = Math.exp(-(((z + 2080) / 210) ** 2)), far = rim;
  // Tierras Altas: meseta ondulada entre macizos sueltos que dejan pasar los tres caminos.
  h += high * smoothstep(20, 260, inland) * (44 + 26 * noise2(wx / 700, wz / 700, 65) + 30 * fbm(wx / 460, wz / 460, 4, 66)) * (1 - 0.6 * Math.exp(-(((x - 1150) / 420) ** 2) - ((z + 3720) / 420) ** 2));
  // Cuenca del norte: llano en la ciudad y lomas boscosas alrededor de los lagos.
  if (basin > 0) h += basin * (1 - brumalTown(x, z)) * smoothstep(50, 480, inland) * (18 + 46 * fbm(wx / 640, wz / 640, 4, 61) + 16 * noise2(x / 420, z / 420, 62));
  const peaks = 40 + 330 * ridged(wx / 900, wz / 900, 6, 31);
  h += ridge * peaks * (1 - 0.72 * valley) + far * 170;
  h += ridge * 105 * Math.exp(-(((x - 420) / 230) ** 2)) * valley; // espolón que atraviesa el túnel de Ruta 9
  h += ridge * 110 * Math.exp(-(((x - 2450) / 210) ** 2)) * valley; // y el del túnel de Ruta 9 Norte
  const east = smoothstep(5060, 5330, x), west = smoothstep(-2420, -2780, x);
  h += (east + west) * (60 + 200 * ridged(wx / 700, wz / 700, 5, 41)) * smoothstep(-40, 420, inland);
  if (z < NORTH) h = Math.max(h, 5 * smoothstep(10, 130, inland)); // sin charcas sueltas en las hondonadas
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
