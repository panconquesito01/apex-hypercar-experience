import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE_DIR } from '../shared/config.mjs';
import { runPool } from '../shared/pool.mjs';
const files = fs.readdirSync(SOURCE_DIR, { recursive: true }).filter((f) => f.toLowerCase().endsWith('.glb')).map((f) => [path.join(SOURCE_DIR, f)]);
console.log(`${files.length} GLB en ${SOURCE_DIR}`);
process.exitCode = (await runPool(fileURLToPath(new URL('./scan-one.mjs', import.meta.url)), files, 4)) ? 1 : 0;
