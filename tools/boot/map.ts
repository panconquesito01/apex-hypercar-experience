import { brumal, coastZ, waterOutlines } from '@/world/generation/natural';
import type { WorldData } from '@/world/types';

const W = 1600, H = 1250;
type P = [number, number];
/** Simplificación de Douglas-Peucker. */
export function simplify(p: P[], tol: number): P[] {
  if (p.length < 3) return p; const [a, b] = [p[0]!, p.at(-1)!], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; let k = 0, m = tol;
  for (let i = 1; i < p.length - 1; i++) { const q = p[i]!, d = L < 0.01 ? Math.hypot(q[0] - a[0], q[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - q[1]) - (a[0] - q[0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } }
  return k ? [...simplify(p.slice(0, k + 1), tol).slice(0, -1), ...simplify(p.slice(k), tol)] : [a, b];
}
const path = (p: P[], close = false): string => p.map(([x, y], i) => `${i ? 'L' : 'M'}${+x.toFixed(1)} ${+y.toFixed(1)}`).join('') + (close ? 'Z' : '');
/** Trazos de la pantalla de arranque a partir de las calles reales: el norte queda a la derecha. */
export function bootMap(w: WorldData): Record<string, string> {
  const dz = (w.rows - 1) * w.cell, dx = (w.cols - 1) * w.cell, at = (x: number, z: number): P => [((w.minZ + dz - z) / dz) * W, ((x - w.minX) / dx) * H], line = (pts: number[]): P[] => { const o: P[] = []; for (let i = 0; i < pts.length; i += 4) o.push(at(pts[i]!, pts[i + 2]!)); return o; };
  const major: string[] = [], minor: string[] = []; for (const e of w.edges) if (e.cls !== 'ramp') (e.cls === 'highway' || e.cls === 'mountain' || e.cls === 'coastal' ? major : minor).push(path(simplify(line(e.pts), 0.7)));
  // Ruta más corta de la plaza de salida al centro de Brumal.
  const near = (x: number, z: number): number => w.nodes.filter((n) => n.edges.length > 1).reduce((a, n) => (Math.hypot(n.x - x, n.z - z) < Math.hypot(a.x - x, a.z - z) ? n : a)).id, start = near(w.garage.x, w.garage.z), goal = near(...brumal(-20, -60)), D = new Map<number, number>([[start, 0]]), from = new Map<number, number>(), open = new Set([start]);
  while (open.size) { const n = [...open].reduce((a, b) => (D.get(b)! < D.get(a)! ? b : a)); open.delete(n); if (n === goal) break; for (const k of w.nodes[n]!.edges) { const e = w.edges[k]!, o = e.a === n ? e.b : e.a, d = D.get(n)! + e.length; if (d < (D.get(o) ?? 1e12)) { D.set(o, d); from.set(o, k); open.add(o); } } }
  let way: P[] = []; for (let n = goal; n !== start; ) { const k = from.get(n); if (k === undefined) throw new Error('Arranque: no hay ruta hasta Brumal'); const e = w.edges[k]!, p = line(e.pts); way.push(...(e.b === n ? p.reverse() : p)); n = e.a === n ? e.b : e.a; } way = simplify(way.reverse(), 0.35);
  const sea: P[] = Array.from({ length: 90 }, (_, i) => { const x = w.minX + (i / 89) * dx; return at(x, coastZ(x)); }), ponds = waterOutlines().map((o) => { const p: P[] = []; for (let i = 0; i < o.length; i += 2) p.push(at(o[i]!, o[i + 1]!)); return path(simplify(p, 0.5), true); });
  const [gx, gy] = way.at(-1)!, [a, b] = [way[0]!, way[1]!]; return { WATER: path([[-200, 0], ...simplify(sea, 0.6), [-200, H]], true) + ponds.join(''), MINOR: minor.join(''), MAJOR: major.join(''), WAY: path(way), GX: gx.toFixed(1), GY: gy.toFixed(1), START: `translate(${a[0].toFixed(1)} ${a[1].toFixed(1)}) rotate(${((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI).toFixed(0)})` };
}
