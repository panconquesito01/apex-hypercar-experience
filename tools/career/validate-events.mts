/** Conduce cada evento con la física real, en procesos paralelos. Uso: tsx validate-events.mts <parte> <partes> [--write] · deja reports/career/sim-<parte>.json */
import { mkdirSync, writeFileSync } from 'node:fs';
import { DT, loadNet, manifests } from '../../tests/unit/helpers';
import { RoadGraph, advance } from '@/world/roads/RoadGraph';
import { EVENTS } from '@/gameplay/races/data'; import { buildCourse } from '@/gameplay/races/course'; import { PathDriver } from '@/ai/PathDriver';
import { PhysicsWorld, initPhysics } from '@/physics/PhysicsWorld'; import { VehicleBody } from '@/physics/VehicleBody'; import { shapeOf } from '@/vehicles/shape';
import { DRIVE, VEHICLES, matchBuild, tuned } from '@/vehicles/config/specs';
const [part, parts] = process.argv.slice(2).map(Number) as [number, number], net = loadNet(), G = new RoadGraph(net), M = manifests(); await initPhysics(); const out: object[] = [], t0 = performance.now();
const list = EVENTS.map((e, i) => ({ e, i })).filter(({ i }) => i % parts === part).map(({ e }) => e);
for (const e of list) {
  if (e.kind === 'evasion') { buildCourse(G, e); out.push({ id: e.id, ok: true, kind: e.kind }); continue; }
  const P = buildCourse(G, e), v = [...VEHICLES].filter((q) => q.performance <= e.pi + 5).sort((a, b) => Math.abs(a.performance - e.pi) - Math.abs(b.performance - e.pi))[0]!, w = new PhysicsWorld(DT), b = new VehicleBody(w, net, shapeOf(M.find((m) => m.id === v.id)!), tuned(DRIVE.get(v.id)!, matchBuild(v.id, e.pi)));
  b.teleport(P.x[2]!, P.y[2]!, P.z[2]!, Math.atan2(P.tx[2]!, P.tz[2]!)); const d = new PathDriver(b, P, 1); d.skill = 0.85; d.index = advance(P, b.pos.x, b.pos.z, 2); const goal = P.length * (P.closed ? 1 : 0.985), lim = goal / 11 + 30; let t = 0, lost = 0, air = 0, flip = 0;
  for (; t < lim; t += DT) { d.update(DT, [], t); b.update(DT); w.step(); b.read(); lost = Math.max(lost, d.lost); if (b.airborne) air = Math.max(air, b.airTime); if (b.upright < 0.3) flip++; if (d.progress >= goal || d.lapped > 0) break; }
  const ok = (d.progress >= goal || d.lapped > 0) && lost < 2 && !flip && d.stuckTotal < 2; out.push({ id: e.id, kind: e.kind, stage: e.stage, car: v.id, ok, sim: Math.round(t * 10) / 10, est: e.est / (e.closed ? e.laps : 1), lost: Math.round(lost * 10) / 10, air: Math.round(air * 100) / 100, stuck: d.stuckTotal, pts: e.pts }); w.world.free();
}
mkdirSync('reports/career', { recursive: true }); writeFileSync(`reports/career/sim-${part}.json`, JSON.stringify(out)); console.log(part, out.length, 'fallan', out.filter((o) => !(o as { ok: boolean }).ok).length, ((performance.now() - t0) / 1000).toFixed(0) + 's');
