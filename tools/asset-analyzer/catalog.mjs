// Requiere `npm run dev`. Genera reports/assets/catalog/*.webp
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, BASE } from '../shared/browser.mjs';
import { REPORT_DIR, OUT_DIR } from '../shared/config.mjs';
const out = path.join(REPORT_DIR, 'catalog'); fs.mkdirSync(out, { recursive: true });
const ids = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'index.json'))).map((m) => m.id);
const only = process.argv.slice(2);
const jobs = ids.filter((id) => !only.length || only.some((o) => id.includes(o))).flatMap((id) => [[id, 'views', ''], [id, 'roles', '&roles=1'], [id, 'wire', '&wire=1'], [id, 'lods', '&mode=lods']]);
const b = await launch(); let bad = 0;
await Promise.all([0, 1, 2].map(async () => {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => { bad++; console.error('error', e.message); }); p.on('console', (m) => { if (m.type() === 'error') { bad++; console.error(m.text()); } });
  for (let j; (j = jobs.shift()); ) { await p.goto(`${BASE}/tools/asset-analyzer/catalog.html?id=${j[0]}${j[2]}`); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 45000 }); await sharp(await p.screenshot()).webp({ quality: 82 }).toFile(path.join(out, `${j[0]}-${j[1]}.webp`)); }
}));
await b.close(); console.log(`catálogo en ${out}, errores: ${bad}`); process.exitCode = bad ? 1 : 0;
