import { describe, expect, it } from 'vitest';
import { RoadGraph } from '@/world/roads/RoadGraph';
import { cleanSpec, type DuelSpec } from '@/net/challenge';
import { honest, planDuel, toRoad, type DuelPlan } from '@/gameplay/races/duel';
import { loadNet } from './helpers';
const g = new RoadGraph(loadNet()), B = g.net.edges.map((e) => g.net.pointAt(e.id, e.length / 2, { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0 })), at = (i: number): [number, number] => [B[i % B.length]!.x, B[i % B.length]!.z];
const spec = (p: DuelPlan, loop: boolean, rule: DuelSpec['rule'], laps = 1): DuelSpec => ({ pts: p.pts, cps: p.cps, length: p.length, loop, laps, rule, maxPi: 999, nitro: true, traffic: false, collisions: true, who: [2] });
describe('ruta de un reto', () => {
  it('sesenta pares de puntos de todo el mapa: se ajustan a la calle, el servidor los acepta y quien recibe saca lo mismo', () => {
    let ok = 0, walls = 0; for (let i = 0; i < 60; i++) { const a = at(i * 37), b = at(i * 61 + 200), loop = i % 3 === 0, rule = i % 4 === 0 ? 'free' : 'fixed', p = planDuel(g, [[a[0] + 15, a[1] - 12], b], loop, rule); if (typeof p === 'string') { expect(p).toMatch(/corta|larga|encima|unir/); continue; } ok++; if (!p.rule) walls++; const s = spec(p, loop, rule), c = cleanSpec(JSON.parse(JSON.stringify(s))); expect(c, `par ${i}`).not.toBeNull(); const q = planDuel(g, c!.pts, loop, rule) as DuelPlan; expect(honest(q, c!), `par ${i}`).toBe(true); for (const v of p.cps) { const r = toRoad(g, v[0], v[1])!; expect(Math.hypot(r[0] - v[0], r[1] - v[1])).toBeLessThan(12); } }
    expect(ok).toBeGreaterThan(40); expect(walls).toBeGreaterThan(5);
  }, 60_000);
  it('un control movido a mano no pasa', () => { const p = planDuel(g, [[-290, 140], [480, 350]], false, 'fixed') as DuelPlan, s = spec(p, false, 'fixed'); expect(honest(p, s)).toBe(true); s.cps = s.cps.map((c, i) => (i ? c : [c[0] + 5, c[1], c[2], c[3]])); expect(honest(p, s)).toBe(false); });
  it('puntos iguales, uno solo, demasiado cerca', () => { expect(planDuel(g, [[0, 140]], false, 'fixed')).toMatch(/salida y la meta/); expect(planDuel(g, [[-290, 140], [-285, 140]], false, 'fixed')).toMatch(/encima/); expect(planDuel(g, [[-290, 140], [-200, 140]], false, 'fixed')).toMatch(/corta/); });
  it('ruta libre con intermedio: un control por punto elegido y en orden', () => { const p = planDuel(g, [[-290, 140], [270, 140], [130, 560]], false, 'free') as DuelPlan; expect(p.cps).toHaveLength(2); expect(p.cps.every((c) => c[2] === 0 && c[3] === 0)).toBe(true); expect(p.at[1]).toBeGreaterThan(p.at[0]!); expect(Math.hypot(p.cps[0]![0] - p.pts[1]![0], p.cps[0]![1] - p.pts[1]![1])).toBeLessThan(8); });
});
