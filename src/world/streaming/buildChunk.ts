import { SIGN } from '../props/streetProps';
import { clamp, fbm, hash2, noise2, Rng, smoothstep } from '@/shared/random';
import { CHUNK, ROADS, SHOULDER, SHOULDER_DROP, type Lot } from '../types';
import { brumal, districtAt, NORTH, OLDTOWN, riverV, shoreDist, urbanness } from '../generation/natural';
import { newVine, SPAN, vineColor, Vineyards, wineZone } from '../generation/vineyards';
import { armsOf, junctionShape } from '../roads/junctions';
import { newHit, newPoint, WALK_H, type RoadNetwork } from '../roads/RoadNetwork';
import { buildRoads, chunkRect, CK, edgesInRect, inRect, type ChunkRect, type ColliderList } from '../roads/roadMesh';
import { buildFar, buildLot, CONTAINER, NEON, type PropSink } from '../buildings/buildingMesh';
import { Geo, type C3, type RawGeo } from './Geo';

export interface PropBatch { matrix: Float32Array; color: Float32Array | null }
export interface NearChunk { terrain: RawGeo; road: RawGeo | null; building: RawGeo | null; colliders: Float32Array; props: Record<string, PropBatch> }
export interface FarChunk { geo: RawGeo; buildVert: number; buildIndex: number }
export interface VegChunk { props: Record<string, PropBatch> }
const PARKS: [number, number, number][] = [[-80, 0, 112], [340, -285, 100], [160, 640, 40], [OLDTOWN.x, OLDTOWN.z, 118], [...brumal(-300, 235 + riverV(-300)), 60], [...brumal(300, -270 + riverV(300)), 66], [...brumal(640, -440 + riverV(640)), 70]];
export const parkness = (x: number, z: number): number => { let p = 0; for (const [a, b, r] of PARKS) p = Math.max(p, 1 - smoothstep(r * 0.72, r, Math.hypot(x - a, z - b))); return p; };

class Sink implements PropSink {
  readonly m = new Map<string, { a: number[]; c: number[] }>();
  add(type: string, x: number, y: number, z: number, yaw: number, scale: number, color?: C3, tilt?: readonly [number, number], sy = scale): void {
    let e = this.m.get(type); if (!e) this.m.set(type, (e = { a: [], c: [] }));
    const c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
    e.a.push(c, tilt ? tilt[0] * c - tilt[1] * s : 0, -s, 0, 0, sy, 0, 0, s, tilt ? tilt[0] * s + tilt[1] * c : 0, c, 0, x, y, z, 1); if (color) e.c.push(...color);
  }
  out(): Record<string, PropBatch> { const r: Record<string, PropBatch> = {}; for (const [k, v] of this.m) r[k] = { matrix: Float32Array.from(v.a), color: v.c.length ? Float32Array.from(v.c) : null }; return r; }
}
interface Lamp { x: number; y: number; z: number; yaw: number; kind: 'lamp' | 'lamp2'; lx: number; lz: number }

