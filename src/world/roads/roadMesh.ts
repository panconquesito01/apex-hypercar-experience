import { clamp } from '@/shared/random';
import { CHUNK, ROADS, type RoadClass } from '../types';
import { Frame, Geo, box, type V3 } from '../streaming/Geo';
import { junctionShape } from './junctions';
import { newPoint, WALK_H, type RoadNetwork, type RoadPoint } from './RoadNetwork';

/** Tipos de superficie que interpreta el shader de calles (data.x). */
export const RT = { Road: 0, Junction: 1, Walk: 2, Concrete: 3, Tunnel: 4, Metal: 5, Lot: 6, Glow: 7, Reflector: 8 } as const;
export const CLASS_INDEX: Record<RoadClass, number> = { highway: 0, avenue: 1, street: 2, ramp: 3, mountain: 4, coastal: 5, alley: 6 };
/** x,y,z,hx,hy,hz,yaw,tipo */
export type ColliderList = number[];
export const CK = { Building: 0, Barrier: 1, Rail: 2, Tree: 3, Prop: 4 } as const;
export interface ChunkRect { x0: number; z0: number; x1: number; z1: number }
export const inRect = (r: ChunkRect, x: number, z: number): boolean => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1;
export const chunkRect = (net: RoadNetwork, cx: number, cz: number): ChunkRect => ({ x0: net.world.minX + cx * CHUNK, z0: net.world.minZ + cz * CHUNK, x1: net.world.minX + (cx + 1) * CHUNK, z1: net.world.minZ + (cz + 1) * CHUNK });

export function edgesInRect(net: RoadNetwork, r: ChunkRect): number[] {
  const out: number[] = [];
  for (const e of net.edges) { const p = net.points(e.id); for (let k = 0; k < p.length; k += 4) if (p[k]! > r.x0 - 8 && p[k]! < r.x1 + 8 && p[k + 2]! > r.z0 - 8 && p[k + 2]! < r.z1 + 8) { out.push(e.id); break; } }
  return out;
}

