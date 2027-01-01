/** La IA conduce cada prueba. En partes, porque son cientos y así corren a la vez. */
import { describe, expect, it } from 'vitest';
import { RoadGraph, advance } from '@/world/roads/RoadGraph';
import { EVENTS } from '@/gameplay/races/data';
import { buildCourse } from '@/gameplay/races/course';
import { PathDriver } from '@/ai/PathDriver';
import { STARTER } from '@/vehicles/config/specs';
import { DT, car, loadNet } from './unit/helpers';
export function drive(part: number, of: number): void {
  const net = loadNet(), graph = new RoadGraph(net);
/** La IA recorre cada trazado sobre el relieve real, sin tráfico ni edificios. */
describe('la IA completa cada evento sin salirse', () => {
  it.each(EVENTS.filter((e) => e.kind !== 'evasion').flatMap((e) => ['jesko-attack', STARTER].map((c) => [e.id, c, e] as const)).filter((_, i) => i % of === part))('%s con %s', async (_id, id, d) => {
    const p = buildCourse(graph, d), { v, run } = await car(id, net); v.teleport(p.x[2]!, p.y[2]!, p.z[2]!, Math.atan2(p.tx[2]!, p.tz[2]!)); const drv = new PathDriver(v, p, 1); drv.skill = 0.8; drv.index = advance(p, v.pos.x, v.pos.z, 2); let away = 0, top = 0; const log: string[] = [];
    const goal = p.length * (p.closed ? 1 : 0.97), limit = goal / 16 + 25, t = run(limit, (q) => { drv.update(DT, [], q); top = Math.max(top, v.speed); if (drv.lost > away + 1) { away = drv.lost; log.push(`${q.toFixed(0)}s i=${drv.index | 0}/${p.n} v=${(v.speed * 3.6) | 0}`); } return drv.progress >= goal || drv.lapped > 0; }); if (process.env.VERBOSE) console.log(d.id, id, (p.length / 1000).toFixed(2), 'km', t.toFixed(1), 's top', (top * 3.6).toFixed(0), log.join(' '));
    expect(drv.progress >= goal || drv.lapped > 0, `t=${t.toFixed(0)} i=${drv.index | 0}/${p.n} ${log.join(' ')}`).toBe(true); expect(away).toBeLessThan(2);
  }, 30000);
});
}
