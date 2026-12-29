import { expect, it } from 'vitest';
import { Gps, maneuvers, turnKind } from '@/gameplay/Gps';
import { Rng } from '@/shared/random';
import { RoadGraph } from '@/world/roads/RoadGraph';
import { newHit, newPoint } from '@/world/roads/RoadNetwork';
import { loadNet } from '../unit/helpers';
const net = loadNet(), graph = new RoadGraph(net);
it('las maniobras distinguen lado y cuánto se gira', () => { expect(turnKind(0.1)).toBe('straight'); expect(turnKind(1.5)).toBe('right'); expect(turnKind(-1.5)).toBe('left'); expect(turnKind(0.6)).toBe('slight-right'); expect(turnKind(-2.5)).toBe('sharp-left'); });
it('el GPS lleva de un punto cualquiera a otro siguiendo su propia ruta', () => {
  const rng = new Rng(7), r = (): number => rng.next(), hit = newHit(); let long = 0;
  for (let k = 0; k < 40; k++) {
    const ea = Math.floor(r() * net.edges.length), eb = Math.floor(r() * net.edges.length), A = net.pointAt(ea, net.edges[ea]!.length / 2, newPoint()), B = net.pointAt(eb, net.edges[eb]!.length / 2, newPoint()); if (Math.hypot(A.x - B.x, A.z - B.z) < 80) continue;
    const g = new Gps(graph), t = g.set(B.x, B.z), p = { x: A.x, y: A.y, z: A.z }; let h = Math.atan2(A.tx, A.tz), there = false, last = 1e9, odd = 0;
    for (let i = 0; i < 4000 && !there; i++) { there = g.update(0.1, p, h); if (there) break; const R = g.route; expect(R, `${ea}→${eb} sin ruta`).not.toBeNull(); let j = 0, best = 1e9; for (let q = 0; q < R!.length; q += 2) { const d = Math.hypot(R![q]! - p.x, R![q + 1]! - p.z); if (d < best) { best = d; j = q; } } const n = Math.min(R!.length - 2, j + 2), x = R![n]!, z = R![n + 1]!; if (Math.hypot(x - p.x, z - p.z) > 0.1) h = Math.atan2(x - p.x, z - p.z); p.x = x; p.z = z; p.y = net.ground(x, z, p.y + 3, hit).y; if (g.hud.total > last + 60) { odd++; if (process.env.GPS) console.log(`${ea}→${eb}`, i, Math.round(last), Math.round(g.hud.total), g.hud.turn, Math.round(p.x), Math.round(p.z), h.toFixed(2)); } last = g.hud.total; }
    expect(there, `${ea}→${eb}`).toBe(true); expect(Math.hypot(p.x - t.x, p.z - t.z)).toBeLessThan(26); expect(odd, `${ea}→${eb} se desvía`).toBeLessThan(3); long++;
  }
  expect(long).toBeGreaterThan(25);
}, 60_000);
it('un clic en medio de la nada lleva a la calle más cercana', () => { for (const [x, z] of [[-2700, -7200], [-900, -4700], [200, 1600], [5300, -3000]] as const) { const t = new Gps(graph).set(x, z), q = graph.nearestLeg(t.x, t.z, null); expect(q).not.toBeNull(); expect(q!.dist).toBeLessThan(4); } });
it('cada maniobra nombra la calle a la que se entra', () => { const a = graph.nearestLeg(-500, 100, null)!, b = graph.nearestLeg(3000, 400, null)!, legs = graph.route({ edge: a.edge, dir: a.dir }, b.edge)!, m = maneuvers(graph, legs, 50); expect(m.length).toBeGreaterThan(1); for (const s of m) expect(s.street.length).toBeGreaterThan(2); expect(m.map((s) => s.at)).toEqual([...m.map((s) => s.at)].sort((x, y) => x - y)); });
