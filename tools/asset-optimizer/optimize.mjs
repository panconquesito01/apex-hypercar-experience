import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OUT_DIR, slug, sources } from '../shared/config.mjs';
import { runPool } from '../shared/pool.mjs';
const only = process.argv.slice(2);
const files = sources().filter((f) => !only.length || only.some((o) => slug(f).includes(o))).map((f) => [f]);
const failed = await runPool(fileURLToPath(new URL('./optimize-one.mjs', import.meta.url)), files, +(process.env.APEX_JOBS ?? 4));
const index = fs.readdirSync(OUT_DIR).filter((d) => fs.existsSync(path.join(OUT_DIR, d, 'manifest.json'))).map((d) => JSON.parse(fs.readFileSync(path.join(OUT_DIR, d, 'manifest.json'))));
for (const m of index) for (const l of m.lods) l.hash = createHash('sha256').update(fs.readFileSync(path.join(OUT_DIR, m.id, `${l.id}.glb`))).digest('hex').slice(0, 12); // identifica la copia que guarda el navegador
fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(index));
process.exitCode = failed ? 1 : 0;
