// Banco de dirección y reversa con teclado sobre asfalto plano. Uso: npx tsx tests/steer.mts [ids…]
import { keyRate } from '../src/engine/input/Input';
import { clamp, damp } from '../src/shared/random';
import { STOCK_SETUP, defaultBuild, tuned } from '../src/vehicles/config/specs';
import { car } from './unit/helpers';
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['ccx', 'bmw-m5-cs', 'ferrari-f40', 'bugatti-chiron'], DT = 1 / 120, D = 180 / Math.PI;
const mk = async (id: string, kmh: number, steering: number) => { const { v, run } = await car(id); v.spec = tuned(v.spec, { ...defaultBuild(id), setup: { ...STOCK_SETUP, steering, response: steering } }); v.teleport(0, 0, 0, 0, kmh / 3.6); let s = 0; const go = (l: number, sec: number, o: object, f?: (t: number) => void): void => { run(sec, (t: number) => { s = l ? clamp(s + l * DT * keyRate(s * l, v.speed), -1, 1) : damp(s, 0, 22, DT); Object.assign(v.input, { throttle: 0, brake: 0 }, o, { steer: s }); f?.(t); return false; }); }; return { v, go }; };
for (const id of ids) {
  console.log(`== ${id}`);
  for (const kmh of [40, 80, 130, 200, 280]) { const row: string[] = []; for (const st of [-1, 0, 1]) { const { v, go } = await mk(id, kmh, st), ys: number[] = []; let half = 0; go(1, 1.5, { throttle: 0.5 }, (t) => { ys.push(v.ang.y * D); if (t <= 0.5) half = v.pos.x; }); const Y = ys.at(-1)!, p = Math.max(...ys); let set = 0; go(0, 1, { throttle: 0.5 }, (t) => { if (Math.abs(v.ang.y * D) > 2) set = t; }); row.push(`${Y.toFixed(0)}°/s (pico ${p.toFixed(0)}) 90 % en ${(ys.findIndex((y) => y > Y * 0.9) * DT).toFixed(2)} s, a 0,5 s ${half.toFixed(2)} m, asienta ${set.toFixed(2)}`); } console.log(`  ${kmh} km/h  suave ${row[0]} | fábrica ${row[1]} | rápida ${row[2]}`); }
  const { v, go } = await mk(id, 0, 0), r: string[] = []; for (let i = 1; i <= 6; i++) { go(0, 1, { brake: 1 }); r.push(`${(-v.forward * 3.6).toFixed(0)}`); } console.log(`  reversa km/h a 1..6 s: ${r.join(' ')} (${(-v.pos.z).toFixed(0)} m)`);
  const q = await mk(id, 0, 0); q.go(0, 3, { brake: 1 }); q.go(1, 2, { brake: 1 }); console.log(`  reversa girando 2 s: rumbo ${(q.v.heading * D).toFixed(0)}°, volcado ${q.v.upright.toFixed(2)}, deriva ${(q.v.lateral).toFixed(1)}`);
}
