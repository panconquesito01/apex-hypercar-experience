import type { DistrictId } from '@/shared/contracts';
import { clamp, hash2, lerp, Rng, smoothstep } from '@/shared/random';
import { ROADS, type Lot, type LotKind, type RoadEdge, type RoadNode, type WorldData } from '../types';
import { computeTrims, junctionShape } from '../roads/junctions';
import { newPoint, RoadNetwork } from '../roads/RoadNetwork';
import { buildLayout, type DraftEdge } from './layout';
import { BOUNDS, districtAt, erode, naturalHeight } from './natural';

const CELL = 4, STEP = 6;
function spline(ctrl: [number, number][]): { x: number[]; z: number[]; len: number } {
  const n = ctrl.length, P = (i: number): [number, number] => i < 0 ? [2 * ctrl[0]![0] - ctrl[1]![0], 2 * ctrl[0]![1] - ctrl[1]![1]] : i >= n ? [2 * ctrl[n - 1]![0] - ctrl[n - 2]![0], 2 * ctrl[n - 1]![1] - ctrl[n - 2]![1]] : ctrl[i]!;
  const fx: number[] = [], fz: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], k = (p: [number, number], q: [number, number]): number => Math.max(1e-3, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
    const t1 = k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d), m = Math.max(4, Math.ceil(((t2 - t1) ** 2) / 2));
    for (let q = 0; q < m; q++) {
      const t = lerp(t1, t2, q / m);
      const f = (o: 0 | 1): number => { const A1 = (a[o] * (t1 - t) + b[o] * t) / t1, A2 = (b[o] * (t2 - t) + c[o] * (t - t1)) / (t2 - t1), A3 = (c[o] * (t3 - t) + d[o] * (t - t2)) / (t3 - t2), B1 = (A1 * (t2 - t) + A2 * t) / t2, B2 = (A2 * (t3 - t) + A3 * (t - t1)) / (t3 - t1); return (B1 * (t2 - t) + B2 * (t - t1)) / (t2 - t1); };
      fx.push(f(0)); fz.push(f(1));
    }
  }
  fx.push(ctrl[n - 1]![0]); fz.push(ctrl[n - 1]![1]);
  const acc = [0]; for (let i = 1; i < fx.length; i++) acc.push(acc[i - 1]! + Math.hypot(fx[i]! - fx[i - 1]!, fz[i]! - fz[i - 1]!));
  const len = acc[acc.length - 1]!, cnt = Math.max(4, Math.round(len / STEP)), x: number[] = [], z: number[] = []; let j = 0;
  for (let i = 0; i <= cnt; i++) { const s = (len * i) / cnt; while (j < acc.length - 2 && acc[j + 1]! < s) j++; const t = clamp((s - acc[j]!) / (acc[j + 1]! - acc[j]!), 0, 1); x.push(lerp(fx[j]!, fx[j + 1]!, t)); z.push(lerp(fz[j]!, fz[j + 1]!, t)); }
  return { x, z, len };
}

