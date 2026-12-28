import { newHit, type RoadNetwork } from '@/world/roads/RoadNetwork';
import { CK } from '@/world/roads/roadMesh';
import type { NearChunk } from '@/world/streaming/buildChunk';
const KIND = ['edificio', 'barrera', 'riel', 'árbol', 'objeto'], TREES = ['tree', 'palm', 'poplar', 'pine'];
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
    if (props(['container'], x, z, 0.3)) continue;
    let n = 0, miss = 0; const s = Math.sin(a), o = Math.cos(a), thin = Math.min(hx, hz) < 0.4;
    const probe = (u: number, v: number): void => { const px = x + u * o + v * s, pz = z - u * s + v * o, g = thin ? y : net.ground(px, pz, y, hit).y + 0.6; if (g < y - hy || g > y + hy || inside(px, g, pz, i)) return; n++; if (!drawn(px, g, pz)) miss++; };
    for (let u = -hx; u <= hx + 0.01 && !thin; u += Math.max(0.5, hx / 12)) { probe(u, -hz); probe(u, hz); } for (let v = -hz * 0.9; v <= hz * 0.9 + 0.01; v += Math.max(0.4, hz / 12)) { if (thin) probe(0, v); else { probe(-hx, v); probe(hx, v); } }
    if (n && miss / n > 0.12) bad.push({ kind: KIND[kind]!, x, y, z, share: miss / n, hx, hz });
  }
  return { total, bad };
}