/** Señales que corresponden a cada tipo de vía. */
const SPOT: Record<string, readonly number[]> = { highway: [SIGN.V120, SIGN.NoPass, SIGN.Info, SIGN.Hospital], avenue: [SIGN.V60, SIGN.NoPark, SIGN.Walk, SIGN.NoU, SIGN.Hospital, SIGN.Bike], street: [SIGN.V40, SIGN.NoPark, SIGN.Park, SIGN.School, SIGN.OneWay, SIGN.Bump], coastal: [SIGN.V80, SIGN.Bike, SIGN.Walk, SIGN.Info], mountain: [SIGN.Curve, SIGN.V40, SIGN.Rocks, SIGN.NoPass], ramp: [SIGN.V60, SIGN.Yield], alley: [SIGN.V40] };
/** Constructor determinista de sectores. Vive en el worker y se reutiliza en pruebas. */
export class ChunkBuilder {
  readonly vines: Vineyards; readonly lamps: Lamp[] = []; private readonly lampHash = new Map<number, Lamp[]>(); private readonly lotHash = new Map<number, Lot[]>();
  constructor(readonly net: RoadNetwork) {
    this.vines = new Vineyards(net); const p = newPoint();
    for (const e of net.edges) {
      const R = ROADS[e.cls], gap = e.cls === 'highway' ? 46 : e.cls === 'ramp' ? 38 : 34; if (e.cls === 'mountain' || e.cls === 'alley' || (e.cls === 'highway' && !e.elevated)) continue;
      let side = 1;
      for (let s = e.trimA + 9; s < e.length - e.trimB - 6; s += gap) {
        side = -side; net.pointAt(e.id, s, p); const h = Math.atan2(p.tx, p.tz);
        const lat = e.cls === 'highway' ? 0 : side * (R.half + (R.walk ? 0.75 : 0.2)), x = p.x - p.tz * lat, z = p.z + p.tx * lat;
        if (e.cls === 'highway' && ((net.nodes[e.a]!.kind === 'merge' && s < 50) || (net.nodes[e.b]!.kind === 'merge' && e.length - s < 50))) continue;
        if (e.cls !== 'highway' && net.clearance(x, z, e.id, p.y) < 0.2) continue;
        // Brazo hacia el eje de la vía.
        const l: Lamp = { x, y: p.y + (R.walk ? WALK_H : 0) + (e.cls === 'highway' ? 0.8 : 0), z, yaw: h + (side > 0 ? 0 : Math.PI), kind: e.cls === 'highway' ? 'lamp2' : 'lamp', lx: x + (e.cls === 'highway' ? 0 : p.tz * side * 2.4), lz: z - (e.cls === 'highway' ? 0 : p.tx * side * 2.4) };
        this.lamps.push(l); const k = this.key(l.lx, l.lz); (this.lampHash.get(k) ?? this.lampHash.set(k, []).get(k)!).push(l);
      }
    }
    for (const l of net.world.lots) { const k = this.key(l.x, l.z); (this.lotHash.get(k) ?? this.lotHash.set(k, []).get(k)!).push(l); }
  }
  private key(x: number, z: number): number { return Math.floor((x + 5000) / 40) * 4096 + Math.floor((z + 5000) / 40); }
  /** Irradiancia horneada de alumbrado 0..1. */
  lampAt = (x: number, y: number, z: number): number => {
    let s = 0; const i = Math.floor((x + 5000) / 40), j = Math.floor((z + 5000) / 40);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of this.lampHash.get((i + a) * 4096 + j + b) ?? []) {
      const dy = y - l.y; if (dy > 16 || dy < -5) continue;
      const dx = x - l.lx, dz = z - l.lz, r2 = (dx * dx + dz * dz) / (l.kind === 'lamp2' ? 190 : 85), v = dy > 7 ? Math.max(0, 1 - (dy - 7) / 9) * 0.6 : 1;
      s += (v * (l.kind === 'lamp2' ? 0.8 : 0.72)) / (1 + r2) ** 1.6;
    }
    return clamp(s, 0, 1);
  };
  /** Cabezal de farola más cercano; null si no hay ninguno a la redonda. */
  nearestLamp(x: number, y: number, z: number, out: { x: number; y: number; z: number }): boolean { let b = 1e9; const i = Math.floor((x + 5000) / 40), j = Math.floor((z + 5000) / 40); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const l of this.lampHash.get((i + a) * 4096 + j + c) ?? []) { const d = (l.lx - x) ** 2 + (l.lz - z) ** 2; if (d < b && Math.abs(l.y - y) < 6) { b = d; out.x = l.lx; out.y = l.y + 7.6; out.z = l.lz; } } return b < 1e9; }
  private inLot(x: number, z: number, m: number): boolean {
    if (this.net.slabAt(x, z, m) > -1e8) return true;
    const i = Math.floor((x + 5000) / 40), j = Math.floor((z + 5000) / 40);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of this.lotHash.get((i + a) * 4096 + j + b) ?? []) { const c = Math.cos(l.a), s = Math.sin(l.a), dx = x - l.x, dz = z - l.z; if (Math.abs(dx * c - dz * s) < l.w / 2 + m && Math.abs(dx * s + dz * c) < l.d / 2 + m) return true; }
    return false;
  }
  private paved(x: number, z: number): number { return urbanness(x, z) * (1 - parkness(x, z)); }
  private lotsIn(r: ChunkRect): Lot[] { return this.net.world.lots.filter((l) => inRect(r, l.x, l.z)); }

  near(cx: number, cz: number): NearChunk {
    const net = this.net, r = chunkRect(net, cx, cz), col: ColliderList = [], sink = new Sink(), th = (x: number, z: number): number => net.terrainHeight(x, z);
    const road = new Geo(); buildRoads(net, r, road, col, this.lampAt);
    const b = new Geo(); b.lamp = this.lampAt; for (const l of this.lotsIn(r)) buildLot(l, b, col, sink, th);
    this.street(r, sink, col); this.vineyard(r, sink); this.vegetation(r, sink, col, true);
    return { terrain: this.terrain(r), road: road.finish(), building: b.finish(), colliders: Float32Array.from(col), props: sink.out() };
  }
  veg(cx: number, cz: number): VegChunk { const s = new Sink(); this.vegetation(chunkRect(this.net, cx, cz), s, [], false); return { props: s.out() }; }

  private tunnelsNear(r: ChunkRect): { e: number; a: number; b: number; half: number }[] { return edgesInRect(this.net, { x0: r.x0 - 40, z0: r.z0 - 40, x1: r.x1 + 40, z1: r.z1 + 40 }).flatMap((e) => this.net.edges[e]!.tunnels.map((t) => ({ e, a: t[0] - 10, b: t[1] + 10, half: ROADS[this.net.edges[e]!.cls].half + 2 }))); }
  private terrain(r: ChunkRect): RawGeo {
    const vs = newVine(), g = new Geo(), n = CHUNK / 4, th = (x: number, z: number): number => this.net.terrainHeight(x, z), tun = this.tunnelsNear(r), near = { edge: -1, s: 0, lat: 0, dist: 0, y: 0 };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = r.x0 + i * 4, z = r.z0 + j * 4, y = th(x, z), gx = (th(x + 4, z) - th(x - 4, z)) / 8, gz = (th(x, z + 4) - th(x, z - 4)) / 8, m = Math.hypot(gx, 1, gz), ny = 1 / m;
      const rock = smoothstep(0.86, 0.7, ny) * (y > 3 ? 1 : 0.4), sand = smoothstep(5.2, 3, y + noise2(x / 14, z / 14, 8) * 0.9) * smoothstep(120, 60, shoreDist(x, z)), pv = this.paved(x, z);
      g.data(clamp(0.5 + fbm(x / 60, z / 60, 3, 91), 0, 1) * 255, rock * 255, this.lampAt(x, y, z) * 255, sand * 255); const cl = this.net.clearance(x, z), rural = cl < 12 && this.net.nearest(x, z, y, 30, near) && ROADS[this.net.edges[near.edge]!.cls].walk === 0; const vw = this.vines.planted(x, z, vs); g.color([pv, vw, rural ? clamp(cl / 5, 0, 1) : 1], this.inLot(x, z, 1.2) ? 0 : clamp(cl / 10, 0, 1));
      g.vert(x, y, z, -gx / m, ny, -gz / m, vs.u, vs.v);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i; let cut = false;
      if (tun.length) { const x = r.x0 + i * 4 + 2, z = r.z0 + j * 4 + 2; for (const t of tun) { const hs = [th(x - 2, z - 2), th(x + 2, z - 2), th(x - 2, z + 2), th(x + 2, z + 2)]; if (this.net.nearest(x, z, NaN, 24, near, (e) => e.id === t.e) && near.s > t.a - 2 && near.s < t.b + 2 && near.dist < t.half + 2 && Math.min(...hs) < near.y + 7.5) cut = true; } }
      if (cut) continue; g.tri(a, a + n + 1, a + 1); g.tri(a + 1, a + n + 1, a + n + 2);
    }
    // Faldón para ocultar grietas entre niveles; se omite donde colgaría dentro de un túnel.
    const hangs = (x: number, z: number, y: number): boolean => tun.some((t) => this.net.nearest(x, z, NaN, 24, near, (e) => e.id === t.e) && near.s > t.a - 6 && near.s < t.b + 6 && near.dist < t.half + 6 && y - 4 < near.y + 8);
    const edge = (list: number[], nx: number, nz: number): void => { let p = -1; for (const [x, z] of list.map((k) => [r.x0 + (k % (n + 1)) * 4, r.z0 + Math.floor(k / (n + 1)) * 4] as const)) { const y = th(x, z); if (tun.length && hangs(x, z, y)) { p = -1; continue; } g.data(128, 200, 0, 0); g.color([this.paved(x, z), 0, 1], 0); const v = g.vert(x, y, z, nx, 0, nz, x, z); g.vert(x, y - 4, z, nx, 0, nz, x, z); if (p >= 0) g.quadIdx(p, v, v + 1, p + 1); p = v; } };
    const seq = (f: (k: number) => number): number[] => Array.from({ length: n + 1 }, (_, k) => f(k)); edge(seq((k) => k), 0, -1); edge(seq((k) => n * (n + 1) + k), 0, 1); edge(seq((k) => k * (n + 1)), -1, 0); edge(seq((k) => k * (n + 1) + n), 1, 0);
    this.shoulders(r, g); return g.finish()!;
  }
  /** Arcén de grava y talud de las vías sin acera: cierra el espacio entre el asfalto y el terreno, con el mismo material del suelo. */
  private shoulders(r: ChunkRect, g: Geo): void {
    const net = this.net, p = newPoint(), th = (x: number, z: number): number => net.terrainHeight(x, z), SPAN = [-0.12, SHOULDER, SHOULDER + 1.9, SHOULDER + 3.6], shade = [0, 0.26, 0.64, 0.98];
    const lay = (x: number, y: number, z: number, nx: number, nz: number, k: number): number => { g.data(clamp(0.5 + fbm(x / 60, z / 60, 3, 91), 0, 1) * 255, 0, this.lampAt(x, y, z) * 255, 0); g.color([0, 0, shade[k]!], 0); const m = Math.hypot(nx, 1, nz); return g.vert(x, y, z, nx / m, 1 / m, nz / m, x, z); };
    for (const ei of edgesInRect(net, r)) {
      const e = net.edges[ei]!, R = ROADS[e.cls]; if (R.walk || e.elevated) continue;
      const S: number[] = [e.trimA]; for (let s = Math.ceil((e.trimA + 1) / 4) * 4; s < e.length - e.trimB - 1; s += 4) S.push(s); S.push(e.length - e.trimB);
      const open = (s: number): boolean => ![...e.bridges, ...e.tunnels].some((t) => s > t[0] - 11 && s < t[1] + 11);
      const inside = S.map((s, i) => i + 1 < S.length && (net.pointAt(ei, (s + S[i + 1]!) / 2, p), inRect(r, p.x, p.z)));
      for (const sd of [-1, 1]) { let prev: number[] | null = null; for (let i = 0; i < S.length; i++) {
        const s = S[i]!; if ((!inside[i] && !(i && inside[i - 1])) || !open(s)) { prev = null; continue; }
        net.pointAt(ei, s, p); const l = Math.hypot(p.tx, p.tz), ux = (-p.tz / l) * sd, uz = (p.tx / l) * sd;
        const row = SPAN.map((o, k) => { const x = p.x + ux * (R.half + o), z = p.z + uz * (R.half + o), edge = p.y + p.bank * sd * (R.half + Math.min(o, SHOULDER)), y = k === 0 ? edge - 0.015 : k === 1 ? edge - SHOULDER_DROP : k === 2 ? Math.min(edge - SHOULDER_DROP - 0.12, Math.max(th(x, z) + 0.02, edge - 1.3)) : Math.min(edge - 0.3, th(x, z) - 0.35); return lay(x, y, z, k > 1 ? ux * 0.35 : 0, k > 1 ? uz * 0.35 : 0, k); });
        if (prev && inside[i - 1]) for (let k = 0; k + 1 < row.length; k++) g.quadIdx(prev[k]!, prev[k + 1]!, row[k + 1]!, row[k]!); prev = row;
      } }
    }
    for (const n of net.nodes) { if (n.kind !== 'junction' || !inRect(r, n.x, n.z)) continue; for (const q of junctionShape(net, n.id).corners) if (!q.walk) { const c = q.curb; let prev: number[] | null = null; for (let k = 0; k < c.length / 2; k++) { const i = Math.min(k, c.length / 2 - 2), dx = c[i * 2 + 2]! - c[i * 2]!, dz = c[i * 2 + 3]! - c[i * 2 + 1]!, l = Math.hypot(dx, dz) || 1; let ux = dz / l, uz = -dx / l; const x0 = c[k * 2]!, z0 = c[k * 2 + 1]!; if ((x0 - n.x) * ux + (z0 - n.z) * uz < 0) { ux = -ux; uz = -uz; } const row = SPAN.map((o, j) => { const x = x0 + ux * o, z = z0 + uz * o; return lay(x, j === 0 ? n.y - 0.015 : j === 1 ? n.y - SHOULDER_DROP : j === 2 ? Math.min(n.y - 0.2, Math.max(th(x, z) + 0.02, n.y - 1.3)) : Math.min(n.y - 0.3, th(x, z) - 0.35), z, 0, 0, j); }); if (prev) for (let j = 0; j + 1 < row.length; j++) g.quadIdx(prev[j]!, prev[j + 1]!, row[j + 1]!, row[j]!); prev = row; } } }
  }
  private street(r: ChunkRect, s: Sink, col: ColliderList): void {
    const net = this.net, p = newPoint(), sh = newHit(), near = { edge: -1, s: 0, lat: 0, dist: 0, y: 0 };
    const covered = (x: number, z: number, y: number): boolean => net.nearest(x, z, NaN, 22, near, (e) => e.elevated) && near.dist < ROADS[net.edges[near.edge]!.cls].half + 3 && near.y > y + 2;
    const posts = this.lamps.filter((l) => l.x > r.x0 - 3 && l.x < r.x1 + 3 && l.z > r.z0 - 3 && l.z < r.z1 + 3);
    for (const l of this.lamps) if (inRect(r, l.x, l.z)) { s.add(l.kind, l.x, l.y, l.z, l.yaw, 1); if (l.kind === 'lamp') col.push(l.x, l.y + 3, l.z, 0.12, 3, 0.12, 0, CK.Prop); }
    for (const ei of edgesInRect(net, r)) {
      const e = net.edges[ei]!, R = ROADS[e.cls], rng = new Rng(e.id * 977 + 5); if (e.elevated) continue; const kindOf = hash2(e.id, 1, 83), street = kindOf < 0.24 ? 'jacaranda' : kindOf < 0.5 ? 'oak' : 'tree', stops = e.cls === 'avenue' || e.cls === 'coastal', stopSide = (q: number): number => (Math.floor((q - e.trimA + 112) / 340) & 1 ? 1 : -1);
      if (R.walk > 0) for (let q = e.trimA + 17.5, i = 0; q < e.length - e.trimB - 4; q += 8.5, i++) for (const sd of [-1, 1]) {
        const u = rng.next(), v = rng.next(); net.pointAt(ei, q, p); const lat = sd * (R.half + 1.05), x = p.x - p.tz * lat, z = p.z + p.tx * lat, h = Math.atan2(p.tx, p.tz) + (sd > 0 ? 0 : Math.PI), y = p.y + WALK_H; if (!inRect(r, x, z)) continue;
        if (posts.some((l) => Math.hypot(l.x - x, l.z - z) < 1.5)) continue; const d = districtAt(x, z); if (stops && Math.abs(((q - e.trimA - 58 + 170) % 340) - 170) < 5 && stopSide(q) === sd) continue; // sitio del paradero
        if (i % 2 === 0 && d !== 'harbor' && !covered(x, z, y)) { const palm = d === 'oceanfront', kind = palm ? 'palm' : street; if (palm || u < 0.86) { s.add(kind, x, y, z, v * 6.28, palm ? 0.85 + v * 0.4 : (kind === 'oak' ? 0.56 : 0.64) + v * 0.26); col.push(x, y + 1.5, z, 0.16, 1.5, 0.16, 0, CK.Tree); s.add('grate', x, y, z, h, 1); } }
        else if (i % 2 === 1) { const o = sd * (R.half + 0.9), X = p.x - p.tz * o, Z = p.z + p.tx * o; const k = u < 0.12 ? 'bin' : u < 0.18 ? 'hydrant' : u < 0.28 && d !== 'harbor' ? 'bench' : u < 0.42 ? 'sign' : u < 0.46 ? 'recycle' : u < 0.5 ? 'mailbox' : u < 0.62 ? (d === 'harbor' ? 'dumpster' : 'planter') : u < 0.66 ? 'cabinet' : u < 0.7 ? 'newsbox' : u < 0.79 ? 'meter' : u < 0.83 && e.cls === 'street' ? 'dumpster' : '';
          if (k === 'bench') s.add(k, X - p.tz * sd * 0.5, y, Z + p.tx * sd * 0.5, h, 1); else if (k === 'sign') s.add(k, X, y, Z, h, 1, [SPOT[e.cls]![Math.floor(v * SPOT[e.cls]!.length)]!, 0, 0]); else if (k === 'newsbox') s.add(k, X, y, Z, h, 1, CONTAINER[Math.floor(v * 5)]!.map((q) => q * 0.55) as unknown as C3); else if (k === 'dumpster') { const w = sd * (R.half + R.walk - 0.85); s.add(k, p.x - p.tz * w, y, p.z + p.tx * w, h, 1, v < 0.5 ? [0.05, 0.16, 0.1] : [0.07, 0.12, 0.2]); } else if (k) s.add(k, X, y, Z, h, 1); }
        // Coches aparcados junto al bordillo en calles anchas de un carril.
      }
      if (e.cls === 'mountain' || (e.cls === 'highway' && !e.elevated)) {
        for (let q = e.trimA + 30, k = 0; q < e.length - e.trimB - 20; q += 24, k++) { net.pointAt(ei, q, p); const a = Math.atan2(p.tx, p.tz); const x0 = p.x, z0 = p.z, y0 = p.y; if (!inRect(r, x0, z0)) continue; const nx = -p.tz, nz = p.tx; net.pointAt(ei, Math.min(q + 26, e.length), p); const dA = Math.atan2(Math.sin(Math.atan2(p.tx, p.tz) - a), Math.cos(Math.atan2(p.tx, p.tz) - a)); if (Math.abs(dA) > 0.3 && !e.tunnels.some((t) => q > t[0] - 20 && q < t[1] + 20)) { const sd = dA > 0 ? 1 : -1, o = sd * (R.half + 1.5); s.add('chevron', x0 + nx * o, y0 - 0.1, z0 + nz * o, a, 1, [dA > 0 ? 1 : 0, 0, 0]); } else if (e.cls === 'highway' && k % 12 === 6) { const o = R.half + 2.4; s.add('board', x0 + nx * o, y0, z0 + nz * o, a, 1); col.push(x0 + nx * o, y0 + 3, z0 + nz * o, 0.25, 3, 0.25, 0, CK.Prop); } }
      }
      // Flechas de curva sobre la acera exterior en las avenidas sinuosas de Brumal.
      if (R.walk && e.pts[2]! < NORTH) for (let q = e.trimA + 14; q < e.length - e.trimB - 14; q += 9) { net.pointAt(ei, Math.max(0, q - 16), p); const a0 = Math.atan2(p.tx, p.tz); net.pointAt(ei, Math.min(e.length, q + 16), p); const a1 = Math.atan2(p.tx, p.tz), dA = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)); if (Math.abs(dA) < 0.34) continue; net.pointAt(ei, q, p); const sd = dA > 0 ? 1 : -1, o = sd * (R.half + 0.55), x = p.x - p.tz * o, z = p.z + p.tx * o; if (inRect(r, x, z)) s.add('chevron', x, p.y + WALK_H, z, Math.atan2(p.tx, p.tz) + (dA > 0 ? -0.35 : 0.35), 1.1, [dA > 0 ? 1 : 0, 0, 0]); }
      if (e.cls === 'avenue' || e.cls === 'coastal') for (let q = e.trimA + 143; q < e.length - e.trimB - 30; q += 170) { net.pointAt(ei, q, p); const sd = rng.next() < 0.5 ? 1 : -1, o = sd * (R.half + R.walk - 0.7), x = p.x - p.tz * o, z = p.z + p.tx * o; const c = rng.pick(NEON); if (inRect(r, x, z) && !covered(x, z, p.y)) s.add('ad', x, p.y + WALK_H, z, Math.atan2(p.tx, p.tz), 1, c); }
      if (stops) for (let q = e.trimA + 58; q < e.length - e.trimB - 30; q += 340) { net.pointAt(ei, q, p); const sd = stopSide(q), o = sd * (R.half + 1.55), x = p.x - p.tz * o, z = p.z + p.tx * o; if (inRect(r, x, z) && !covered(x, z, p.y)) s.add('shelter', x, p.y + WALK_H, z, Math.atan2(p.tx, p.tz) + (sd > 0 ? 0 : Math.PI), 1); }
      if (!R.walk) for (let q = e.trimA + 70, k = 0; q < e.length - e.trimB - 40; q += 230, k++) for (const sd of [-1, 1]) { net.pointAt(ei, q + (sd > 0 ? 0 : 90), p); const o = sd * (R.half + 1.7), x = p.x - p.tz * o, z = p.z + p.tx * o, L = SPOT[e.cls]!; if (inRect(r, x, z) && !e.tunnels.some((t) => q > t[0] - 120 && q < t[1] + 30)) s.add('sign', x, net.ground(x, z, p.y, sh).y - 0.05, z, Math.atan2(p.tx, p.tz) + (sd > 0 ? 0 : Math.PI), 1.15, [L[(k + (sd > 0 ? 0 : 2)) % L.length]!, 0, 0]); }
    }
    // Cruces sin semáforo: PARE en calles menores y CEDA en avenidas.
    for (const n of net.nodes) if (!n.signal && n.kind === 'junction' && inRect(r, n.x, n.z)) { const arms = armsOf(net, n.id, null); if (arms.length > 2) for (const a of arms) { const e = net.edges[a.edge]!; if (e.elevated || !ROADS[e.cls].walk) continue; const o = a.half + 0.9, x = a.x + a.uz * o + a.ux * 1.2, z = a.z - a.ux * o + a.uz * 1.2; s.add('sign', x, n.y + WALK_H, z, Math.atan2(-a.ux, -a.uz), 1, [e.cls === 'avenue' || e.cls === 'coastal' ? SIGN.Yield : SIGN.Stop, 0, 0]); } }
    for (const n of net.nodes) if (n.signal && inRect(r, n.x, n.z)) {
      const arms = armsOf(net, n.id, null), a0 = arms[0]!.angle;
      for (const a of arms) { const rx = a.uz, rz = -a.ux, x = a.x + rx * (a.half + 0.8), z = a.z + rz * (a.half + 0.8); s.add('signal', x, n.y + WALK_H, z, Math.atan2(-a.ux, -a.uz), 1, [Math.round((a.angle - a0) / (Math.PI / 2)) & 1, ((n.id * 3.7) % 24) / 24, 0]); col.push(x, n.y + 3, z, 0.14, 3, 0.14, 0, CK.Prop); }
    }
  }
  /** Hileras de vid: tramos de 6 m que siguen el terreno, con cabeceros en las puntas. */
  private vineyard(r: ChunkRect, s: Sink): void {
    const th = (x: number, z: number): number => this.net.terrainHeight(x, z); this.vines.each(r.x0, r.z0, r.x1, r.z1, (x, z) => this.inLot(x, z, 3.2), (x, z, a, hue, end, v) => {
      const dx = Math.sin(a) * (SPAN / 2), dz = Math.cos(a) * (SPAN / 2), h0 = th(x - dx, z - dz), h1 = th(x + dx, z + dz), hm = th(x, z), k = (h1 - h0) / SPAN, y = (h0 + h1) / 4 + hm / 2; if (v > 0.994 && !end) return;
      s.add('vine', x, y, z, a, 1, vineColor(hue, clamp(0.5 + 0.75 * noise2(x / 17, z / 17, 87) + (v - 0.5) * 0.16, 0, 1)), [Math.sin(a) * k, Math.cos(a) * k], 0.94 + v * 0.16); if (end === 1 || end === 2) s.add('vinepost', x + dx * 1.06, h1, z + dz * 1.06, a + Math.PI, 1); if (end === -1 || end === 2) s.add('vinepost', x - dx * 1.06, h0, z - dz * 1.06, a, 1);
    });
  }
  private vegetation(r: ChunkRect, s: Sink, col: ColliderList, near: boolean): void {
    const vs = newVine(), net = this.net, g = 7.6, th = (x: number, z: number): number => net.terrainHeight(x, z);
    for (let j = Math.floor(r.z0 / g); j < r.z1 / g; j++) for (let i = Math.floor(r.x0 / g); i < r.x1 / g; i++) {
      const h1 = hash2(i, j, 1), x = (i + 0.15 + 0.7 * hash2(i, j, 2)) * g, z = (j + 0.15 + 0.7 * hash2(i, j, 3)) * g; if (!inRect(r, x, z)) continue;
      const y = th(x, z), park = parkness(x, z); if (y < 2.6 || (urbanness(x, z) > 0.5 && park < 0.4)) continue;
      const beach = shoreDist(x, z), d = districtAt(x, z); let dens = 0.34 + 0.75 * fbm(x / 170, z / 170, 3, 55); if (d === 'ridge') dens += 0.2; if (d === 'heights') dens -= 0.08; if (park > 0) dens = 0.42; if (y > 210) dens -= (y - 210) / 90; if (beach < 95) dens = z < NORTH ? 0.42 : 0.07;
      const wine = wineZone(x, z); if (wine > 0) { if (this.vines.at(x, z, vs) > 0.02 && this.vines.planted(x, z, vs) > 0.02) continue; dens *= 1 - 0.62 * wine; }
      if (h1 > dens) continue;
      const ny = 1 / Math.hypot((th(x + 2, z) - th(x - 2, z)) / 4, 1, (th(x, z + 2) - th(x, z - 2)) / 4); if (ny < 0.74) { if (near && h1 < dens * 0.25) { const q = 0.6 + hash2(i, j, 5) ** 2 * 2.4; s.add('rock', x, y - q * 0.42, z, h1 * 90, q); } continue; }
      if (net.clearance(x, z) < 3.4 || this.inLot(x, z, 2.5)) continue;
      const v = hash2(i, j, 4), yaw = v * 6.28;
      if (near && beach > 95 && hash2(i, j, 6) < (park > 0 ? 0.12 : 0.42)) { const a = hash2(i, j, 7) * 6.283, bx = x + Math.cos(a) * 2.6, bz = z + Math.sin(a) * 2.6; if (net.clearance(bx, bz) > 1.6 && !this.inLot(bx, bz, 1)) { if (hash2(i, j, 8) < 0.14 && d === 'ridge') s.add('rock', bx, th(bx, bz) - 0.25, bz, a, 0.35 + hash2(i, j, 5) * 0.5); else s.add(hash2(i, j, 12) < 0.4 ? 'flowers' : 'bush', bx, th(bx, bz) - 0.08, bz, a, 0.6 + hash2(i, j, 5) * 0.8); } }
      if (beach < 95 && z > NORTH) { s.add('palm', x, y - 0.15, z, yaw, 0.85 + v * 0.5); if (near) col.push(x, y + 1.5, z, 0.2, 1.7, 0.2, 0, CK.Tree); continue; }
      const pine = smoothstep(-760, -1050, z) * (1 - 0.9 * smoothstep(-3200, -3700, z)) + smoothstep(38, 90, y) + noise2(x / 120, z / 120, 9) * 0.35 - wine > 0.55;
      if (v < 0.16 && park === 0) { if (near) s.add('bush', x, y - 0.15, z, yaw, 0.8 + v * 4); continue; }
      const slim = !pine && noise2(x / 90, z / 90, 14) > 0.22; const kd = hash2(i, j, 15); s.add(pine ? 'pine' : slim ? 'poplar' : kd < (park > 0 ? 0.16 : 0.03) ? 'jacaranda' : kd < 0.42 ? 'oak' : 'tree', x, y - 0.2, z, yaw, (pine ? 0.75 : 0.7) + v * 0.6); if (near) col.push(x, y + 1.5, z, 0.24, 1.8, 0.24, 0, CK.Tree);
    }
    // Cipreses en fila a la vera del camino, por tramos.
    if (r.z1 < NORTH && wineZone((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2) > 0) { const p = newPoint(); for (const ei of edgesInRect(net, r)) { const e = net.edges[ei]!, R = ROADS[e.cls]; if (R.walk || e.elevated) continue; for (let q = e.trimA + 24, k = 0; q < e.length - e.trimB - 24; q += 13, k++) for (const sd of [-1, 1]) { if (hash2(ei, Math.floor(k / 9), 90 + sd) > 0.36 || k % 9 === 8) continue; net.pointAt(ei, q, p); const o = sd * (R.half + 5.2), x = p.x - p.tz * o, z = p.z + p.tx * o; if (!inRect(r, x, z) || wineZone(x, z) < 0.6 || net.clearance(x, z) < 3.6 || this.inLot(x, z, 2.5) || [...e.bridges, ...e.tunnels].some((t) => q > t[0] - 20 && q < t[1] + 20)) continue; const y = th(x, z), v = hash2(k, ei, 93); if (Math.abs(y - p.y) > 3) continue; s.add('cypress', x, y - 0.15, z, v * 6.28, 0.72 + v * 0.34); if (near) col.push(x, y + 1.5, z, 0.22, 1.8, 0.22, 0, CK.Tree); } } }
  }
  /** Representación residente de coste mínimo: relieve a 16 m, calzadas y volúmenes. */
  far(cx: number, cz: number): FarChunk {
    const net = this.net, r = chunkRect(net, cx, cz), g = new Geo(), n = 8, st = CHUNK / n, th = (x: number, z: number): number => net.terrainHeight(x, z);
    const low = (x: number, z: number): number => Math.min(th(x, z), th(x + 6, z), th(x - 6, z), th(x, z + 6), th(x, z - 6)) - 0.1; g.data(0, 0, 0, 0);
    /** El sombreador lejano calcula el color con la misma función que el cercano; el verde guarda la densidad de bosque. */
    const vs = newVine(), mark = (x: number, z: number, y: number, ny: number): void => { const vw = this.vines.planted(x, z, vs), forest = clamp(0.5 + fbm(x / 170, z / 170, 3, 55) * 1.4, 0, 1) * smoothstep(0.7, 0.86, ny) * smoothstep(3, 9, y) * (1 - smoothstep(210, 280, y)) * (1 - 0.75 * wineZone(x, z)); g.data(4, clamp(0.5 + fbm(x / 60, z / 60, 3, 91), 0, 1) * 255, vs.hue * 255, smoothstep(5.2, 3, y) * smoothstep(120, 60, shoreDist(x, z)) * 255); g.color([this.paved(x, z), forest, vw]); };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = r.x0 + i * st, z = r.z0 + j * st, y = low(x, z), gx = (th(x + 8, z) - th(x - 8, z)) / 16, gz = (th(x, z + 8) - th(x, z - 8)) / 16, m = Math.hypot(gx, 1, gz); mark(x, z, y, 1 / m); g.vert(x, y, z, -gx / m, 1 / m, -gz / m, vs.u, vs.v); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; g.tri(a, a + n + 1, a + 1); g.tri(a + 1, a + n + 1, a + n + 2); }
    for (const [f, nx, nz] of [[(k: number): [number, number] => [k, 0], 0, -1], [(k: number): [number, number] => [k, n], 0, 1], [(k: number): [number, number] => [0, k], -1, 0], [(k: number): [number, number] => [n, k], 1, 0]] as const) for (let k = 0; k < n; k++) { const [a, b] = f(k), [c, d] = f(k + 1), x0 = r.x0 + a * st, z0 = r.z0 + b * st, x1 = r.x0 + c * st, z1 = r.z0 + d * st, y0 = low(x0, z0), y1 = low(x1, z1); mark(x0, z0, y0, 1); g.quad([x0, y0, z0], [x1, y1, z1], [x1, y1 - 14, z1], [x0, y0 - 14, z0], [nx, 0.3, nz]); }
    // Altura de esta misma malla simplificada: el talud lejano baja exactamente hasta ella y la vía no queda en el aire.
    const mesh = (x: number, z: number): number => { const fx = (x - r.x0) / st, fz = (z - r.z0) / st, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, H = (a: number, b: number): number => low(r.x0 + a * st, r.z0 + b * st), a = H(i, j), b = H(i + 1, j), c = H(i, j + 1), d = H(i + 1, j + 1); return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
    const p = newPoint(), slope = (A: readonly [number, number, number], B: readonly [number, number, number], ux: number, uz: number): void => { const out = 11, C = [B[0] + ux * out, 0, B[2] + uz * out] as [number, number, number], D = [A[0] + ux * out, 0, A[2] + uz * out] as [number, number, number]; C[1] = Math.min(B[1] - 0.1, mesh(C[0], C[2]) - 0.4); D[1] = Math.min(A[1] - 0.1, mesh(D[0], D[2]) - 0.4); mark(A[0], A[2], A[1], 0.95); g.quad([A[0], A[1] - 0.04, A[2]], [B[0], B[1] - 0.04, B[2]], C, D, [ux * 0.3, 0.95, uz * 0.3]); };
    for (const ei of edgesInRect(net, r)) { const e = net.edges[ei]!, R = ROADS[e.cls], w = R.half + R.walk * 0.6, stp = 18; let prev: [readonly [number, number, number], readonly [number, number, number]] | null = null; g.data(3, 0, 0, 0); g.color(e.elevated ? [0.36, 0.36, 0.36] : [0.17, 0.17, 0.175]);
      for (let s = 0; s <= e.length + stp; s += stp) { const q = Math.min(s, e.length); net.pointAt(ei, q, p); const tun = e.tunnels.some((t) => q > t[0] && q < t[1]), L = [p.x + p.tz * w, p.y + 0.12, p.z - p.tx * w] as const, M = [p.x - p.tz * w, p.y + 0.12, p.z + p.tx * w] as const; if (prev && !tun && inRect(r, (prev[0][0] + M[0]) / 2, (prev[0][2] + M[2]) / 2)) { g.quad(prev[0], prev[1], M, L, [0, 1, 0]); if (e.elevated) for (const [A, B, o] of [[prev[0], L, 1], [prev[1], M, -1]] as const) g.quad([A[0], A[1] + 0.9, A[2]], [B[0], B[1] + 0.9, B[2]], [B[0], B[1] - 1.4, B[2]], [A[0], A[1] - 1.4, A[2]], [p.tz * o, 0, -p.tx * o]); else if (!e.bridges.some((t) => q > t[0] && q - stp < t[1])) { slope(prev[0], L, p.tz, -p.tx); slope(prev[1], M, -p.tz, p.tx); g.data(3, 0, 0, 0); g.color([0.17, 0.17, 0.175]); } } prev = tun ? null : [L, M]; } }
    const buildVert = g.n, buildIndex = g.ni; for (const l of this.lotsIn(r)) buildFar(l, g);
    return { geo: g.finish()!, buildVert, buildIndex };
  }
}