export function buildWorld(seed: number, log: (s: string) => void): { world: WorldData; heights: Float32Array } {
  const L = buildLayout(), cols = (BOUNDS.maxX - BOUNDS.minX) / CELL + 1, rows = (BOUNDS.maxZ - BOUNDS.minZ) / CELL + 1;
  // Relieve: erosión a 8 m/celda y remuestreo a 4 m con detalle fino.
  const C2 = CELL * 2, c2 = (cols - 1) / 2 + 1, r2 = (rows - 1) / 2 + 1, low = new Float32Array(c2 * r2);
  for (let j = 0; j < r2; j++) for (let i = 0; i < c2; i++) low[j * c2 + i] = naturalHeight(BOUNDS.minX + i * C2, BOUNDS.minZ + j * C2);
  const rng = new Rng(seed);
  erode(low, c2, r2, C2, 260000, () => rng.next(), (i) => { const z = BOUNDS.minZ + Math.floor(i / c2) * C2, x = BOUNDS.minX + (i % c2) * C2; return Math.max(smoothstep(-820, -1150, z), smoothstep(2060, 2200, x), smoothstep(-2460, -2620, x), 0.25 * smoothstep(-900, -1300, x) * smoothstep(500, 200, z)); });
  log('relieve erosionado');
  const H = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = Math.min(c2 - 2, i >> 1), b = Math.min(r2 - 2, j >> 1), u = i / 2 - a, v = j / 2 - b, k = b * c2 + a; H[j * cols + i] = lerp(lerp(low[k]!, low[k + 1]!, u), lerp(low[k + c2]!, low[k + c2 + 1]!, u), v); }
  const natural = H.slice();

  const world: WorldData = { version: 1, seed, minX: BOUNDS.minX, minZ: BOUNDS.minZ, cell: CELL, cols, rows, heightBase: -40, heightScale: 0.01, nodes: [], edges: [], lots: [], spawn: { edge: 0, s: 0 }, garage: { x: 0, z: 0, edge: 0, s: 0 } };
  const nodes: RoadNode[] = (world.nodes = L.nodes.map((n, id) => ({ id, x: n.x, y: 0, z: n.z, kind: n.kind, edges: [], signal: false, poly: [] })));
  const ground = new RoadNetwork({ ...world, edges: [], nodes: [] }, natural), nat = (x: number, z: number): number => ground.terrainHeight(x, z);
  const natAvg = (x: number, z: number, r: number): number => { let s = 0; for (let k = 0; k < 8; k++) s += nat(x + r * Math.cos((k * Math.PI) / 4), z + r * Math.sin((k * Math.PI) / 4)); return (s + 2 * nat(x, z)) / 10; };
  const sp = L.edges.map((d) => spline([[nodes[d.a]!.x, nodes[d.a]!.z], ...d.via, [nodes[d.b]!.x, nodes[d.b]!.z]]));
  openPasses(L.edges, sp, H, cols, rows); natural.set(H);
  // Cotas de nodos con restricción de pendiente.
  for (const n of nodes) n.y = Math.max(3.2, natAvg(n.x, n.z, 28));
  const isEl = (d: DraftEdge): boolean => d.elevated;
  for (let it = 0; it < 400; it++) L.edges.forEach((d, i) => { if (isEl(d)) return; const a = nodes[d.a]!, b = nodes[d.b]!, max = ROADS[d.cls].maxSlope * 0.72 * sp[i]!.len, dy = b.y - a.y; if (Math.abs(dy) > max) { const e = (Math.abs(dy) - max) * 0.25 * Math.sign(dy); a.y += e; b.y -= e; } });
  const profile = (d: DraftEdge, i: number, ya: number, yb: number, ta: number, tb: number): number[] => {
    const { x, z, len } = sp[i]!, n = x.length, ds = len / (n - 1), y = x.map((_, k) => Math.max(2.6, nat(x[k]!, z[k]!))), fixed = x.map((_, k) => k * ds <= ta + 3 || len - k * ds <= tb + 3 || k === 0 || k === n - 1);
    const set = (): void => { for (let k = 0; k < n; k++) if (fixed[k]) y[k] = k * ds < len / 2 ? ya : yb; }; set();
    const passes = d.cls === 'highway' ? 700 : d.cls === 'mountain' ? 90 : 60;
    for (let p = 0; p < passes; p++) { let prev = y[0]!; for (let k = 1; k < n - 1; k++) { const c = y[k]!; y[k] = c * 0.5 + (prev + y[k + 1]!) * 0.25; prev = c; } set(); }
    const m = ROADS[d.cls].maxSlope * ds;
    for (let p = 0; p < 300; p++) { for (let k = 1; k < n; k++) if (!fixed[k]) y[k] = clamp(y[k]!, y[k - 1]! - m, y[k - 1]! + m); for (let k = n - 2; k > 0; k--) if (!fixed[k]) y[k] = clamp(y[k]!, y[k + 1]! - m, y[k + 1]! + m); }
    for (let p = 0; p < 4; p++) { let prev = y[0]!; for (let k = 1; k < n - 1; k++) { const c = y[k]!; y[k] = c * 0.5 + (prev + y[k + 1]!) * 0.25; prev = c; } set(); }
    return y;
  };
  const edges: RoadEdge[] = (world.edges = L.edges.map((d, id) => { const { x, z, len } = sp[id]!; return { id, a: d.a, b: d.b, cls: d.cls, name: d.name, district: d.district, elevated: d.elevated, pts: x.flatMap((_, k) => [x[k]!, 0, z[k]!, 0]), step: len / (x.length - 1), length: len, trimA: 0, trimB: 0, tunnels: [], bridges: [] }; }));
  edges.forEach((e) => { nodes[e.a]!.edges.push(e.id); if (e.b !== e.a) nodes[e.b]!.edges.push(e.id); });
  let net = new RoadNetwork(world, natural);
  nodes.forEach((n) => { if (n.kind !== 'junction') return; for (const [k, v] of computeTrims(net, n.id)) { const [e, s] = k.split(':'); if (s === 'a') edges[+e!]!.trimA = v; else edges[+e!]!.trimB = v; } n.signal = n.edges.length >= 3 && n.edges.some((e) => edges[e]!.cls === 'avenue') && n.edges.every((e) => !['highway', 'mountain'].includes(edges[e]!.cls)); });
  edges.forEach((e, i) => { if (!e.elevated) profile(L.edges[i]!, i, nodes[e.a]!.y, nodes[e.b]!.y, e.trimA, e.trimB).forEach((y, k) => { e.pts[k * 4 + 1] = y; }); });
  // Autopista elevada: perfil continuo y suave sobre todo el anillo.
  const ring = edges.filter((e) => e.elevated && e.cls === 'highway'), seq: { e: RoadEdge; k: number; y: number }[] = [];
  for (let cur = ring[0]!, c = 0; c < ring.length; c++) { for (let k = 0; k < cur.pts.length / 4 - 1; k++) seq.push({ e: cur, k, y: natAvg(cur.pts[k * 4]!, cur.pts[k * 4 + 2]!, 20) + 8.6 }); cur = ring.find((r) => r.a === cur.b)!; }
  for (let p = 0; p < 900; p++) { const y = seq.map((q) => q.y); seq.forEach((q, i) => { q.y = y[i]! * 0.5 + (y[(i + 1) % seq.length]! + y[(i + seq.length - 1) % seq.length]!) * 0.25; }); }
  seq.forEach((q) => { q.e.pts[q.k * 4 + 1] = q.y; if (q.k === 0) nodes[q.e.a]!.y = q.y; });
  for (const e of ring) e.pts[e.pts.length - 3] = nodes[e.b]!.y;
  // Rampas: siguen la cota del anillo mientras se solapan y luego descienden.
  for (const e of edges) if (e.cls === 'ramp') {
    const n = e.pts.length / 4, near = { edge: -1, s: 0, lat: 0, dist: 0, y: 0 }, rn = new RoadNetwork(world, natural); let hold = 0;
    for (let k = 0; k < n; k++) { if (rn.nearest(e.pts[k * 4]!, e.pts[k * 4 + 2]!, NaN, 20, near, (r) => r.elevated && r.cls === 'highway') && near.dist < 19.5) { hold = k * e.step; e.pts[k * 4 + 1] = near.y - 0.03; } else break; }
    const y0 = e.pts[Math.round(hold / e.step) * 4 + 1]!, end = e.length - e.trimB - 4;
    for (let k = Math.round(hold / e.step) + 1; k < n; k++) e.pts[k * 4 + 1] = lerp(y0, nodes[e.b]!.y, ((t) => t * t * (3 - 2 * t) * 0.6 + t * 0.4)(clamp((k * e.step - hold) / (end - hold), 0, 1)));
  }
  // Peralte según curvatura.
  for (const e of edges) if (e.cls === 'highway' || e.cls === 'mountain' || e.cls === 'ramp') {
    const p = e.pts, n = p.length / 4, b = new Array<number>(n).fill(0);
    for (let k = 1; k < n - 1; k++) { const ax = p[k * 4]! - p[k * 4 - 4]!, az = p[k * 4 + 2]! - p[k * 4 - 2]!, bx = p[k * 4 + 4]! - p[k * 4]!, bz = p[k * 4 + 6]! - p[k * 4 + 2]!, cr = (ax * bz - az * bx) / (e.step * e.step * e.step); b[k] = clamp(-cr * (e.cls === 'highway' ? 14 : 2.2), -0.065, 0.065); }
    for (let q = 0; q < 8; q++) for (let k = 1; k < n - 1; k++) b[k] = (b[k - 1]! + 2 * b[k]! + b[k + 1]!) / 4;
    for (let k = 0; k < n; k++) { const s = k * e.step, f = e.elevated && e.cls === 'highway' ? 1 : Math.min(smoothstep(e.trimA + 4, e.trimA + 44, s), smoothstep(e.trimB + 4, e.trimB + 44, e.length - s)); p[k * 4 + 3] = e.cls === 'ramp' ? 0 : b[k]! * f; }
  }
  // Túneles y puentes.
  const runs = (e: RoadEdge, f: (k: number) => boolean, min: number, pad: number): [number, number][] => { const out: [number, number][] = [], n = e.pts.length / 4; let s = -1; for (let k = 0; k <= n; k++) { const v = k < n && f(k); if (v && s < 0) s = k; if (!v && s >= 0) { const a = s * e.step - pad, b = (k - 1) * e.step + pad, l = out[out.length - 1]; if (l && a - l[1] < 40) l[1] = b; else out.push([a, b]); s = -1; } } return out.filter((r) => r[1] - r[0] >= min && r[0] > 30 && r[1] < e.length - 30); };
  for (const e of edges) if (!e.elevated && (e.cls === 'highway' || e.cls === 'mountain')) { const over = (k: number): number => nat(e.pts[k * 4]!, e.pts[k * 4 + 2]!) - e.pts[k * 4 + 1]!; e.tunnels = runs(e, (k) => over(k) > 13, 36, 0); e.bridges = runs(e, (k) => over(k) < -8, 20, 0); }
  // Excavación del terreno.
  const hard = new Float32Array(H.length).fill(1e9), sw = new Float32Array(H.length), sy = new Float32Array(H.length), inf = new Float32Array(H.length);
  for (const e of edges) {
    const r = ROADS[e.cls], p = e.pts, city = r.walk > 0, W = city ? 26 : 48, reach = r.half + r.walk + W, skip = [...e.tunnels, ...e.bridges];
    for (let k = 0; k + 1 < p.length / 4; k++) {
      const s = (k + 0.5) * e.step, o = k * 4; if (skip.some((q) => s > q[0] && s < q[1])) continue;
      if (e.elevated && p[o + 1]! - nat(p[o]!, p[o + 2]!) > 1.4) continue;
      const x0 = p[o]!, z0 = p[o + 2]!, dx = p[o + 4]! - x0, dz = p[o + 6]! - z0, l2 = dx * dx + dz * dz;
      const i0 = Math.max(0, Math.ceil((Math.min(x0, x0 + dx) - reach - BOUNDS.minX) / CELL)), i1 = Math.min(cols - 1, Math.floor((Math.max(x0, x0 + dx) + reach - BOUNDS.minX) / CELL)), j0 = Math.max(0, Math.ceil((Math.min(z0, z0 + dz) - reach - BOUNDS.minZ) / CELL)), j1 = Math.min(rows - 1, Math.floor((Math.max(z0, z0 + dz) + reach - BOUNDS.minZ) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = BOUNDS.minX + i * CELL, z = BOUNDS.minZ + j * CELL, t = clamp(((x - x0) * dx + (z - z0) * dz) / l2, 0, 1), ox = x - x0 - dx * t, oz = z - z0 - dz * t, d = Math.hypot(ox, oz), ed = d - r.half - r.walk; if (ed > W) continue;
        const lat = (-dz * ox + dx * oz >= 0 ? d : -d), y = p[o + 1]! + (p[o + 5]! - p[o + 1]!) * t + p[o + 3]! * clamp(lat, -r.half, r.half), q = j * cols + i;
        if (ed < (city ? 0.6 : 2.2)) hard[q] = Math.min(hard[q]!, y - (city ? 0.4 : 0.5));
        const w = 1 / (1 + Math.max(0, ed)) ** 3; sw[q]! += w; sy[q]! += w * (y + (city ? 0.12 : -0.12)); inf[q] = Math.max(inf[q]!, 1 - smoothstep(city ? 4 : 3, W, ed));
      }
    }
  }
  for (let i = 0; i < H.length; i++) { if (inf[i]! > 0) H[i] = lerp(H[i]!, sy[i]! / sw[i]!, inf[i]!); if (hard[i]! < 1e8) H[i] = Math.min(hard[i]!, H[i]!); }
  net = new RoadNetwork(world, H);
  for (const n of nodes) if (n.kind === 'junction') { n.poly = junctionShape(net, n.id).poly.map((v) => Math.round(v * 100) / 100);
    // Esquinas del cruce: el terreno no debe asomar dentro del polígono.
    const j0 = Math.floor((n.z - 50 - BOUNDS.minZ) / CELL), i0 = Math.floor((n.x - 50 - BOUNDS.minX) / CELL); for (let j = Math.max(0, j0); j < Math.min(rows, j0 + 26); j++) for (let i = Math.max(0, i0); i < Math.min(cols, i0 + 26); i++) { const x = BOUNDS.minX + i * CELL, z = BOUNDS.minZ + j * CELL, q = j * cols + i; if (H[q]! <= n.y - 0.35) continue; for (const [a, b] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [4, 4], [-4, -4], [4, -4], [-4, 4]]) if (polyHas(n.poly, x + a!, z + b!)) { H[q] = Math.min(H[q]!, n.y - 0.4); break; } } }
  log(`red vial: ${nodes.length} nodos, ${edges.length} tramos, ${(edges.reduce((a, e) => a + e.length, 0) / 1000).toFixed(1)} km`);
  net = new RoadNetwork(world, H);
  world.lots = placeLots(net, seed); log(`${world.lots.length} parcelas`);
  const start = edges.find((e) => e.name === 'Av. Meridian' && nodes[e.a]!.z > 100)!; world.spawn = { edge: start.id, s: start.length * 0.35 };
  const ge = edges.find((e) => e.name === 'Av. Bahía' && nodes[e.a]!.x > -240)!; const gp = net.pointAt(ge.id, ge.length / 2, newPoint()); world.garage = { x: gp.x, z: gp.z, edge: ge.id, s: ge.length / 2 };
  for (const e of edges) e.pts = e.pts.map((v, i) => (i % 4 === 3 ? Math.round(v * 1e4) / 1e4 : Math.round(v * 1e3) / 1e3));
  return { world, heights: H };
}
/** Abre valles en torno a las carreteras de montaña; fuera quedan solo los túneles deseados. */
function openPasses(edges: DraftEdge[], sp: { x: number[]; z: number[]; len: number }[], H: Float32Array, cols: number, rows: number): void {
  const keep = (name: string, x: number): boolean => (name.startsWith('Ruta 9') && x > 290 && x < 560) || (name === 'Garganta del Eco' && x > 700 && x < 800);
  const at = (x: number, z: number): number => H[clamp(Math.round((z - BOUNDS.minZ) / CELL), 0, rows - 1) * cols + clamp(Math.round((x - BOUNDS.minX) / CELL), 0, cols - 1)]!;
  const target = new Float32Array(H.length), weight = new Float32Array(H.length), infl = new Float32Array(H.length);
  edges.forEach((d, i) => {
    if (d.elevated || (d.cls !== 'highway' && d.cls !== 'mountain')) return;
    const { x, z, len } = sp[i]!, n = x.length, ds = len / (n - 1), max = ROADS[d.cls].maxSlope * 0.8 * ds, y = x.map((_, k) => at(x[k]!, z[k]!));
    for (let p = 0; p < 200; p++) { for (let k = 1; k < n; k++) y[k] = Math.min(y[k]!, y[k - 1]! + max); for (let k = n - 2; k >= 0; k--) y[k] = Math.min(y[k]!, y[k + 1]! + max); }
    for (let p = 0; p < 40; p++) for (let k = 1; k < n - 1; k++) y[k] = (y[k - 1]! + 2 * y[k]! + y[k + 1]!) / 4;
    const R = d.cls === 'highway' ? 200 : 125;
    for (let k = 0; k < n; k++) {
      if (keep(d.name, x[k]!)) continue;
      const i0 = Math.max(0, Math.ceil((x[k]! - R - BOUNDS.minX) / CELL)), i1 = Math.min(cols - 1, Math.floor((x[k]! + R - BOUNDS.minX) / CELL)), j0 = Math.max(0, Math.ceil((z[k]! - R - BOUNDS.minZ) / CELL)), j1 = Math.min(rows - 1, Math.floor((z[k]! + R - BOUNDS.minZ) / CELL));
      for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) { const dd = Math.hypot(BOUNDS.minX + q * CELL - x[k]!, BOUNDS.minZ + j * CELL - z[k]!); if (dd >= R) continue; const w = 1 / (4 + dd) ** 4, c = j * cols + q; weight[c]! += w; target[c]! += w * y[k]!; infl[c] = Math.max(infl[c]!, 1 - smoothstep(14, R, dd)); }
    }
  });
  for (let c = 0; c < H.length; c++) if (infl[c]! > 0) { const t = target[c]! / weight[c]!, f = infl[c]!; H[c] = lerp(H[c]!, t + (H[c]! - t) * 0.12, f); }
}
function polyHas(p: number[], x: number, z: number): boolean { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1]! > z !== p[j + 1]! > z && x < ((p[j]! - p[i]!) * (z - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) c = !c; return c; }

