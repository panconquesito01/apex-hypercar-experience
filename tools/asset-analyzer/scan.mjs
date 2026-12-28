import { fileURLToPath } from 'node:url';
import { SOURCE_DIR, sources } from '../shared/config.mjs';
import { runPool } from '../shared/pool.mjs';
const files = sources().map((f) => [f]);
console.log(`${files.length} GLB en ${SOURCE_DIR}`);
process.exitCode = (await runPool(fileURLToPath(new URL('./scan-one.mjs', import.meta.url)), files, 4)) ? 1 : 0;
