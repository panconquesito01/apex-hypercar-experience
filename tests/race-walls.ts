/** Las barreras de cada trazado. Va repartido en varios archivos para que Vitest los corra en paralelo. */
import { describe, expect, it } from 'vitest';
import { buildCourse } from '@/gameplay/races/course';
import { EVENTS } from '@/gameplay/races/data';
import { planWalls, straight, wallOn } from '@/gameplay/races/gates';
import { RoadGraph } from '@/world/roads/RoadGraph';
import { loadNet } from './unit/helpers';
import { escapes } from './walls';
export function raceWalls(part: number, parts: number): void {
  const net = loadNet(), graph = new RoadGraph(net);
  describe('barreras guía de las carreras', () => {
    const races = EVENTS.filter((e) => e.kind !== 'evasion').filter((_, i) => i % parts === part).map((e) => [e.id, buildCourse(graph, e)] as const);
    it.each(races)('%s: los muros no tocan la trazada', (_id, p) => {
      const W = planWalls(net, p); expect(W.length).toBeGreaterThan(0);
      for (const w of W) { const s = straight(w.pts); for (let i = w.side ? 0 : 2; i < p.n; i++) { if (!wallOn(w, i, p.n, p.closed)) continue; for (let k = 3; k < s.length; k += 3) { if (Math.abs(p.y[i]! - s[k + 1]!) > 4.5) continue; const dx = s[k]! - s[k - 3]!, dz = s[k + 2]! - s[k - 1]!, u = Math.max(0, Math.min(1, ((p.x[i]! - s[k - 3]!) * dx + (p.z[i]! - s[k - 1]!) * dz) / (dx * dx + dz * dz))); expect(Math.hypot(p.x[i]! - s[k - 3]! - dx * u, p.z[i]! - s[k - 1]! - dz * u), `cruce ${w.node}, punto ${i}`).toBeGreaterThan(1.9); } } }
    }, 30_000);
    it.each(races)('%s: por el asfalto y las aceras no hay por dónde salirse', (_id, p) => { expect(escapes(net, p, true)).toEqual([]); }, 30_000);
  });
}
