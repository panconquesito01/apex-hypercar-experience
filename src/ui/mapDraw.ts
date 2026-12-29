/** Dibujo 2D del mapa a partir del grafo vial. Norte (−Z) arriba, +X a la derecha. */
import type { MapBlip, WorldMapData } from '@/shared/contracts';

type RoadCls = WorldMapData['roads'][number]['cls'];
export const COL = { ink: '#0c0f12', land: '#1b2226', sea: '#10303f', shore: '#4f8ba0', block: '#313c43', lot: '#232c31', green: '#3ddc84', amber: '#ffb224', red: '#ff3b30', paint: '#f3efe4', police: '#6cb0ff', gps: '#38b6ff' } as const;
const ROAD: Record<RoadCls, { color: string; min: number; detail: number }> = {
  alley: { color: '#56636a', min: 0.8, detail: 0.12 }, street: { color: '#7d8a90', min: 1.4, detail: 0.05 }, ramp: { color: '#d9a441', min: 1.6, detail: 0.05 },
  mountain: { color: '#b9b49c', min: 2, detail: 0 }, coastal: { color: '#e4dfce', min: 2.4, detail: 0 }, avenue: { color: '#dcdfdd', min: 2.4, detail: 0 }, highway: { color: '#f0b64a', min: 3.4, detail: 0 },
};
const ORDER = Object.keys(ROAD) as RoadCls[];

export interface MapPaths { sea: Path2D; built: Path2D; lots: Path2D; roads: { cls: RoadCls; path: Path2D; width: number }[] }
const pathCache = new WeakMap<WorldMapData, MapPaths>();

function trace(path: Path2D, p: Float32Array): void {
  for (let i = 0; i + 1 < p.length; i += 2) (i === 0 ? path.moveTo : path.lineTo).call(path, p[i]!, p[i + 1]!);
}
export function mapPaths(map: WorldMapData): MapPaths {
  const hit = pathCache.get(map);
  if (hit) return hit;
  const sea = new Path2D();
  trace(sea, map.coast);
  sea.closePath(); for (const w of map.water) { trace(sea, w); sea.closePath(); }
  const built = new Path2D(), lots = new Path2D(), B = map.blocks;
  for (let i = 0; i + 5 < B.length; i += 6) {
    const x = B[i]!, z = B[i + 1]!, c = Math.cos(B[i + 2]!), n = Math.sin(B[i + 2]!), w = B[i + 3]! / 2, d = B[i + 4]! / 2, p = B[i + 5] ? lots : built;
    [[-w, -d], [w, -d], [w, d], [-w, d]].forEach(([u, v], k) => (k ? p.lineTo : p.moveTo).call(p, x + u! * c + v! * n, z - u! * n + v! * c)); p.closePath();
  }
  const roads = ORDER.flatMap((cls) => {
    const list = map.roads.filter((r) => r.cls === cls);
    if (!list.length) return [];
    const path = new Path2D();
    let width = 0;
    for (const r of list) { trace(path, r.points); width += r.width; }
    return [{ cls, path, width: width / list.length }];
  });
  const out = { sea, built, lots, roads };
  pathCache.set(map, out);
  return out;
}

/** `ctx` ya debe tener la transformación mundo -> píxel aplicada; `scale` en px/m. */
export function paintBase(ctx: CanvasRenderingContext2D, map: WorldMapData, scale: number, boost = 1): void {
  const p = mapPaths(map);
  ctx.strokeStyle = COL.shore; ctx.lineWidth = 4 / scale; ctx.stroke(p.sea);
  for (const f of [p.sea]) { ctx.fillStyle = COL.sea; ctx.fill(f); }
  if (scale > 0.18) { ctx.fillStyle = COL.lot; ctx.fill(p.lots); ctx.fillStyle = COL.block; ctx.fill(p.built); }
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
  const badge = (fill: string, r = 1.25): void => { ctx.beginPath(); ctx.arc(x, y, s * r, 0, 6.2832); ctx.lineWidth = s * 0.5; ctx.strokeStyle = COL.ink; ctx.stroke(); ctx.fillStyle = fill; ctx.fill(); ctx.beginPath(); }, glyph = (color: string = COL.ink): void => { ctx.fillStyle = color; ctx.fill(); };
  ctx.lineJoin = ctx.lineCap = 'round';
  if (kind === 'police') { badge(flash ? COL.red : COL.police, 0.95); ctx.arc(x, y, s * 0.34, 0, 6.2832); glyph('#fff'); }
  else if (kind === 'heli') { badge(flash ? COL.red : COL.police, 1.3); ctx.lineWidth = s * 0.34; ctx.strokeStyle = '#fff'; ctx.moveTo(x - s * 0.7, y - s * 0.7); ctx.lineTo(x + s * 0.7, y + s * 0.7); ctx.moveTo(x + s * 0.7, y - s * 0.7); ctx.lineTo(x - s * 0.7, y + s * 0.7); ctx.stroke(); }
  else if (kind === 'waypoint') { ctx.beginPath(); ctx.arc(x, y - s * 1.7, s * 1.15, 2.6, 6.8); ctx.lineTo(x, y); ctx.closePath(); ctx.lineWidth = s * 0.6; ctx.strokeStyle = COL.ink; ctx.stroke(); ctx.fillStyle = COL.gps; ctx.fill(); ctx.beginPath(); ctx.arc(x, y - s * 1.7, s * 0.42, 0, 6.2832); ctx.fillStyle = COL.ink; ctx.fill(); }
  else if (kind === 'rival') badge(COL.paint, 0.85);
  else if (kind === 'player') badge('#63d891', 0.95);
  else if (kind === 'checkpoint') { badge(COL.amber, 1.15); ctx.arc(x, y, s * 0.45, 0, 6.2832); glyph(); }
  else if (kind === 'breaker') { ctx.beginPath(); ctx.moveTo(x, y - s * 1.3); ctx.lineTo(x + s * 1.25, y + s * 0.9); ctx.lineTo(x - s * 1.25, y + s * 0.9); ctx.closePath(); ctx.lineWidth = s * 0.5; ctx.strokeStyle = COL.ink; ctx.stroke(); ctx.fillStyle = COL.red; ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(x - s * 0.15, y - s * 0.5, s * 0.3, s * 0.75); ctx.fillRect(x - s * 0.15, y + s * 0.4, s * 0.3, s * 0.28); }
  else if (kind === 'hideout') { badge(COL.green); ctx.font = `800 ${s * 1.7}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = COL.ink; ctx.fillText('P', x, y + s * 0.1); }
  else if (kind === 'garage') { badge(COL.paint); ctx.moveTo(x - s * 0.7, y + s * 0.6); ctx.lineTo(x - s * 0.7, y - s * 0.1); ctx.lineTo(x, y - s * 0.7); ctx.lineTo(x + s * 0.7, y - s * 0.1); ctx.lineTo(x + s * 0.7, y + s * 0.6); ctx.closePath(); glyph(); }
  else { badge(COL.amber); ctx.lineWidth = s * 0.24; ctx.strokeStyle = COL.ink; ctx.moveTo(x - s * 0.45, y + s * 0.75); ctx.lineTo(x - s * 0.45, y - s * 0.7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - s * 0.45, y - s * 0.7); ctx.lineTo(x + s * 0.75, y - s * 0.3); ctx.lineTo(x - s * 0.45, y + s * 0.12); ctx.closePath(); glyph(); }
}
export const playerAngle = (heading: number): number => Math.PI - heading;
