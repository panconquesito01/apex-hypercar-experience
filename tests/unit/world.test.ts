import { describe, expect, it } from 'vitest';
import { RoadGraph } from '@/world/roads/RoadGraph';
import { newHit, newPoint } from '@/world/roads/RoadNetwork';
import { armsOf } from '@/world/roads/junctions';
import { signalGreen, signalGroups } from '@/gameplay/traffic/TrafficSystem';
import { EVENTS } from '@/gameplay/races/data';
import { buildCourse } from '@/gameplay/races/course';
import { loadNet } from './helpers';
const net = loadNet(), graph = new RoadGraph(net);
describe('red vial', () => {
  it('el suelo coincide con el eje de cada calle', () => { const p = newPoint(), h = newHit(); let n = 0; for (const e of net.edges) for (let s = e.trimA + 5; s < e.length - e.trimB - 5; s += 45) { net.pointAt(e.id, s, p); const g = net.ground(p.x, p.z, p.y + 1, h); expect(Number.isFinite(g.y)).toBe(true); expect(Math.abs(g.y - p.y), `${e.name}@${s | 0}`).toBeLessThan(0.45); n++; } expect(n).toBeGreaterThan(800); });
  it('cualquier par de calles tiene ruta', () => { for (let i = 0; i < 160; i++) { const a = (i * 37) % net.edges.length, b = (i * 91 + 13) % net.edges.length; if (a === b) continue; const r = graph.route({ edge: a, dir: 1 }, b) ?? graph.route({ edge: a, dir: -1 }, b); expect(r, `${a}->${b}`).not.toBeNull(); expect(r!.at(-1)!.edge).toBe(b); } });
});
describe('semáforos', () => {
  const g = signalGroups(net);
  it('cubren todas las llegadas y nunca dan verde a sentidos que se cruzan', () => { for (const n of net.nodes) if (n.signal) { const arms = armsOf(net, n.id, null); for (const a of arms) expect(g.has(a.edge * 2 + (a.atA ? 0 : 1))).toBe(true); for (let t = 0; t < 24; t += 0.5) { const go = arms.filter((a) => signalGreen(t, n.id, g.get(a.edge * 2 + (a.atA ? 0 : 1))!) !== 'red'); expect(new Set(go.map((a) => g.get(a.edge * 2 + (a.atA ? 0 : 1)))).size).toBeLessThanOrEqual(1); } } });
});
describe('trazados', () => {
  it.each(EVENTS.map((e) => [e.id, e] as const))('%s es continuo y transitable', (_id, d) => { const p = buildCourse(graph, d); expect(p.length).toBeGreaterThan(300); expect(p.closed).toBe(d.closed); const h = newHit(); for (let i = 0; i < p.n; i++) { const j = p.closed ? (i + 1) % p.n : Math.min(p.n - 1, i + 1); expect(Math.hypot(p.x[j]! - p.x[i]!, p.z[j]! - p.z[i]!)).toBeLessThan(p.step * 2.2); expect(Number.isFinite(p.speed[i]!)).toBe(true); expect(p.hi[i]!).toBeGreaterThan(p.lo[i]!); expect(Math.abs(net.ground(p.x[i]!, p.z[i]!, p.y[i]! + 1, h).y - p.y[i]!), `${i}`).toBeLessThan(1.2); } });
});
