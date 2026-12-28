import { clamp } from '@/shared/random';
import { slabsOf, type Slab } from '../buildings/slabs';
import { ROADS, SHOULDER, SHOULDER_DROP, type RoadEdge, type RoadNode, type WorldData } from '../types';

export const enum Surface { Asphalt = 0, Walk = 1, Terrain = 2 }
export interface GroundHit { y: number; nx: number; ny: number; nz: number; kind: Surface; edge: number; s: number; lat: number }
export const newHit = (): GroundHit => ({ y: 0, nx: 0, ny: 1, nz: 0, kind: Surface.Terrain, edge: -1, s: 0, lat: 0 });
export interface RoadPoint { x: number; y: number; z: number; tx: number; ty: number; tz: number; bank: number }
export const newPoint = (): RoadPoint => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1, bank: 0 });
export interface NearRoad { edge: number; s: number; lat: number; dist: number; y: number }
const HASH = 32;
export const WALK_H = 0.15;

/** Consulta analítica de carreteras y terreno: siempre disponible, no depende del streaming. */
const CE = new Int32Array(24), CK = new Int32Array(24), CD = new Float64Array(24), CT = new Float64Array(24), CL = new Float64Array(24), CY = new Float64Array(24);
export class RoadNetwork {
  readonly nodes: RoadNode[]; readonly edges: RoadEdge[];
  readonly pts: Float32Array[];
  private start!: Uint32Array; private items!: Uint32Array; private nodeStart!: Uint32Array; private nodeItems!: Uint32Array;
  /** Losas de parcelas (estacionamientos, patios, entradas) indexadas por celda. */
  private readonly slabHash = new Map<number, { x: number; z: number; y: number; c: number; s: number; q: Slab }[]>();
  private readonly hc: number; private readonly hr: number;
  constructor(readonly world: WorldData, public heights: Float32Array | null) {
    this.nodes = world.nodes; this.edges = world.edges;
    this.pts = world.edges.map((e) => Float32Array.from(e.pts));
    this.hc = Math.ceil((world.cols * world.cell) / HASH) + 1; this.hr = Math.ceil((world.rows * world.cell) / HASH) + 1;
    this.buildHash();
    for (const l of world.lots) for (const q of slabsOf(l)) {
      const c = Math.cos(l.a), s = Math.sin(l.a), o = { x: l.x, z: l.z, y: l.y, c, s, q }, mx = l.x + q.u * c + q.v * s, mz = l.z - q.u * s + q.v * c, ex = Math.abs(q.hw * c) + Math.abs(q.hd * s), ez = Math.abs(q.hw * s) + Math.abs(q.hd * c);
      for (let j = Math.floor((mz - ez - world.minZ) / HASH); j <= Math.floor((mz + ez - world.minZ) / HASH); j++) for (let i = Math.floor((mx - ex - world.minX) / HASH); i <= Math.floor((mx + ex - world.minX) / HASH); i++) { const k = j * this.hc + i; (this.slabHash.get(k) ?? this.slabHash.set(k, []).get(k)!).push(o); }
    }
  }
  private buildHash(): void {
    const n = this.hc * this.hr, seg: number[][] = Array.from({ length: n }, () => []), nod: number[][] = Array.from({ length: n }, () => []);
    const put = (list: number[][], x0: number, z0: number, x1: number, z1: number, v: number): void => {
      const a = clamp(Math.floor((x0 - this.world.minX) / HASH), 0, this.hc - 1), b = clamp(Math.floor((x1 - this.world.minX) / HASH), 0, this.hc - 1), c = clamp(Math.floor((z0 - this.world.minZ) / HASH), 0, this.hr - 1), d = clamp(Math.floor((z1 - this.world.minZ) / HASH), 0, this.hr - 1);
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) list[j * this.hc + i]!.push(v);
    };
    this.edges.forEach((e, ei) => {
      const p = this.pts[ei]!, m = ROADS[e.cls].half + ROADS[e.cls].walk + 2;
      for (let k = 0; k + 1 < p.length / 4; k++) { const x0 = p[k * 4]!, z0 = p[k * 4 + 2]!, x1 = p[k * 4 + 4]!, z1 = p[k * 4 + 6]!; put(seg, Math.min(x0, x1) - m, Math.min(z0, z1) - m, Math.max(x0, x1) + m, Math.max(z0, z1) + m, ei * 4096 + k); }
    });
    this.nodes.forEach((nd, i) => { if (nd.kind === 'junction') { let r = 12; for (let k = 0; k < nd.poly.length; k += 2) r = Math.max(r, Math.hypot(nd.poly[k]! - nd.x, nd.poly[k + 1]! - nd.z)); put(nod, nd.x - r, nd.z - r, nd.x + r, nd.z + r, i); } });
    const csr = (l: number[][]): [Uint32Array, Uint32Array] => { const s = new Uint32Array(l.length + 1); l.forEach((c, i) => { s[i + 1] = s[i]! + c.length; }); return [s, Uint32Array.from(l.flat())]; };
    [this.start, this.items] = csr(seg); [this.nodeStart, this.nodeItems] = csr(nod);
  }
  private cell(x: number, z: number): number {
    const i = Math.floor((x - this.world.minX) / HASH), j = Math.floor((z - this.world.minZ) / HASH);
    return i < 0 || j < 0 || i >= this.hc || j >= this.hr ? -1 : j * this.hc + i;
  }
  sampleCount(edge: number): number { return this.pts[edge]!.length / 4; }
  points(edge: number): Float32Array { return this.pts[edge]!; }

  pointAt(edge: number, s: number, out: RoadPoint): RoadPoint {
    const e = this.edges[edge]!, p = this.pts[edge]!, n = p.length / 4 - 1, f = clamp(s / e.step, 0, n - 1e-4), k = Math.floor(f), t = f - k, i = k * 4;
    const dx = p[i + 4]! - p[i]!, dy = p[i + 5]! - p[i + 1]!, dz = p[i + 6]! - p[i + 2]!, l = Math.hypot(dx, dy, dz) || 1;
    out.x = p[i]! + dx * t; out.y = p[i + 1]! + dy * t; out.z = p[i + 2]! + dz * t; out.bank = p[i + 3]! + (p[i + 7]! - p[i + 3]!) * t;
    // Tangente interpolada para que el rumbo sea continuo entre segmentos.
    const q = t < 0.5 ? Math.max(0, k - 1) : Math.min(n - 1, k + 1), w = Math.abs(t - 0.5), j = q * 4;
    const ex = p[j + 4]! - p[j]!, ey = p[j + 5]! - p[j + 1]!, ez = p[j + 6]! - p[j + 2]!, m = Math.hypot(ex, ey, ez) || 1;
    const tx = (dx / l) * (1 - w) + (ex / m) * w, ty = (dy / l) * (1 - w) + (ey / m) * w, tz = (dz / l) * (1 - w) + (ez / m) * w, h = Math.hypot(tx, ty, tz) || 1;
    out.tx = tx / h; out.ty = ty / h; out.tz = tz / h;
    return out;
  }
  /** Pavimento de parcela en (x, z), con margen m; NaN si no hay. La normal queda en slabNormal. */
  readonly slabNormal = { x: 0, z: 0 };
  slabAt(x: number, z: number, m = 0): number {
    let y = NaN; const list = this.slabHash.get(this.cell(x, z)); if (!list) return y;
    for (const o of list) { const dx = x - o.x, dz = z - o.z, u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c, q = o.q; if (Math.abs(u - q.u) > q.hw + m || Math.abs(v - q.v) > q.hd + m) continue; const h = o.y + q.y0 + q.gu * u + q.gv * v; if (h > y || y !== y) { y = h; this.slabNormal.x = -(q.gu * o.c + q.gv * o.s); this.slabNormal.z = -(-q.gu * o.s + q.gv * o.c); } }
    return y;
  }
  terrainHeight(x: number, z: number): number {
    const H = this.heights; if (!H) return 0;
    const { minX, minZ, cell, cols, rows } = this.world;
    const fx = clamp((x - minX) / cell, 0, cols - 1.001), fz = clamp((z - minZ) / cell, 0, rows - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * cols + i;
    const a = H[k]!, b = H[k + 1]!, c = H[k + cols]!, d = H[k + cols + 1]!;
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); // misma diagonal que la malla
  }
  /** Normal de la calzada (pendiente y peralte) en el segmento que empieza en la posición k del arreglo. */
  private tilt(edge: number, k: number, out: GroundHit): void { const p = this.pts[edge]!, dx = p[k + 4]! - p[k]!, dy = p[k + 5]! - p[k + 1]!, dz = p[k + 6]! - p[k + 2]!, l = Math.hypot(dx, dz), b = p[k + 3]!, sl = dy / l, rx = -dz / l, rz = dx / l; out.nx = -(dx / l) * sl - rx * b; out.nz = -(dz / l) * sl - rz * b; const m = Math.hypot(out.nx, 1, out.nz); out.nx /= m; out.ny = 1 / m; out.nz /= m; }
  /** Superficie transitable más alta por debajo de yRef + 1.6 m. */
  ground(x: number, z: number, yRef: number, out: GroundHit): GroundHit {
    const top = yRef + 1.6, ty = this.terrainHeight(x, z);
    let py = -1e9, pe = -1, ps = 0, pl = 0, pn = 0, wy = -1e9, we = -1, ws = 0, wl = 0, gy = -1e9, ge = 0, gn = 0, flat = false;
    const c = this.cell(x, z); let cn = 0;
    if (c >= 0) {
      for (let q = this.start[c]!, qe = this.start[c + 1]!; q < qe; q++) {
        const it = this.items[q]!, ei = it >> 12, k = it & 4095, p = this.pts[ei]!, i = k * 4, e = this.edges[ei]!, r = ROADS[e.cls];
        const ax = p[i]!, az = p[i + 2]!, dx = p[i + 4]! - ax, dz = p[i + 6]! - az, l2 = dx * dx + dz * dz;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), ox = x - ax - dx * t, oz = z - az - dz * t, d2 = ox * ox + oz * oz, lim = r.half + (r.walk || SHOULDER);
        if (d2 > lim * lim) continue;
        // De cada calle solo cuenta su tramo más cercano: los vecinos prolongarían su peralte fuera de sitio.
        let n = 0; while (n < cn && CE[n] !== ei) n++; if (n === cn) { if (cn === CE.length) continue; cn++; } else if (d2 >= CD[n]!) continue;
        const lat = (-dz * ox + dx * oz) / Math.sqrt(l2), y = p[i + 1]! + (p[i + 5]! - p[i + 1]!) * t + (p[i + 3]! + (p[i + 7]! - p[i + 3]!) * t) * lat;
        CE[n] = ei; CD[n] = d2; CK[n] = k; CT[n] = t; CL[n] = lat; CY[n] = y;
      }
      for (let n = 0; n < cn; n++) {
        const ei = CE[n]!, e = this.edges[ei]!, y = CY[n]!, d = Math.sqrt(CD[n]!);
        if (d <= ROADS[e.cls].half) { if (y <= top && y > py) { py = y; pe = ei; ps = (CK[n]! + CT[n]!) * e.step; pl = CL[n]!; pn = CK[n]! * 4; flat = false; } }
        else if (!ROADS[e.cls].walk) { const q = y - (SHOULDER_DROP * (d - ROADS[e.cls].half)) / SHOULDER; if (q <= top && q > gy) { gy = q; ge = ei; gn = CK[n]! * 4; } }
        else if (y + WALK_H <= top && y + WALK_H > wy) { wy = y + WALK_H; we = ei; ws = (CK[n]! + CT[n]!) * e.step; wl = CL[n]!; }
      }
      for (let q = this.nodeStart[c]!, qe = this.nodeStart[c + 1]!; q < qe; q++) {
        const nd = this.nodes[this.nodeItems[q]!]!;
        if (nd.y <= top && nd.y > py - 0.05 && inPoly(nd.poly, x, z)) { py = Math.max(py, nd.y); flat = true; if (pe < 0) pe = nd.edges[0]!; }
      }
    }
    const slab = py > -1e8 ? NaN : this.slabAt(x, z); if (slab <= top && slab > wy) { const n = this.slabNormal, m = Math.hypot(n.x, 1, n.z); out.y = slab; out.kind = Surface.Walk; out.edge = -1; out.s = 0; out.lat = 0; out.nx = n.x / m; out.ny = 1 / m; out.nz = n.z / m; return out; }
    if (py < -1e8 && gy > wy && gy > ty - 0.02) { out.y = gy; out.kind = Surface.Terrain; out.edge = -1; out.s = 0; out.lat = 0; this.tilt(ge, gn, out); return out; }
    out.nx = 0; out.ny = 1; out.nz = 0;
    const road = py > -1e8 && py > wy - 1, best = road ? py : wy;
    // El terreno excavado queda bajo la calzada; solo gana si realmente está encima (fuera de la vía) y es alcanzable.
    if (best > -1e8 && (road || !(ty <= top && ty > best + 0.6))) {
      if (road) { out.y = py; out.kind = Surface.Asphalt; out.edge = pe; out.s = ps; out.lat = pl; if (!flat) this.tilt(pe, pn, out); }
      else { out.y = wy; out.kind = Surface.Walk; out.edge = we; out.s = ws; out.lat = wl; }
      return out;
    }
    out.y = ty; out.kind = Surface.Terrain; out.edge = -1; out.s = 0; out.lat = 0;
    const e = 1.5, gx = (this.terrainHeight(x + e, z) - this.terrainHeight(x - e, z)) / (2 * e), gz = (this.terrainHeight(x, z + e) - this.terrainHeight(x, z - e)) / (2 * e), m = Math.hypot(gx, 1, gz);
    out.nx = -gx / m; out.ny = 1 / m; out.nz = -gz / m;
    return out;
  }
  /** Carretera más cercana dentro de radius; filtra por altura si yRef es finito. */
  nearest(x: number, z: number, yRef: number, radius: number, out: NearRoad, filter?: (e: RoadEdge) => boolean): boolean {
    let best = radius * radius; out.edge = -1;
    const R = Math.ceil(radius / HASH), ci = Math.floor((x - this.world.minX) / HASH), cj = Math.floor((z - this.world.minZ) / HASH);
    for (let j = Math.max(0, cj - R); j <= Math.min(this.hr - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(this.hc - 1, ci + R); i++) {
      const c = j * this.hc + i;
      for (let q = this.start[c]!, qe = this.start[c + 1]!; q < qe; q++) {
        const it = this.items[q]!, ei = it >> 12, k = it & 4095, p = this.pts[ei]!, o = k * 4, e = this.edges[ei]!;
        const ax = p[o]!, az = p[o + 2]!, dx = p[o + 4]! - ax, dz = p[o + 6]! - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), ox = x - ax - dx * t, oz = z - az - dz * t, d2 = ox * ox + oz * oz;
        if (d2 >= best) continue;
        const y = p[o + 1]! + (p[o + 5]! - p[o + 1]!) * t;
        if (Number.isFinite(yRef) && Math.abs(y - yRef) > 5) continue;
        if (filter && !filter(e)) continue;
        best = d2; out.edge = ei; out.s = (k + t) * e.step; out.dist = Math.sqrt(d2); out.lat = -dz * ox + dx * oz >= 0 ? out.dist : -out.dist; out.y = y;
      }
    }
    return out.edge >= 0;
  }
  /** Distancia al borde exterior (calzada + acera) de la vía más próxima; negativa = dentro. */
  clearance(x: number, z: number, skipEdge = -1, yRef = Number.NaN): number {
    let best = 1e9; const c = this.cell(x, z); if (c < 0) return best;
    for (let q = this.start[c]!, qe = this.start[c + 1]!; q < qe; q++) {
      const it = this.items[q]!, ei = it >> 12, k = it & 4095; if (ei === skipEdge) continue;
      const p = this.pts[ei]!, o = k * 4, r = ROADS[this.edges[ei]!.cls], ax = p[o]!, az = p[o + 2]!, dx = p[o + 4]! - ax, dz = p[o + 6]! - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      if (!Number.isNaN(yRef) && Math.abs(p[o + 1]! + (p[o + 5]! - p[o + 1]!) * t - yRef) > 3.5) continue;
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - r.half - r.walk);
    }
    return best;
  }
  inJunction(x: number, z: number): number {
    const c = this.cell(x, z); if (c < 0) return -1;
    for (let q = this.nodeStart[c]!, qe = this.nodeStart[c + 1]!; q < qe; q++) if (inPoly(this.nodes[this.nodeItems[q]!]!.poly, x, z)) return this.nodeItems[q]!;
    return -1;
  }
}
export function inPoly(p: number[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const zi = p[i + 1]!, zj = p[j + 1]!; if (zi > z !== zj > z && x < ((p[j]! - p[i]!) * (z - zi)) / (zj - zi) + p[i]!) c = !c; }
  return c;
}
