/** De puntos elegidos en el mapa a una carrera entre jugadores: calle, controles, distancia y si caben muros guía. */
import type { Path, RoadGraph } from '@/world/roads/RoadGraph';
import { newPoint } from '@/world/roads/RoadNetwork';
import type { DuelSpec } from '@/net/challenge';
import { MAX_M, MAX_POINTS, MIN_M } from '@/net/challenge';
import { buildCourse, corridor, evenGates, gateCount } from './course';
import type { EventDef } from './data';
import { planWalls, straight, wallOn } from './gates';

export interface DuelPlan { pts: [number, number][]; path: Path; at: number[]; cps: DuelSpec['cps']; /** Metros de una vuelta. */ length: number; rule: 'open' | 'free' | undefined; /** Trazo para el mapa. */ line: Float32Array }
const r2 = (v: number): number => Math.round(v * 100) / 100;
/** Lleva un punto cualquiera a la calle más cercana; null si no hay ninguna a la vista. */
export function toRoad(g: RoadGraph, x: number, z: number): [number, number] | null { const l = g.nearestLeg(x, z, null); if (!l) return null; const p = g.net.pointAt(l.edge, l.s, newPoint()); return [r2(p.x), r2(p.z)]; }
/** ¿Los muros guía dejan libre toda la trazada? En recorridos que se pisan a sí mismos, no. */
export function wallsFit(g: RoadGraph, p: Path): boolean {
  const W = planWalls(g.net, p); for (const w of W) { const s = straight(w.pts); for (let i = w.side ? 0 : 2; i < p.n; i++) { if (!wallOn(w, i, p.n, p.closed)) continue; for (let k = 3; k < s.length; k += 3) { if (Math.abs(p.y[i]! - s[k + 1]!) > 4.5) continue; const ax = s[k - 3]!, az = s[k - 1]!, dx = s[k]! - ax, dz = s[k + 2]! - az, u = Math.max(0, Math.min(1, ((p.x[i]! - ax) * dx + (p.z[i]! - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(p.x[i]! - ax - dx * u, p.z[i]! - az - dz * u) < 2) return false; } } } return W.length > 0;
}
/** El mismo resultado en todos los equipos: lo usan quien reta y quien recibe. Devuelve un texto si no se puede. */
export function planDuel(g: RoadGraph, raw: readonly (readonly [number, number])[], loop: boolean, rule: DuelSpec['rule'], laps = 1): DuelPlan | string {
  if (raw.length < 2) return 'Marca la salida y la meta.'; if (raw.length > MAX_POINTS) return `Hasta ${MAX_POINTS} puntos.`; const pts: [number, number][] = []; for (const q of raw) { const p = toRoad(g, q[0], q[1]); if (!p) return 'Hay un punto sin calle cerca.'; if (pts.length && Math.hypot(p[0] - pts.at(-1)![0], p[1] - pts.at(-1)![1]) < 30) return 'Dos puntos están casi encima.'; pts.push(p); }
  let path: Path; try { path = buildCourse(g, { id: 'reto', pts, closed: loop }); } catch { return 'No hay forma de unir esos puntos por la calle.'; } const length = Math.round(path.length), all = length * (loop ? laps : 1); if (path.n < 12 || all < MIN_M) return `Muy corta: mínimo ${MIN_M} m.`; if (all > MAX_M) return `Muy larga: máximo ${MAX_M / 1000} km.`;
  let at = evenGates(path, gateCount(path)); if (rule === 'free') { at = []; let from = 0; for (const [x, z] of pts.slice(1)) { let b = from, d = Infinity; for (let i = from; i < path.n; i++) { const q = Math.hypot(path.x[i]! - x, path.z[i]! - z); if (q < d - 0.01) { d = q; b = i; } } at.push(Math.min(path.n - 1, b)); from = b; } if (loop) at.push(0); }
  const cps = at.map((i): DuelSpec['cps'][0] => { const c = corridor(g.net, path, i), l = Math.hypot(path.tx[i]!, path.tz[i]!) || 1; return rule === 'free' ? [r2(c.x), r2(c.z), 0, 0] : [r2(c.x), r2(c.z), r2(path.tx[i]! / l), r2(path.tz[i]! / l)]; }), k = loop ? 1 : 0, line = new Float32Array((path.n + k) * 2); for (let i = 0; i < path.n + k; i++) { line[i * 2] = path.x[i % path.n]!; line[i * 2 + 1] = path.z[i % path.n]!; }
  return { pts, path, at, cps, length, line, rule: rule === 'free' ? 'free' : wallsFit(g, path) ? undefined : 'open' };
}
/** ¿Lo que llegó en la invitación es lo que saldría de esos puntos? Evita controles puestos a mano. */
export const honest = (p: DuelPlan, s: DuelSpec): boolean => p.cps.length === s.cps.length && Math.abs(p.length - s.length) < 2 && p.cps.every((c, i) => c.every((v, k) => Math.abs(v - s.cps[i]![k]!) < 0.05));
export const duelDef = (p: DuelPlan, s: DuelSpec, racers: number): EventDef => ({ id: 'reto', name: s.loop ? (s.laps > 1 ? `Reto a ${s.laps} vueltas` : 'Reto de ida y vuelta') : 'Reto', kind: s.loop && s.laps > 1 ? 'circuit' : 'sprint', district: 'central', laps: s.laps, closed: s.loop, pts: p.pts, reward: 0, reputation: 0, requiredReputation: 0, rivalId: null, hour: null, weather: null, racers, description: '', stage: 0, pi: 0, km: p.length / 1000, x: p.path.x[0]!, y: p.path.y[0]!, z: p.path.z[0]!, est: 0, curvy: 0, at: p.at, ...(p.rule && { rule: p.rule }) });