export function buildRoads(net: RoadNetwork, r: ChunkRect, g: Geo, col: ColliderList, lampAt: (x: number, y: number, z: number) => number): void {
  const P = newPoint(), Q = newPoint();
  const at = (p: RoadPoint, lat: number, h = 0): V3 => { const l = Math.hypot(p.tx, p.tz); return [p.x - (p.tz / l) * lat, p.y + p.bank * lat + h, p.z + (p.tx / l) * lat]; };
  const up = (p: RoadPoint): V3 => { const l = Math.hypot(p.tx, p.tz), nx = -p.tx * p.ty / l + (p.tz / l) * p.bank, nz = -p.tz * p.ty / l - (p.tx / l) * p.bank, m = Math.hypot(nx, 1, nz); return [nx / m, 1 / m, nz / m]; };
  const sideN = (p: RoadPoint, s: number): V3 => { const l = Math.hypot(p.tx, p.tz); return [(-p.tz / l) * s, 0, (p.tx / l) * s]; };
  for (const ei of edgesInRect(net, r)) {
    const e = net.edges[ei]!, R = ROADS[e.cls], ci = CLASS_INDEX[e.cls], len = e.length;
    const S = [e.trimA]; for (let k = 1; k * e.step < len; k++) { const s = k * e.step; if (s > e.trimA + 1 && s < len - e.trimB - 1) S.push(s); } S.push(len - e.trimB);
    const jA = net.nodes[e.a]!, jB = net.nodes[e.b]!, stopA = jA.kind === 'junction' && jA.edges.length > 2 && R.walk > 0, stopB = jB.kind === 'junction' && jB.edges.length > 2 && R.walk > 0;
    const inTun = (s: number): boolean => e.tunnels.some((t) => s > t[0] - 10 && s < t[1] + 10);
    const lats = R.half > 8 ? [-1, -0.62, -0.25, 0.25, 0.62, 1] : [-1, -0.4, 0.4, 1];
    for (let i = 0; i + 1 < S.length; i++) {
      const s0 = S[i]!, s1 = S[i + 1]!; net.pointAt(ei, (s0 + s1) / 2, P); if (!inRect(r, P.x, P.z)) continue;
      const mx = P.x, mz = P.z, my = P.y, mh = Math.atan2(P.tx, P.tz), hl = (s1 - s0) / 2, mb = P.bank;
      net.pointAt(ei, s0, P); net.pointAt(ei, s1, Q);
      const tun = inTun((s0 + s1) / 2), ind = tun ? 255 : 0, n0 = up(P), n1 = up(Q);
      const tl = (s: number): number => { const f = ((s + 3) % 12) - 6; return tun ? 0.72 + 0.28 * Math.exp(-(f * f) / 5) : 0; };
      const jd = (s: number): number => clamp(Math.min(stopA ? s - e.trimA : 99, stopB ? len - e.trimB - s : 99) / 32, 0, 1);
      g.lamp = null; let prev = -1;
      lats.forEach((f) => {
        const a = at(P, f * R.half), b = at(Q, f * R.half);
        g.data(RT.Road, ci, tun ? tl(s0) * 255 : Math.min(255, lampAt(...a) * 255), ind); g.r = jd(s0) * 255; g.g = s0 + s1 > len ? 255 : 0; const v = g.vert(...a, ...n0, f * R.half, s0);
        g.data(RT.Road, ci, tun ? tl(s1) * 255 : Math.min(255, lampAt(...b) * 255), ind); g.r = jd(s1) * 255; g.vert(...b, ...n1, f * R.half, s1);
        if (prev >= 0) g.quadIdx(prev, v, v + 1, prev + 1); prev = v;
      });
      g.lamp = tun ? null : lampAt; g.color([1, 1, 1]);
      const strip = (l0: number, h0: number, l1: number, h1: number, type: number, n?: V3): void => {
        const sg = Math.sign(l1 - l0) || 1; g.data(type, ci, tun ? 190 : 0, ind);
        const N = n ?? up(P); void sg; g.quad(at(P, l0, h0), at(Q, l0, h0), at(Q, l1, h1), at(P, l1, h1), N, s0, s1, l0 + h0, l1 + h1);
      };
      if (R.walk > 0 && !tun) for (const sd of [-1, 1]) {
        strip(sd * R.half, -0.05, sd * R.half, WALK_H, RT.Concrete, sideN(P, -sd));
        strip(sd * R.half, WALK_H, sd * (R.half + 0.35), WALK_H, RT.Concrete);
        strip(sd * (R.half + 0.35), WALK_H, sd * (R.half + R.walk), WALK_H, RT.Walk);
        strip(sd * (R.half + R.walk), WALK_H, sd * (R.half + R.walk), -1.4, RT.Concrete, sideN(P, sd));
      }
      const tY = net.terrainHeight(mx, mz), bridge = !e.elevated && e.bridges.some((b) => s0 > b[0] - 14 && s1 < b[1] + 14), deck = e.elevated || bridge;
      const collide = (lat: number, hy: number, hx: number, kind: number, base = 0): void => { const c = Math.cos(mh), s = Math.sin(mh); col.push(mx - c * lat, my + mb * lat + base + hy, mz + s * lat, hx, hy, hl + 0.15, mh, kind); };
      const open = (sd: number): boolean => { const o = R.half + 1.1, c = Math.cos(mh), s = Math.sin(mh); for (const q of [-0.8, 0, 0.8]) { const x = mx - c * o * sd + s * hl * q, z = mz + s * o * sd + c * hl * q; if (net.clearance(x, z, ei, my) < 0 || net.inJunction(x, z) >= 0) return true; } return false; };
      if (deck) {
        const low = my - tY < 5.5, drop = low ? my - tY + 1 : 1.25;
        for (const sd of [-1, 1]) {
          const h = R.half;
          if (!open(sd)) { strip(sd * h, 0, sd * h, 0.95, RT.Concrete, sideN(P, -sd)); strip(sd * h, 0.95, sd * (h + 0.35), 0.95, RT.Concrete); strip(sd * (h + 0.35), 0.95, sd * (h + 0.35), -drop, RT.Concrete, sideN(P, sd)); collide(sd * (h + 0.18), 0.9, 0.2, CK.Barrier, -0.3); }
          else strip(sd * h, 0, sd * h, -drop, RT.Concrete, sideN(P, sd));
        }
        if (!low) {
          strip(-R.half, -1.25, R.half, -1.25, RT.Concrete, [0, -1, 0]);
          if (Math.floor((s0 + 3) / 36) !== Math.floor((s1 + 3) / 36) && net.clearance(mx, mz, ei) > 1.5) {
            const f = new Frame(mx, 0, mz, mh), hgt = my - 1.25 - tY + 2, w = R.half > 8 ? 9 : 3.4; g.data(RT.Concrete, ci, 0, 0);
            box(g, f, 0, my - 2.6, 0, R.half * 1.7, 1.35, 2.2, 47); for (const o of R.half > 8 ? [-w / 2, w / 2] : [0]) { box(g, f, o, tY - 2, 0, 1.7, hgt, 1.7, 15); col.push(mx + Math.cos(mh) * o, tY + hgt / 2 - 1, mz - Math.sin(mh) * o, 0.85, hgt / 2, 0.85, mh, CK.Building); }
          }
        }
      }
      if (e.cls === 'highway') {
        const merge = (jA.kind === 'merge' && s0 < 46) || (jB.kind === 'merge' && len - s1 < 46), junc = (jA.kind !== 'merge' && s0 < e.trimA + 26) || (jB.kind !== 'merge' && len - s1 < e.trimB + 26);
        if (!merge && !junc) { strip(-0.42, 0, -0.16, 0.85, RT.Concrete, sideN(P, -1)); strip(0.42, 0, 0.16, 0.85, RT.Concrete, sideN(P, 1)); strip(-0.16, 0.85, 0.16, 0.85, RT.Concrete); collide(0, 0.5, 0.3, CK.Barrier); }
      }
      if (!deck && !tun && R.walk === 0) for (const sd of [-1, 1]) {
        const c = Math.cos(mh), s = Math.sin(mh), o = R.half + 9, dy = net.terrainHeight(mx - c * o * sd, mz + s * o * sd) - my;
        if ((e.cls === 'highway' || dy < -0.7) && s0 > e.trimA + 8 && len - s1 > e.trimB + 8 && dy < 3 && !open(sd)) {
          const l = sd * (R.half + 0.55); strip(l, 0.42, l, 0.78, RT.Metal, sideN(P, -sd)); strip(l + sd * 0.09, 0.78, l + sd * 0.09, 0.42, RT.Metal, sideN(P, sd)); strip(l, 0.78, l + sd * 0.09, 0.78, RT.Metal);
          const f = new Frame(mx - c * (l + sd * 0.12), my, mz + s * (l + sd * 0.12), mh); g.data(RT.Metal, ci, 0, 0); box(g, f, 0, -0.7, 0, 0.1, 1.45, 0.14, 31); g.data(RT.Reflector, ci, 0, 0); box(g, f, -sd * -0.14, 0.52, 0, 0.03, 0.1, 0.1, 3);
          collide(l + sd * 0.1, 0.6, 0.16, CK.Rail);
        }
      }
      if (tun) {
        const w = R.half + 1.4, H = 5.4;
        for (const sd of [-1, 1]) { strip(sd * R.half, 0, sd * R.half, 0.3, RT.Concrete, sideN(P, -sd)); strip(sd * R.half, 0.3, sd * w, 0.3, RT.Concrete); strip(sd * w, 0.3, sd * w, H - 1, RT.Tunnel, sideN(P, -sd)); strip(sd * w, H - 1, sd * (w - 2), H + 1, RT.Tunnel, [-sideN(P, sd)[0] * 0.7, -0.7, -sideN(P, sd)[2] * 0.7]); strip(sd * (w - 2), H + 1, 0, H + 1.5, RT.Tunnel, [0, -1, 0]); collide(sd * (w + 0.2), 2.2, 0.3, CK.Barrier); }
        if (Math.floor(s0 / 12) !== Math.floor(s1 / 12)) for (const o of R.half > 8 ? [-R.half * 0.5, R.half * 0.5] : [0]) { g.data(RT.Glow, ci, 255, 255); box(g, new Frame(mx, my, mz, mh), o, H + 0.95, 0, 0.5, 0.14, 3.2, 47); }
      }
      // Bocas de túnel.
      for (const t of e.tunnels) for (const [m, dir] of [[t[0] - 10, -1], [t[1] + 10, 1]] as const) if (m >= s0 && m < s1) {
        net.pointAt(ei, m, P); const f = new Frame(P.x, P.y, P.z, Math.atan2(P.tx, P.tz)), w = R.half + 1.4; g.data(RT.Concrete, ci, 0, 0);
        for (const sd of [-1, 1]) { box(g, f, sd * (w + 7), -2, -dir * 0.8, 14, 14, 1.6); col.push(...f.p(sd * (w + 7), 5, -dir * 0.8), 7, 7, 0.8, f.a, CK.Building); } box(g, f, 0, 6.6, -dir * 0.8, w * 2, 5.4, 1.6, 63); box(g, f, 0, 12, -dir * 0.8, w * 2 + 30, 0.8, 2.2);
      }
    }
  }
  // Cruces.
  g.lamp = lampAt;
  for (const n of net.nodes) {
    if (n.kind !== 'junction' || !inRect(r, n.x, n.z)) continue;
    const sh = junctionShape(net, n.id), y = n.y; g.color([1, 1, 1]); g.data(RT.Junction, 0, 0, 0);
    const c = g.vert(n.x, y, n.z, 0, 1, 0, n.x, n.z), m = sh.poly.length / 2, s = g.n; for (let k = 0; k < m; k++) g.vert(sh.poly[k * 2]!, y, sh.poly[k * 2 + 1]!, 0, 1, 0, sh.poly[k * 2]!, sh.poly[k * 2 + 1]!);
    for (let k = 0; k < m; k++) g.tri(c, s + k, s + ((k + 1) % m));
    for (const q of sh.corners) {
      const cu = q.curb, ou = q.outer;
      for (let k = 0; k + 1 < cu.length / 2; k++) {
        const a: V3 = [cu[k * 2]!, y, cu[k * 2 + 1]!], b: V3 = [cu[k * 2 + 2]!, y, cu[k * 2 + 3]!], A: V3 = [ou[k * 2]!, y + WALK_H, ou[k * 2 + 1]!], B: V3 = [ou[k * 2 + 2]!, y + WALK_H, ou[k * 2 + 3]!], h = (v: V3, o: number): V3 => [v[0], y + o, v[2]];
        const nx = n.x - (a[0] + b[0]) / 2, nz = n.z - (a[2] + b[2]) / 2, l = Math.hypot(nx, nz) || 1;
        if (q.walk) { g.data(RT.Concrete, 0, 0, 0); g.quad(h(a, -0.05), h(b, -0.05), h(b, WALK_H), h(a, WALK_H), [nx / l, 0, nz / l]); g.data(RT.Walk, 0, 0, 0); g.quad(h(a, WALK_H), h(b, WALK_H), B, A, [0, 1, 0], a[0], b[0], a[2], b[2]); g.data(RT.Concrete, 0, 0, 0); g.quad(A, B, h(B, -1.4), h(A, -1.4), [-nx / l, 0, -nz / l]); }
        else { g.data(RT.Concrete, 0, 0, 0); g.quad(a, b, h(b, -1.2), h(a, -1.2), [-nx / l, 0, -nz / l]); }
      }
    }
  }
}
