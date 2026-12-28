import { describe, expect, it } from 'vitest';
import { RoadGraph, advance } from '@/world/roads/RoadGraph';
import { EVENTS } from '@/gameplay/races/data';
import { buildCourse } from '@/gameplay/races/course';
import { PathDriver } from '@/ai/PathDriver';
import { VEHICLES } from '@/vehicles/config/specs';
import { DT, car, loadNet } from './../unit/helpers';
const net = loadNet(), graph = new RoadGraph(net);
/** La IA recorre cada trazado sobre el relieve real, sin tráfico ni edificios. */
describe('la IA completa cada evento sin salirse', () => {
  it.each(EVENTS.filter((e) => e.kind !== 'evasion').map((e) => [e.id, e] as const))('%s', async (_id, d) => {
    const p = buildCourse(graph, d), id = VEHICLES.filter((v) => v.brand === 'Koenigsegg' && v.requiredReputation <= d.requiredReputation).at(-1)!.id, { v, run } = await car(id, net); v.teleport(p.x[2]!, p.y[2]!, p.z[2]!, Math.atan2(p.tx[2]!, p.tz[2]!)); const drv = new PathDriver(v, p, 1); drv.skill = 0.8; drv.index = advance(p, v.pos.x, v.pos.z, 2); let away = 0, top = 0; const log: string[] = [];
    const goal = p.length * (p.closed ? 1 : 0.97), limit = goal / 16 + 25, t = run(limit, (q) => { drv.update(DT, [], q); top = Math.max(top, v.speed); if (drv.lost > away + 1) { away = drv.lost; log.push(`${q.toFixed(0)}s i=${drv.index | 0}/${p.n} v=${(v.speed * 3.6) | 0}`); } return drv.progress >= goal || drv.lapped > 0; }); if (process.env.VERBOSE) console.log(d.id, id, (p.length / 1000).toFixed(2), 'km', t.toFixed(1), 's top', (top * 3.6).toFixed(0), log.join(' '));
    expect(drv.progress >= goal || drv.lapped > 0, `t=${t.toFixed(0)} i=${drv.index | 0}/${p.n} ${log.join(' ')}`).toBe(true); expect(away).toBeLessThan(2);
  }, 30000);
});

describe('la IA conduce los autos de otras marcas', () => {
  it.each(VEHICLES.filter((v) => v.brand !== 'Koenigsegg').map((v) => v.id))('%s', async (id) => {
    const p = buildCourse(graph, EVENTS.find((e) => e.id === 'vuelta-meridian')!), { v, run } = await car(id, net); v.teleport(p.x[2]!, p.y[2]!, p.z[2]!, Math.atan2(p.tx[2]!, p.tz[2]!)); const drv = new PathDriver(v, p, 1); drv.skill = 0.8; drv.index = advance(p, v.pos.x, v.pos.z, 2); run(p.length / 14 + 25, (q) => { drv.update(DT, [], q); return drv.lapped > 0; });
    expect(drv.lapped).toBeGreaterThan(0); expect(drv.lost).toBeLessThan(2);
  }, 30000);
});

it('la habilidad de la IA cambia el tiempo de forma apreciable', async () => {
  const p = buildCourse(graph, EVENTS.find((e) => e.id === 'reto-cobalto')!), lap = async (skill: number): Promise<number> => { const { v, w } = await car('ccx', net); v.teleport(p.x[4]!, p.y[4]!, p.z[4]!, Math.atan2(p.tx[4]!, p.tz[4]!)); const d = new PathDriver(v, p, 1); d.skill = skill; d.index = 4; let t = 0; while (d.progress < p.length && t < 200) { d.update(DT, [], t); v.update(DT); w.step(); v.read(); t += DT; } return t; };
  const slow = await lap(0.45), mid = await lap(0.7), fast = await lap(0.95); expect(mid).toBeGreaterThan(fast * 1.01); expect(slow).toBeGreaterThan(fast * 1.07);
});
