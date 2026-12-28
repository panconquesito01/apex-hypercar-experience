import { ROADS } from '../types';
import { newPoint, type RoadNetwork } from './RoadNetwork';

export interface Arm { edge: number; atA: boolean; angle: number; half: number; walk: number; x: number; z: number; ux: number; uz: number } // u apunta hacia fuera del nodo
export interface Corner { i: number; j: number; curb: number[]; outer: number[]; walk: boolean }
export interface JunctionShape { arms: Arm[]; poly: number[]; corners: Corner[] }

export function armsOf(net: RoadNetwork, node: number, probe: number | null): Arm[] {
  const n = net.nodes[node]!, p = newPoint(), arms: Arm[] = [];
  for (const ei of n.edges) {
    const e = net.edges[ei]!, r = ROADS[e.cls];
    for (const atA of [true, false]) {
      if ((atA ? e.a : e.b) !== node) continue;
      const s = probe ?? (atA ? e.trimA : e.trimB); net.pointAt(ei, atA ? s : e.length - s, p);
      const g = atA ? 1 : -1, l = Math.hypot(p.tx, p.tz); let ux = (p.tx / l) * g, uz = (p.tz / l) * g;
      if (probe !== null) { ux = p.x - n.x; uz = p.z - n.z; const m = Math.hypot(ux, uz); ux /= m; uz /= m; }
      arms.push({ edge: ei, atA, angle: Math.atan2(p.z - n.z, p.x - n.x), half: r.half, walk: r.walk, x: p.x, z: p.z, ux, uz });
    }
  }
  return arms.sort((a, b) => a.angle - b.angle);
}
/** Retranqueo de cada brazo para que los bordillos se encuentren con radio. */
export function computeTrims(net: RoadNetwork, node: number): Map<string, number> {
  const arms = armsOf(net, node, 16), t = arms.map((a) => Math.max(4, a.half * 0.5));
  if (arms.length >= 2) arms.forEach((a, i) => {
    const j = (i + 1) % arms.length, b = arms[j]!; let th = b.angle - a.angle; if (th <= 0) th += Math.PI * 2;
    if (th > 2.9) return;
    const s = Math.sin(Math.max(th, 0.42)), c = Math.cos(Math.max(th, 0.42)), r = 6 / Math.tan(Math.max(th, 0.6) / 2);
    t[i] = Math.max(t[i]!, (b.half + a.half * c) / s + r); t[j] = Math.max(t[j]!, (a.half + b.half * c) / s + r);
  });
  return new Map(arms.map((a, i) => [`${a.edge}:${a.atA ? 'a' : 'b'}`, Math.min(t[i]!, net.edges[a.edge]!.length * 0.42, 46)]));
}
export function junctionShape(net: RoadNetwork, node: number): JunctionShape {
  const n = net.nodes[node]!, arms = armsOf(net, node, null), poly: number[] = [], corners: Corner[] = [];
  const side = (a: Arm, s: number, off: number): [number, number] => [a.x - a.uz * s * off, a.z + a.ux * s * off];
  const curve = (p: [number, number], q: [number, number], a: Arm, b: Arm): number[] => {
    // Intersección de los bordillos prolongados hacia el nodo; si no es válida, recta.
    const det = a.ux * -b.uz + b.ux * a.uz, dx = q[0] - p[0], dz = q[1] - p[1]; const out: number[] = [];
    let cx = (p[0] + q[0]) / 2, cz = (p[1] + q[1]) / 2;
    if (Math.abs(det) > 0.12) { const t = (dx * -b.uz + b.ux * dz) / det; const x = p[0] + a.ux * t, z = p[1] + a.uz * t; if (t < 0 && t > -70 && Math.hypot(x - n.x, z - n.z) < 60) { cx = x; cz = z; } }
    for (let k = 0; k <= 7; k++) { const t = k / 7, u = 1 - t; out.push(u * u * p[0] + 2 * u * t * cx + t * t * q[0], u * u * p[1] + 2 * u * t * cz + t * t * q[1]); }
    return out;
  };
  arms.forEach((a, i) => {
    poly.push(...side(a, -1, a.half), ...side(a, 1, a.half));
    if (arms.length < 2) return;
    const j = (i + 1) % arms.length, b = arms[j]!, curb = curve(side(a, 1, a.half), side(b, -1, b.half), a, b);
    poly.push(...curb.slice(2, -2));
    const w = a.walk > 0 && b.walk > 0;
    corners.push({ i, j, curb, outer: curve(side(a, 1, a.half + a.walk), side(b, -1, b.half + b.walk), a, b), walk: w });
  });
  return { arms, poly, corners };
}
