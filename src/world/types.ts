import type { DistrictId } from '@/shared/contracts';
export type RoadClass = 'highway' | 'avenue' | 'street' | 'ramp' | 'mountain' | 'coastal' | 'alley';
export interface RoadSpec { half: number; lanes: number; laneWidth: number; walk: number; limit: number; median: number; maxSlope: number }
/** half: semiancho pavimentado; lanes: por sentido; walk: acera (m); limit: m/s; median: semiancho de mediana. */
export const ROADS: Record<RoadClass, RoadSpec> = {
  highway: { half: 13.5, lanes: 3, laneWidth: 3.7, walk: 0, limit: 33, median: 0.9, maxSlope: 0.06 },
  avenue: { half: 9.5, lanes: 2, laneWidth: 3.5, walk: 4.5, limit: 17, median: 0, maxSlope: 0.07 },
  street: { half: 6.5, lanes: 1, laneWidth: 3.6, walk: 3.5, limit: 13, median: 0, maxSlope: 0.09 },
  ramp: { half: 5, lanes: 1, laneWidth: 4, walk: 0, limit: 15, median: 0, maxSlope: 0.085 },
  mountain: { half: 5.8, lanes: 1, laneWidth: 3.8, walk: 0, limit: 18, median: 0, maxSlope: 0.11 },
  coastal: { half: 9.5, lanes: 2, laneWidth: 3.5, walk: 5.5, limit: 19, median: 0, maxSlope: 0.06 },
  alley: { half: 4.5, lanes: 1, laneWidth: 3, walk: 0, limit: 8, median: 0, maxSlope: 0.09 },
};
export interface RoadNode { id: number; x: number; y: number; z: number; kind: 'junction' | 'merge' | 'end'; edges: number[]; signal: boolean; poly: number[] } // poly: xz del polígono del cruce
export interface RoadEdge {
  id: number; a: number; b: number; cls: RoadClass; name: string; district: DistrictId; elevated: boolean;
  /** x,y,z,bank por muestra, espaciado casi uniforme `step`. */
  pts: number[]; step: number; length: number; trimA: number; trimB: number;
  tunnels: [number, number][]; bridges: [number, number][];
}
export type LotKind = 'tower' | 'midrise' | 'shop' | 'warehouse' | 'house' | 'hotel' | 'parking' | 'tank' | 'yard' | 'crane' | 'garage' | 'lighthouse' | 'stadium' | 'rail' | 'pylon' | 'winery';
export interface Lot {
  x: number; z: number; y: number; a: number; w: number; d: number; h: number; kind: LotKind; seed: number; district: DistrictId;
  /** Retiro desde el frente (-Z local) hasta la acera; f: cota de la acera respecto al borde frontal del solar; sx, sz: inclinación del solar. */
  b?: number; f?: number; sx?: number; sz?: number;
}
export interface WorldData {
  version: number; seed: number; minX: number; minZ: number; cell: number; cols: number; rows: number; heightBase: number; heightScale: number;
  nodes: RoadNode[]; edges: RoadEdge[]; lots: Lot[]; spawn: { edge: number; s: number }; garage: { x: number; z: number; edge: number; s: number };
}
/** Arcén de grava de las vías sin acera (m) y su caída hasta el borde exterior. */
export const SHOULDER = 1.3, SHOULDER_DROP = 0.08;
export const CHUNK = 128;
export const SEA_LEVEL = 0;
/** Offset lateral (hacia la derecha del sentido a→b) del centro de un carril; index 0 = interior. */
export const laneOffset = (cls: RoadClass, index: number): number => { const r = ROADS[cls]; return r.median + r.laneWidth * (Math.min(index, r.lanes - 1) + 0.5); };
