/** Dibujo 2D del mapa a partir del grafo vial. Norte (−Z) arriba, +X a la derecha. */
import type { MapBlip, WorldMapData } from '@/shared/contracts';

type RoadCls = WorldMapData['roads'][number]['cls'];
export const COL = { ink: '#0c0f12', land: '#15191c', sea: '#0c2230', shore: '#2f5a6e', amber: '#ffb224', red: '#ff3b30', paint: '#f3efe4', police: '#6cb0ff' } as const;
const ROAD: Record<RoadCls, { color: string; min: number; detail: number }> = {
  alley: { color: '#3b4246', min: 0.8, detail: 0.12 }, street: { color: '#59615f', min: 1.1, detail: 0.05 }, ramp: { color: '#8d8a7b', min: 1.2, detail: 0.05 },
  mountain: { color: '#8f8c78', min: 1.8, detail: 0 }, coastal: { color: '#b3ad98', min: 2, detail: 0 }, avenue: { color: '#9a998e', min: 2, detail: 0 }, highway: { color: '#dcd6c4', min: 3, detail: 0 },
};
const ORDER = Object.keys(ROAD) as RoadCls[];

export interface MapPaths { sea: Path2D; roads: { cls: RoadCls; path: Path2D; width: number }[] }
const pathCache = new WeakMap<WorldMapData, MapPaths>();

function trace(path: Path2D, p: Float32Array): void {
  for (let i = 0; i + 1 < p.length; i += 2) (i === 0 ? path.moveTo : path.lineTo).call(path, p[i]!, p[i + 1]!);
}
export function mapPaths(map: WorldMapData): MapPaths {
  const hit = pathCache.get(map);
  if (hit) return hit;
  const sea = new Path2D();
  trace(sea, map.coast);
  sea.closePath();
  const roads = ORDER.flatMap((cls) => {
    const list = map.roads.filter((r) => r.cls === cls);
    if (!list.length) return [];
    const path = new Path2D();
    let width = 0;
    for (const r of list) { trace(path, r.points); width += r.width; }
    return [{ cls, path, width: width / list.length }];
  });
  const out = { sea, roads };
  pathCache.set(map, out);
  return out;
}

/** `ctx` ya debe tener la transformación mundo -> píxel aplicada; `scale` en px/m. */
export function paintBase(ctx: CanvasRenderingContext2D, map: WorldMapData, scale: number, boost = 1): void {
  const p = mapPaths(map);
  ctx.fillStyle = COL.sea; ctx.fill(p.sea);
  ctx.strokeStyle = COL.shore; ctx.lineWidth = 2 / scale; ctx.stroke(p.sea);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const casing of [true, false]) for (const r of p.roads) {
    const st = ROAD[r.cls];
    if (scale < st.detail) continue;
    const w = Math.max(r.width, (st.min * boost) / scale);
    ctx.lineWidth = casing ? w + (2.4 * boost) / scale : w;
    ctx.strokeStyle = casing ? COL.ink : st.color;
    ctx.stroke(r.path);
  }
}

export interface Bitmap { canvas: HTMLCanvasElement; scale: number; x0: number; z0: number }
const bitmapCache = new WeakMap<WorldMapData, Bitmap>();
const PAD = 60, MAX_SIDE = 3072;
/** Mapa vial prerenderizado una sola vez; el minimapa solo lo rota y recorta. */
export function mapBitmap(map: WorldMapData): Bitmap {
  const hit = bitmapCache.get(map);
  if (hit) return hit;
  const b = map.bounds, w = b.maxX - b.minX + PAD * 2, h = b.maxZ - b.minZ + PAD * 2;
  const scale = Math.min(0.8, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale); canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = COL.land; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (PAD - b.minX) * scale, (PAD - b.minZ) * scale);
  paintBase(ctx, map, scale, 1.25);
  const out = { canvas, scale, x0: b.minX - PAD, z0: b.minZ - PAD };
  bitmapCache.set(map, out);
  return out;
}

export function strokeRoute(ctx: CanvasRenderingContext2D, r: Float32Array, k: number, ox: number, oy: number): void {
  if (r.length < 4) return;
  ctx.beginPath();
  for (let i = 0; i + 1 < r.length; i += 2) { const x = r[i]! * k + ox, y = r[i + 1]! * k + oy; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
}
/** Flecha del jugador centrada en (x, y); angle 0 apunta hacia arriba. */
export function drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, s: number, fill: string): void {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.72, s * 0.8); ctx.lineTo(0, s * 0.42); ctx.lineTo(-s * 0.72, s * 0.8); ctx.closePath();
  ctx.lineWidth = s * 0.34; ctx.strokeStyle = COL.ink; ctx.lineJoin = 'round'; ctx.stroke(); ctx.fillStyle = fill; ctx.fill(); ctx.restore();
}
export function drawBlip(ctx: CanvasRenderingContext2D, kind: MapBlip['kind'], x: number, y: number, s: number, flash: boolean): void {
  ctx.lineWidth = s * 0.4; ctx.strokeStyle = COL.ink;
  ctx.beginPath();
  if (kind === 'police') { ctx.rect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6); ctx.fillStyle = flash ? COL.red : COL.police; }
  else if (kind === 'rival') { ctx.arc(x, y, s * 0.85, 0, 6.2832); ctx.fillStyle = COL.paint; }
  else if (kind === 'player') { ctx.arc(x, y, s, 0, 6.2832); ctx.fillStyle = '#63d891'; }
  else if (kind === 'checkpoint') { ctx.arc(x, y, s, 0, 6.2832); ctx.fillStyle = COL.amber; }
  else if (kind === 'garage') { ctx.moveTo(x - s, y + s * 0.9); ctx.lineTo(x - s, y - s * 0.2); ctx.lineTo(x, y - s); ctx.lineTo(x + s, y - s * 0.2); ctx.lineTo(x + s, y + s * 0.9); ctx.closePath(); ctx.fillStyle = COL.paint; }
  else { ctx.moveTo(x, y - s * 1.1); ctx.lineTo(x + s * 1.1, y); ctx.lineTo(x, y + s * 1.1); ctx.lineTo(x - s * 1.1, y); ctx.closePath(); ctx.fillStyle = COL.amber; }
  ctx.stroke(); ctx.fill();
}
export const playerAngle = (heading: number): number => Math.PI - heading;
