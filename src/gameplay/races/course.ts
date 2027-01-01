import type { Leg, Path, RoadGraph } from '@/world/roads/RoadGraph';
import { newPoint, type NearRoad, type RoadNetwork } from '@/world/roads/RoadNetwork';
import type { EventDef } from './data';
/** Convierte puntos de paso en tramos dirigidos continuos y una trazada. Lanza error si el trazado no cierra. */
export function buildCourse(g: RoadGraph, d: Pick<EventDef, 'id' | 'pts' | 'closed'>): Path {
  const legs = d.pts.map((p) => { const l = g.nearestLeg(p[0], p[1], null); if (!l) throw new Error(`${d.id}: punto sin vía ${p.join()}`); return l; }); let best: { legs: Leg[]; len: number } | null = null; const len = (l: Leg[]): number => l.reduce((a, q) => a + g.net.edges[q.edge]!.length, 0);
  const single = legs.every((l) => l.edge === legs[0]!.edge); if (single) { const dir = legs.at(-1)!.s >= legs[0]!.s ? 1 : -1; return g.buildPath([{ edge: legs[0]!.edge, dir }], false, { s0: legs[0]!.s, s1: legs.at(-1)!.s }); }
  for (const dir of [1, -1] as const) { let cur: Leg = { edge: legs[0]!.edge, dir }, all: Leg[] = [cur], ok = true; for (let i = 1; i < legs.length; i++) { if (legs[i]!.edge === cur.edge) continue; const r = g.route(cur, legs[i]!.edge); if (!r) { ok = false; break; } all = all.concat(r.slice(1)); cur = r.at(-1)!; } if (ok && d.closed) { const r = g.route(cur, legs[0]!.edge, dir); if (!r) ok = false; else all = all.concat(r.slice(1, -1)); } if (ok) { const L = len(all); if (!best || L < best.len) best = { legs: all, len: L }; } }
  if (!best) throw new Error(`${d.id}: trazado imposible`); return g.buildPath(best.legs, d.closed, d.closed ? {} : { s0: legs[0]!.s, s1: legs.at(-1)!.s });
}
const NEAR: NearRoad = { edge: -1, s: 0, lat: 0, dist: 0, y: 0 }, PT = newPoint();
/** Centro del corredor transitable en un punto de la trazada. */
export function corridor(net: RoadNetwork, P: Path, i: number): { x: number; z: number } { const here = { x: P.x[i]!, z: P.z[i]! }; net.nearest(here.x, here.z, P.y[i]!, 30, NEAR); if (P.lo[i]! > 0) return here; const e = NEAR.edge >= 0 && NEAR.dist < 12 ? net.pointAt(NEAR.edge, NEAR.s, PT) : null; return e ? { x: e.x, z: e.z } : here; }
/** Índices de la trazada donde van `n` controles parejos; el último es la meta. */
export function evenGates(P: Path, n: number): number[] { const last = P.closed ? P.n : P.n - 3; return Array.from({ length: n }, (_, i) => (P.closed ? Math.round((last * (i + 1)) / n) % P.n : Math.round((last * (i + 1)) / n))); }
/** Cuántos controles lleva una carrera de esa distancia. */
export const gateCount = (P: Path): number => Math.max(2, Math.round(P.length / (P.closed ? 210 : 260)));
/** Qué revisar en un punto de la trazada: horquilla de menos de 9 m de radio, pendiente de más de 18 % o paso de menos de 3 m. */
export function trouble(P: Path, i: number): 'tight' | 'slope' | 'narrow' | null { const a = P.closed ? (i + P.n - 1) % P.n : Math.max(0, i - 1), b = P.closed ? (i + 1) % P.n : Math.min(P.n - 1, i + 1), d = Math.hypot(P.x[b]! - P.x[a]!, P.z[b]! - P.z[a]!) || 1, turn = Math.abs(Math.atan2(P.tx[a]! * P.tz[b]! - P.tz[a]! * P.tx[b]!, P.tx[a]! * P.tx[b]! + P.tz[a]! * P.tz[b]!)); return turn / d > 1 / 9 ? 'tight' : Math.abs(P.y[b]! - P.y[a]!) / d > 0.18 ? 'slope' : P.hi[i]! - P.lo[i]! < 0.5 && P.hi[i]! + 1.4 < 1.5 ? 'narrow' : null; }
