import { unpackTerrain } from './terrainCodec';
import type { WorldData } from './types';
export async function loadWorld(base: string): Promise<{ world: WorldData; heights: Float32Array }> {
  const get = async (f: string): Promise<Response> => { const r = await fetch(`${base}assets/world/${f}`); if (!r.ok) throw new Error(`No se pudo cargar ${f} (HTTP ${r.status}). Ejecuta: npm run world:generate`); return r; };
  const [w, t] = await Promise.all([get('world.json').then((r) => r.json() as Promise<WorldData>), get('terrain.bin').then((r) => r.arrayBuffer())]);
  const q = unpackTerrain(new Uint8Array(t), w.cols, w.rows);
  return { world: w, heights: Float32Array.from(q, (v) => v * w.heightScale + w.heightBase) };
}
