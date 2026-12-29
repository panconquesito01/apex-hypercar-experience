import { ROADS } from '../types';
import { newPoint, type RoadNetwork } from '../roads/RoadNetwork';
export interface Issue { check: string; severity: 'error' | 'warn'; detail: string }
export function validateWorld(net: RoadNetwork): Issue[] {
  const out: Issue[] = [], add = (check: string, severity: Issue['severity'], detail: string): void => { out.push({ check, severity, detail }); };
  const seen = new Set<number>([0]), q = [0];
  while (q.length) for (const ei of net.nodes[q.pop()!]!.edges) { const e = net.edges[ei]!; for (const n of [e.a, e.b]) if (!seen.has(n)) { seen.add(n); q.push(n); } }
  if (seen.size !== net.nodes.length) add('conectividad', 'error', `${net.nodes.length - seen.size} nodos aislados`);
  const p = newPoint(), box = net.edges.map((e) => { const q = net.points(e.id); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let k = 0; k < q.length; k += 4) { a = Math.min(a, q[k]!); b = Math.max(b, q[k]!); c = Math.min(c, q[k + 2]!); d = Math.max(d, q[k + 2]!); } return [a - 30, b + 30, c - 30, d + 30] as const; });
  for (const e of net.edges) {
    const pts = net.points(e.id), max = ROADS[e.cls].maxSlope * 1.25;
    if (e.length - e.trimA - e.trimB < 12) add('cruce imposible', 'error', `${e.name} #${e.id} longitud útil ${(e.length - e.trimA - e.trimB).toFixed(1)} m`);
    let worst = 0, minR = 1e9; for (let k = 0; k + 1 < pts.length / 4; k++) { worst = Math.max(worst, Math.abs(pts[k * 4 + 5]! - pts[k * 4 + 1]!) / e.step); if (k) { const a = Math.atan2(pts[k * 4 + 2]! - pts[k * 4 - 2]!, pts[k * 4]! - pts[k * 4 - 4]!), b = Math.atan2(pts[k * 4 + 6]! - pts[k * 4 + 2]!, pts[k * 4 + 4]! - pts[k * 4]!); const d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); if (d > 1e-4) minR = Math.min(minR, e.step / d); } }
    if (worst > max) add('pendiente', worst > max * 1.6 ? 'error' : 'warn', `${e.name} #${e.id} ${(worst * 100).toFixed(1)}%`);
    if (minR < ROADS[e.cls].half) add('radio', 'error', `${e.name} #${e.id} radio ${minR.toFixed(1)} m`);
    for (const [nd, k] of [[e.a, 0], [e.b, pts.length / 4 - 1]] as const) if (Math.abs(net.nodes[nd]!.y - pts[k * 4 + 1]!) > 0.12) add('hueco vertical', 'error', `${e.name} #${e.id} nodo ${nd} ${(net.nodes[nd]!.y - pts[k * 4 + 1]!).toFixed(2)} m`);
    const inT = (s: number): boolean => e.tunnels.some((t) => s > t[0] - 12 && s < t[1] + 12);
    let poke = 0, pokeS = 0, hits = 0; const crossed = new Map<number, number>();
    for (let s = e.trimA + 1; s < e.length - e.trimB; s += 5) {
      net.pointAt(e.id, s, p);
      if (!inT(s)) for (const l of [-0.95, -0.5, 0, 0.5, 0.95]) { const o = l * ROADS[e.cls].half, y = p.y + p.bank * o; if (net.terrainHeight(p.x - p.tz * o, p.z + p.tx * o) > y - 0.02) { poke++; pokeS = s; } }
      for (const o of net.edges) if (o.id > e.id && o.a !== e.a && o.b !== e.a && o.a !== e.b && o.b !== e.b && p.x > box[o.id]![0] && p.x < box[o.id]![1] && p.z > box[o.id]![2] && p.z < box[o.id]![3]) { const op = net.points(o.id); for (let k = 0; k < op.length; k += 4) { const d = Math.hypot(op[k]! - p.x, op[k + 2]! - p.z), dy = Math.abs(op[k + 1]! - p.y); if (d < (ROADS[e.cls].half + ROADS[o.cls].half) * 0.8 && dy < 6) { hits++; crossed.set(o.id, Math.min(crossed.get(o.id) ?? 99, dy)); break; } } }
    }
    if (poke) add('terreno sobre calzada', poke > 3 ? 'error' : 'warn', `${e.name} #${e.id} ${poke} muestras cerca de s=${pokeS.toFixed(0)}`);
    if (hits) add('solape de vías', 'error', `${e.name} #${e.id} con ${[...crossed].map(([o, dy]) => `${net.edges[o]!.name} #${o} (Δ${dy.toFixed(1)} m)`).join(', ')}`);
  }
  for (const l of net.world.lots) { if (net.clearance(l.x, l.z) < 0 && l.kind !== 'crane' && l.kind !== 'pylon') add('edificio sobre vía', 'error', `${l.kind} ${l.x},${l.z}`); if (l.kind !== 'pylon' && l.y - net.terrainHeight(l.x, l.z) > 5) add('objeto flotante', 'warn', `${l.kind} ${l.x},${l.z}`); }
  net.pointAt(net.world.spawn.edge, net.world.spawn.s, p); if (net.inJunction(p.x, p.z) >= 0) add('aparición', 'error', 'aparición dentro de un cruce');
  return out;
}
