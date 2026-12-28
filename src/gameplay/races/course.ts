import type { Leg, Path, RoadGraph } from '@/world/roads/RoadGraph';
import type { EventDef } from './data';
/** Convierte puntos de paso en tramos dirigidos continuos y una trazada. Lanza error si el trazado no cierra. */
export function buildCourse(g: RoadGraph, d: Pick<EventDef, 'id' | 'pts' | 'closed'>): Path {
  const legs = d.pts.map((p) => { const l = g.nearestLeg(p[0], p[1], null); if (!l) throw new Error(`${d.id}: punto sin vía ${p.join()}`); return l; }); let best: { legs: Leg[]; len: number } | null = null; const len = (l: Leg[]): number => l.reduce((a, q) => a + g.net.edges[q.edge]!.length, 0);
  const single = legs.every((l) => l.edge === legs[0]!.edge); if (single) { const dir = legs.at(-1)!.s >= legs[0]!.s ? 1 : -1; return g.buildPath([{ edge: legs[0]!.edge, dir }], false, { s0: legs[0]!.s, s1: legs.at(-1)!.s }); }
  for (const dir of [1, -1] as const) { let cur: Leg = { edge: legs[0]!.edge, dir }, all: Leg[] = [cur], ok = true; for (let i = 1; i < legs.length; i++) { if (legs[i]!.edge === cur.edge) continue; const r = g.route(cur, legs[i]!.edge); if (!r) { ok = false; break; } all = all.concat(r.slice(1)); cur = r.at(-1)!; } if (ok && d.closed) { const r = g.route(cur, legs[0]!.edge, dir); if (!r) ok = false; else all = all.concat(r.slice(1, -1)); } if (ok) { const L = len(all); if (!best || L < best.len) best = { legs: all, len: L }; } }
  if (!best) throw new Error(`${d.id}: trazado imposible`); return g.buildPath(best.legs, d.closed, d.closed ? {} : { s0: legs[0]!.s, s1: legs.at(-1)!.s });
}
