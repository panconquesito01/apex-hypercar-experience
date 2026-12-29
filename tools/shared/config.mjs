import path from 'node:path';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BRANDS } from '../asset-optimizer/marcas.mjs';
import { COLLECTION } from '../asset-optimizer/coleccion.mjs';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** Directorio de originales: SOLO LECTURA. */
export const SOURCE_DIR = process.env.APEX_MODELS_DIR ?? 'D:\\Sistema\\Downloads\\AUTOS';
export const REPORT_DIR = path.join(ROOT, 'reports/assets');
export const OUT_DIR = path.join(ROOT, 'public/assets/vehicles');
const BY_FILE = new Map([...Object.entries(BRANDS), ...Object.entries(COLLECTION).map(([f, c]) => [f, c.id])].map(([f, id]) => [path.basename(f), id]));
export const slug = (f) => BY_FILE.get(path.basename(f)) ?? path.basename(f, '.glb').replace(/^\d{4}_koenigsegg_/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
/** GLB que usa el juego: todos los Koenigsegg y los elegidos de otras marcas. */
export const sources = () => readdirSync(SOURCE_DIR, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.glb') && (/koenigsegg/i.test(path.basename(f)) || f in BRANDS || f in COLLECTION)).map((f) => path.join(SOURCE_DIR, f));
