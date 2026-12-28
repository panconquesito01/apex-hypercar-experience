import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
/** Directorio de originales: SOLO LECTURA. */
export const SOURCE_DIR = process.env.APEX_MODELS_DIR ?? 'D:\\Sistema\\Downloads\\AUTOS\\Koeningsegg';
export const REPORT_DIR = path.join(ROOT, 'reports/assets');
export const OUT_DIR = path.join(ROOT, 'public/assets/vehicles');
export const slug = (f) => path.basename(f, '.glb').replace(/^\d{4}_koenigsegg_/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
