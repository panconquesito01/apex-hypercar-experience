// Puntaje de un piloto automático que derrapa en las curvas de los eventos de derrape. Uso: [DRIFT=1] npx tsx tests/drift-events.mts
import { EVENTS, fitTargets } from '../src/gameplay/races/data';
import { PathDriver } from '../src/ai/PathDriver';
import { RoadGraph, advance } from '../src/world/roads/RoadGraph';
import { buildCourse } from '../src/gameplay/races/course';
import { angleDelta, clamp } from '../src/shared/random';
import { defaultBuild, performanceOf, tuned } from '../src/vehicles/config/specs';
import { car, loadNet, DT } from './unit/helpers';
const net = loadNet(), graph = new RoadGraph(net);
for (const e of EVENTS.filter((q) => q.kind === 'drift')) for (const id of (process.env.CARS ?? 'vw-beetle,bmw-m3-e30,ccx').split(',')) for (const pace of [0.7, 0.85, 1]) {
  const p = buildCourse(graph, e), { v, run } = await car(id, net); if (process.env.DRIFT) v.spec = tuned(v.spec, { ...defaultBuild(id), handling: 'drift' }); v.teleport(p.x[2]!, p.y[2]!, p.z[2]!, Math.atan2(p.tx[2]!, p.tz[2]!)); const d = new PathDriver(v, p, 1); d.skill = 0.7; d.pace = pace; d.index = advance(p, v.pos.x, v.pos.z, 2); let score = 0, combo = 0, hb = 0, dir = 0, on = 0, gone = 0, resets = 0, next = 3;
  const T = run(110, (q) => {
    d.update(DT, [], q); const i = Math.floor(d.index), j = Math.min(p.n - 1, i + Math.ceil((6 + v.speed * 0.45) / p.step)), hd = Math.atan2(p.tx[j]!, p.tz[j]!), turn = angleDelta(Math.atan2(p.tx[i]!, p.tz[i]!), hd), course = Math.atan2(v.vel.x, v.vel.z), la = Math.min(p.n - 1, i + Math.ceil((5 + v.speed * 0.5) / p.step)), err = angleDelta(course, Math.atan2(p.x[la]! - v.pos.x, p.z[la]! - v.pos.z));
    if (!v.drifting && hb <= 0 && v.speed > 13) { if (Math.abs(turn) > 0.2 && Math.abs(err) > 0.06 && q > next) { hb = 0.25; dir = Math.sign(turn); } }
    if (hb > 0) { hb -= DT; v.input.handbrake = true; v.input.steer = dir; v.input.throttle = 1; } else if (v.drifting) { v.input.steer = clamp(dir * 0.2 + err * 4, -1, 1); v.input.throttle = 0.8; v.input.brake = 0; }
    const iq = Math.floor(d.index), dist = Math.hypot(v.pos.x - p.x[iq]!, v.pos.z - p.z[iq]!); const out = dist > p.hi[iq]! + 3; gone = out || v.speed < 1.5 && q > 3 ? gone + DT : 0; if (gone > 1.5) { gone = 0; resets++; const c = Math.min(p.n - 5, iq + 3); v.teleport(p.x[c]!, p.y[c]!, p.z[c]!, Math.atan2(p.tx[c]!, p.tz[c]!), 8); next = q + 1; } if (v.drifting && !out) { on += DT; combo = Math.min(4, combo + DT * 0.55); score += v.speed * Math.min(1.1, Math.abs(v.driftAngle)) * DT * 34 * (1 + combo); } else combo = Math.max(0, combo - DT * 1.4); return d.index >= p.n - 4;
  });
  console.log(e.id, id, `ritmo ${pace}`, `${p.length.toFixed(0)} m en ${T.toFixed(0)} s, puntaje ${score.toFixed(0)} (oro/plata/bronce ${fitTargets(e, performanceOf(v.spec)).targets!.join('/')}), derrapando ${on.toFixed(0)} s, reapariciones ${resets}`);
}
