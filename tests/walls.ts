import { SOLID, planWalls, wallOn } from '@/gameplay/races/gates';
import { armsOf } from '@/world/roads/junctions';
import type { Path } from '@/world/roads/RoadGraph';
import { newPoint } from '@/world/roads/RoadNetwork';
import { ROADS } from '@/world/types';
import { newHit, type RoadNetwork } from '@/world/roads/RoadNetwork';
import { CK } from '@/world/roads/roadMesh';
import type { NearChunk } from '@/world/streaming/buildChunk';
const KIND = ['edificio', 'barrera', 'riel', 'árbol', 'objeto'], TREES = ['tree', 'palm', 'poplar', 'pine', 'oak', 'jacaranda', 'cypress'];
export interface Ghost { kind: string; x: number; y: number; z: number; share: number; hx: number; hz: number }
/** Compara cada colisión del sector con lo que se dibuja a la altura del auto y devuelve las que no se ven. */
export function ghosts(net: RoadNetwork, c: NearChunk): { total: number; bad: Ghost[] } {
  const bad: Ghost[] = [], hit = newHit(), cell = 4, map = new Map<number, number[]>(), T: number[][] = [], key = (x: number, z: number): number => Math.floor((x + 9000) / cell) * 8192 + Math.floor((z + 9000) / cell); let total = 0;
  for (const g of [c.road, c.building]) if (g) for (let i = 0; i < g.index.length; i += 3) {
    const v = [0, 1, 2].flatMap((k) => { const q = g.index[i + k]! * 3; return [g.position[q]!, g.position[q + 1]!, g.position[q + 2]!]; }), y0 = Math.min(v[1]!, v[4]!, v[7]!), y1 = Math.max(v[1]!, v[4]!, v[7]!); if (y1 - y0 < 0.2) continue; const id = T.push(v) - 1;
    for (let x = Math.min(v[0]!, v[3]!, v[6]!) - 1; x < Math.max(v[0]!, v[3]!, v[6]!) + 1 + cell; x += cell) for (let z = Math.min(v[2]!, v[5]!, v[8]!) - 1; z < Math.max(v[2]!, v[5]!, v[8]!) + 1 + cell; z += cell) { const k = key(x, z); (map.get(k) ?? map.set(k, []).get(k)!).push(id); }
  }
  const drawn = (x: number, y: number, z: number): boolean => { for (const id of map.get(key(x, z)) ?? []) { const v = T[id]!, s: number[] = []; for (let a = 0; a < 3; a++) { const p = a * 3, q = ((a + 1) % 3) * 3, d = v[q + 1]! - v[p + 1]!, t = (y - v[p + 1]!) / d; if (Math.abs(d) > 1e-6 && t >= 0 && t <= 1) s.push(v[p]! + (v[q]! - v[p]!) * t, v[p + 2]! + (v[q + 2]! - v[p + 2]!) * t); } if (s.length < 4) continue; const dx = s[2]! - s[0]!, dz = s[3]! - s[1]!, t = Math.max(0, Math.min(1, ((x - s[0]!) * dx + (z - s[1]!) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - s[0]! - dx * t, z - s[1]! - dz * t) < 0.75) return true; } return false; };
  const props = (names: string[], x: number, z: number, r: number): boolean => names.some((n) => { const m = c.props[n]?.matrix; if (!m) return false; for (let i = 0; i < m.length; i += 16) if (Math.abs(m[i + 12]! - x) < r && Math.abs(m[i + 14]! - z) < r) return true; return false; });
  /** Dentro de otra colisión más grande: nadie llega a tocarla. */
  const inside = (x: number, y: number, z: number, self: number): boolean => { const d = c.colliders; for (let j = 0; j < d.length; j += 8) { if (j === self || d[j + 7]! !== CK.Building) continue; const dx = x - d[j]!, dz = z - d[j + 2]!, s = Math.sin(d[j + 6]!), o = Math.cos(d[j + 6]!); if (Math.abs(dx * o - dz * s) < d[j + 3]! - 0.05 && Math.abs(dx * s + dz * o) < d[j + 5]! - 0.05 && Math.abs(y - d[j + 1]!) < d[j + 4]!) return true; } return false; };
  for (let i = 0; i < c.colliders.length; i += 8) {
    const [x, y, z, hx, hy, hz, a, kind] = c.colliders.subarray(i, i + 8) as unknown as [number, number, number, number, number, number, number, number]; if (kind === CK.Prop) continue; total++;
    if (kind === CK.Tree) { if (!props(TREES, x, z, 0.05)) bad.push({ kind: KIND[kind]!, x, y, z, share: 1, hx, hz }); continue; }
    if (props(['container', 'parked'], x, z, 0.3)) continue;
    let n = 0, miss = 0; const s = Math.sin(a), o = Math.cos(a), thin = Math.min(hx, hz) < 0.4;
    const probe = (u: number, v: number): void => { const px = x + u * o + v * s, pz = z - u * s + v * o, g = thin ? y : net.ground(px, pz, y, hit).y + 0.6; if (g < y - hy || g > y + hy || inside(px, g, pz, i)) return; n++; /* un riel en cuesta sube o baja a lo largo de su caja: vale verlo a cualquier altura dentro de ella */ if (!(thin ? [0, 0.2, -0.2, 0.4, -0.4] : [0]).some((o) => drawn(px, g + o, pz))) miss++; };
    for (let u = -hx; u <= hx + 0.01 && !thin; u += Math.max(0.5, hx / 12)) { probe(u, -hz); probe(u, hz); } for (let v = -hz * 0.9; v <= hz * 0.9 + 0.01; v += Math.max(0.4, hz / 12)) { if (thin) probe(0, v); else { probe(-hx, v); probe(hx, v); } }
    if (n && miss / n > 0.12) bad.push({ kind: KIND[kind]!, x, y, z, share: miss / n, hx, hz });
  }
  return { total, bad };
}

/** Inunda cada cruce de la ruta en celdas de 0.5 m y devuelve los desvíos a los que se llega sin atravesar un muro ni un edificio. */
export function escapes(net: RoadNetwork, path: Path, pavedOnly: boolean): string[] {
  const all = planWalls(net, path), out: string[] = [], near = { edge: -1, s: 0, lat: 0, dist: 0, y: 0 }, pt = newPoint(), C = 0.5, R = 75, N = Math.ceil((2 * R) / C), done = new Set<string>();
  for (const at of new Set(all.filter((w) => w.side).map((w) => w.at))) {
    const own = all.filter((w) => w.at === at && w.side), node = own[0]!.node, n = net.nodes[node]!, block = new Uint8Array(N * N), used = new Set(path.legs.map((l) => l.edge)), key = `${node}/${own.map((w) => w.side)}`; if (done.has(key)) continue; done.add(key);
    const cell = (x: number, z: number): number => { const i = Math.floor((x - n.x + R) / C), j = Math.floor((z - n.z + R) / C); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
    for (const w of all) { if (!wallOn(w, at, path.n, path.closed) || !w.side) continue; const s = w.pts; for (let k = 3; k < s.length; k += 3) { const L = Math.hypot(s[k]! - s[k - 3]!, s[k + 2]! - s[k - 1]!), m = Math.ceil(L / 0.2); for (let q = 0; q <= m; q++) for (const [ox, oz] of [[0, 0], [0.3, 0], [0, 0.3], [-0.3, 0], [0, -0.3]] as const) { const c = cell(s[k - 3]! + ((s[k]! - s[k - 3]!) * q) / m + ox, s[k - 1]! + ((s[k + 2]! - s[k - 1]!) * q) / m + oz); if (c >= 0) block[c] = 1; } } }
    for (const l of net.world.lots) { if (Math.hypot(l.x - n.x, l.z - n.z) > R + 60 || !SOLID.has(l.kind)) continue; const c = Math.cos(l.a), s = Math.sin(l.a), r = Math.hypot(l.w, l.d) / 2; for (let x = l.x - r; x < l.x + r; x += C) for (let z = l.z - r; z < l.z + r; z += C) { const u = x - l.x, v = z - l.z, k = l.kind === 'tank' ? 0.4 : 0.49; if (Math.abs(u * c - v * s) < l.w * k && Math.abs(u * s + v * c) < l.d * k) { const i = cell(x, z); if (i >= 0) block[i] = 1; } } }
    const paved = (x: number, z: number): boolean => net.nearest(x, z, NaN, 24, near, (e) => !e.elevated && near.dist >= 0) && near.dist < ROADS[net.edges[near.edge]!.cls].half + ROADS[net.edges[near.edge]!.cls].walk || Math.hypot(x - n.x, z - n.z) < 22;
    const st = [cell(path.x[at]!, path.z[at]!)]; if (block[st[0]!]) { out.push(`cruce ${node}: arranque tapado`); continue; } block[st[0]!] = 2;
    while (st.length) { const c = st.pop()!, i = c % N, j = (c - i) / N; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) { if (a < 0 || b < 0 || a >= N || b >= N) continue; const q = b * N + a; if (block[q] || (pavedOnly && !paved(n.x - R + (a + 0.5) * C, n.z - R + (b + 0.5) * C))) continue; block[q] = 2; st.push(q); } }
    for (const a of armsOf(net, node, null)) { if (used.has(a.edge)) continue; const e = net.edges[a.edge]!, s = Math.min(45, e.length * 0.45); net.pointAt(a.edge, a.atA ? s : e.length - s, pt); const c = cell(pt.x, pt.z); if (c >= 0 && block[c] === 2) out.push(`cruce ${node} (${n.x.toFixed(0)},${n.z.toFixed(0)}) hacia calle ${a.edge}`); }
  }
  return out;
}
