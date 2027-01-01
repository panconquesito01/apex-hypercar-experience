/** Informe de economía: `npx tsx --tsconfig tsconfig.json tools/career/economy.mts`. */
import { writeFileSync } from 'node:fs';
import { PLAYERS, play } from './campaign';
const all = PLAYERS.flatMap((p) => [3, 11, 29].map((s) => play(p, s)));
for (const r of all) console.log(r.name.padEnd(12), `${r.hours.toFixed(1)} h`, `${r.races} carreras, ${r.lost} perdidas, ${r.repeats} repeticiones, ${r.cars} autos comprados, gastó ${r.spent}, sobran ${r.left}`, r.stuck ? `ATASCO ${r.stuck}` : '');
if (process.argv.includes('-v')) for (const s of all[0]!.stages) console.log(JSON.stringify(s));
writeFileSync('reports/career/economia.json', JSON.stringify(all, null, 1));
