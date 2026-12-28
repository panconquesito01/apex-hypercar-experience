import type { DistrictId, WorldMapData } from '@/shared/contracts';
import { coastZ } from './generation/natural';
import { ROADS, type WorldData } from './types';
export const DISTRICT_NAMES: Record<DistrictId, string> = { central: 'Central Meridian', harbor: 'Harbor District', heights: 'Golden Heights', ridge: 'North Ridge', expressway: 'Meridian Expressway', oceanfront: 'Oceanfront Boulevard' };
export function mapData(w: WorldData): WorldMapData {
  const maxX = w.minX + (w.cols - 1) * w.cell, maxZ = w.minZ + (w.rows - 1) * w.cell, coast: number[] = []; for (let x = w.minX; x <= maxX; x += 40) coast.push(x, coastZ(x)); coast.push(maxX, maxZ, w.minX, maxZ);
  return { bounds: { minX: w.minX, minZ: w.minZ, maxX, maxZ }, roads: w.edges.map((e) => { const n = e.pts.length / 4, o: number[] = []; for (let i = 0; i < n; i += 2) o.push(e.pts[i * 4]!, e.pts[i * 4 + 2]!); if ((n - 1) % 2) o.push(e.pts[(n - 1) * 4]!, e.pts[(n - 1) * 4 + 2]!); return { points: Float32Array.from(o), width: ROADS[e.cls].half * 2, cls: e.cls }; }), districts: [{ id: 'central', name: DISTRICT_NAMES.central, x: 0, z: 60 }, { id: 'harbor', name: DISTRICT_NAMES.harbor, x: 1310, z: 430 }, { id: 'heights', name: DISTRICT_NAMES.heights, x: -1420, z: -100 }, { id: 'ridge', name: DISTRICT_NAMES.ridge, x: 150, z: -1500 }, { id: 'expressway', name: DISTRICT_NAMES.expressway, x: 1500, z: -1250 }, { id: 'oceanfront', name: DISTRICT_NAMES.oceanfront, x: -900, z: 860 }], coast: Float32Array.from(coast) };
}