/** Parcelas a ambos lados de cada calle, sin invadir vías ni otras parcelas (SAT). */
function placeLots(net: RoadNetwork, seed: number): Lot[] {
  const lots: Lot[] = [], grid = new Map<number, number[]>(), gk = (x: number, z: number): number => Math.floor((x + 4000) / 64) * 1000 + Math.floor((z + 4000) / 64);
  const corners = (l: Lot, g = 0): [number, number][] => { const c = Math.cos(l.a), s = Math.sin(l.a), w = l.w / 2 + g, d = l.d / 2 + g; return ([[-w, -d], [w, -d], [w, d], [-w, d]] as const).map(([u, v]) => [l.x + u * c + v * s, l.z - u * s + v * c]); };
  const sat = (A: [number, number][], B: [number, number][]): boolean => { for (const P of [A, B]) for (let i = 0; i < 2; i++) { const nx = P[i + 1]![1] - P[i]![1], nz = P[i]![0] - P[i + 1]![0]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of A) { const d = p[0] * nx + p[1] * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const p of B) { const d = p[0] * nx + p[1] * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); } if (a1 < b0 || b1 < a0) return false; } return true; };
  const tryAdd = (l: Lot, gap: number): boolean => {
    const C = corners(l), G = corners(l, gap);
    for (let i = 0; i < 4; i++) { const a = C[i]!, b = C[(i + 1) % 4]!, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5); for (let k = 0; k < n; k++) { const x = lerp(a[0], b[0], k / n), z = lerp(a[1], b[1], k / n); if (net.clearance(x, z) < 0.4 || net.inJunction(x, z) >= 0) return false; } }
    if (net.clearance(l.x, l.z) < 0.4) return false;
    const hs = C.map((p) => net.terrainHeight(p[0], p[1])); if (Math.max(...hs) - Math.min(...hs) > (l.kind === 'house' ? 4.5 : 3) || Math.min(...hs) < 2) return false;
    const R = Math.hypot(l.w, l.d) / 2 + 40; for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) for (const i of grid.get(gk(l.x + gx * 64, l.z + gz * 64)) ?? []) { const o = lots[i]!; if (Math.hypot(o.x - l.x, o.z - l.z) < R + Math.hypot(o.w, o.d) / 2 && sat(G, corners(o))) return false; }
    l.y = Math.round(Math.max(...hs) * 100) / 100; for (const k of ['x', 'z', 'a', 'w', 'd', 'h'] as const) l[k] = Math.round(l[k] * 1000) / 1000;
    const key = gk(l.x, l.z); (grid.get(key) ?? grid.set(key, []).get(key)!).push(lots.length); lots.push(l); return true;
  };
  const p = newPoint(), order = [...net.edges].sort((a, b) => ROADS[b.cls].half - ROADS[a.cls].half);
  for (const pass of [0, 1]) for (const e of order) {
    if (e.elevated || e.cls === 'highway' || e.cls === 'mountain') continue;
    const r = ROADS[e.cls];
    for (const side of [1, -1]) {
      const rng = new Rng(seed * 31 + e.id * 7 + (side > 0 ? 1 : 0) + pass * 9999);
      for (let s = e.trimA + r.walk + 2; s < e.length - e.trimB - r.walk; ) {
        net.pointAt(e.id, s, p); const dis: DistrictId = districtAt(p.x - p.tz * side * 40, p.z + p.tx * side * 40), core = Math.exp(-(((p.x - 40) / 330) ** 2 + ((p.z - 20) / 270) ** 2));
        let w: number, d: number, h: number, back = 0, kind: LotKind, gap = 1.5;
        if (dis === 'central') { const u = rng.next(); if (u < 0.25 + core * 0.6) { kind = 'tower'; w = rng.range(27, 42); d = rng.range(27, 40); h = lerp(38, 95, rng.next()) + core * rng.range(30, 150); back = rng.range(0, 3); } else if (u < 0.86) { kind = 'midrise'; w = rng.range(17, 32); d = rng.range(18, 34); h = rng.range(13, 34); gap = 0.05; } else if (u < 0.94) { kind = 'shop'; w = rng.range(14, 24); d = rng.range(14, 22); h = rng.range(5, 8); } else { kind = 'parking'; w = rng.range(28, 40); d = rng.range(26, 34); h = 0; } }
        else if (dis === 'harbor') { const u = rng.next(); kind = u < 0.5 ? 'warehouse' : u < 0.76 ? 'yard' : u < 0.88 ? 'tank' : 'midrise'; w = rng.range(34, 62); d = rng.range(28, 46); h = kind === 'warehouse' ? rng.range(9, 15) : kind === 'tank' ? rng.range(10, 17) : 14; if (kind === 'tank') w = d = rng.range(18, 26); if (kind === 'midrise') { w = rng.range(20, 30); d = rng.range(16, 24); h = rng.range(9, 18); } back = rng.range(2, 7); gap = 5; }
        else if (dis === 'heights') { kind = 'house'; w = rng.range(14, 23); d = rng.range(11, 16); h = rng.range(5.8, 9.4); back = rng.range(7, 13); gap = 5; }
        else if (dis === 'oceanfront') { const u = rng.next(); kind = u < 0.42 ? 'hotel' : u < 0.8 ? 'midrise' : 'shop'; w = kind === 'hotel' ? rng.range(32, 58) : rng.range(18, 30); d = kind === 'hotel' ? rng.range(17, 23) : rng.range(15, 24); h = kind === 'hotel' ? rng.range(24, 68) : kind === 'midrise' ? rng.range(10, 21) : 6; back = rng.range(2, 8); gap = 4; if (e.cls === 'coastal' && side * p.tx > 0) { if (rng.next() < 0.8) { s += 60; continue; } kind = 'shop'; h = 5; w = 14; d = 10; back = 3; } }
        else { s += 40; continue; }
        if (pass === 1) { if (dis !== 'central') { s += w; continue; } back += 36 + rng.range(0, 8); kind = rng.next() < 0.5 ? 'midrise' : 'parking'; h = kind === 'midrise' ? rng.range(12, 40) : 0; gap = 3; }
        net.pointAt(e.id, Math.min(s + w / 2, e.length), p);
        const off = (r.half + r.walk + back + 0.6 + d / 2) * side, l: Lot = { x: p.x - p.tz * off, z: p.z + p.tx * off, y: 0, a: Math.atan2(p.tz * side, -p.tx * side) + Math.PI, w, d, h, kind, seed: Math.floor(hash2(e.id * 131 + Math.floor(s), side + 5, seed) * 1e6), district: dis };
        // a: el frente (-Z local) mira a la calle
        s += tryAdd(l, gap) ? w + gap * 1.2 : 7;
      }
    }
  }
  // Grúas pórtico sobre el muelle.
  for (let x = 930; x < 1820; x += 118) { const z = 982; if (net.clearance(x, z) > 14) lots.push({ x, z, y: Math.max(4.6, net.terrainHeight(x, z)), a: 0, w: 26, d: 16, h: 48, kind: 'crane', seed: x, district: 'harbor' }); }
  return lots;
}
