import { describe, expect, it } from 'vitest';
import { RoadGraph } from '@/world/roads/RoadGraph';
import { newHit, newPoint } from '@/world/roads/RoadNetwork';
import { armsOf } from '@/world/roads/junctions';
import { signalGreen, signalGroups } from '@/gameplay/traffic/TrafficSystem';
import { EVENTS } from '@/gameplay/races/data';
import { buildCourse } from '@/gameplay/races/course';
import { slabsOf } from '@/world/buildings/slabs';
import { ROADS, SHOULDER } from '@/world/types';
import { EXHAUSTS } from '@/vehicles/config/exhausts';
import { loadNet, manifests } from './helpers';
const net = loadNet(), graph = new RoadGraph(net);
describe('red vial', () => {
  it('el suelo coincide con el eje de cada calle', () => { const p = newPoint(), h = newHit(); let n = 0; for (const e of net.edges) for (let s = e.trimA + 5; s < e.length - e.trimB - 5; s += 45) { net.pointAt(e.id, s, p); const g = net.ground(p.x, p.z, p.y + 1, h); expect(Number.isFinite(g.y)).toBe(true); expect(Math.abs(g.y - p.y), `${e.name}@${s | 0}`).toBeLessThan(0.45); n++; } expect(n).toBeGreaterThan(800); });
  it('cualquier par de calles tiene ruta', () => { for (let i = 0; i < 160; i++) { const a = (i * 37) % net.edges.length, b = (i * 91 + 13) % net.edges.length; if (a === b) continue; const r = graph.route({ edge: a, dir: 1 }, b) ?? graph.route({ edge: a, dir: -1 }, b); expect(r, `${a}->${b}`).not.toBeNull(); expect(r!.at(-1)!.edge).toBe(b); } });
});
describe('semáforos', () => {
  const g = signalGroups(net);
  it('cubren todas las llegadas y nunca dan verde a sentidos que se cruzan', () => { for (const n of net.nodes) if (n.signal) { const arms = armsOf(net, n.id, null); for (const a of arms) expect(g.has(a.edge * 2 + (a.atA ? 0 : 1))).toBe(true); for (let t = 0; t < 24; t += 0.5) { const go = arms.filter((a) => signalGreen(t, n.id, g.get(a.edge * 2 + (a.atA ? 0 : 1))!) !== 'red'); expect(new Set(go.map((a) => g.get(a.edge * 2 + (a.atA ? 0 : 1)))).size).toBeLessThanOrEqual(1); } } });
});
describe('trazados', () => {
  it.each(EVENTS.map((e) => [e.id, e] as const))('%s es continuo y transitable', (_id, d) => { const p = buildCourse(graph, d); expect(p.length).toBeGreaterThan(300); expect(p.closed).toBe(d.closed); const h = newHit(); for (let i = 0; i < p.n; i++) { const j = p.closed ? (i + 1) % p.n : Math.min(p.n - 1, i + 1); expect(Math.hypot(p.x[j]! - p.x[i]!, p.z[j]! - p.z[i]!)).toBeLessThan(p.step * 2.2); expect(Number.isFinite(p.speed[i]!)).toBe(true); expect(p.hi[i]!).toBeGreaterThan(p.lo[i]!); expect(Math.abs(net.ground(p.x[i]!, p.z[i]!, p.y[i]! + 1, h).y - p.y[i]!), `${i}`).toBeLessThan(1.2); } });
});
describe('nada flota', () => {
  it('el terreno llega al borde de las vías a ras y el arcén no tiene escalón', () => {
    const p = newPoint(), a = newHit(), b = newHit(); let n = 0; const gaps: number[] = [];
    for (const e of net.edges) { if (e.elevated) continue; const R = ROADS[e.cls]; for (let s = e.trimA + 2; s < e.length - e.trimB - 2; s += 6) { if ([...e.bridges, ...e.tunnels].some((t) => s > t[0] - 16 && s < t[1] + 16)) continue; net.pointAt(e.id, s, p); for (const sd of [-1, 1]) { const o = sd * (R.half + (R.walk || SHOULDER) + 0.15), x = p.x - p.tz * o, z = p.z + p.tx * o; if (net.clearance(x, z) < 0.05 || net.inJunction(x, z) >= 0) continue; const y = p.y + p.bank * sd * R.half, gap = y - net.terrainHeight(x, z); gaps.push(gap); /* la acera baja 1,4 m y el talud del arcén 1,3 m: más que eso dejaría ver el hueco */ expect(gap, `${e.name} ${x.toFixed(0)},${z.toFixed(0)}`).toBeLessThan(1.5); if (!R.walk) { const i = sd * (R.half - 0.2), q = sd * (R.half + 0.3); net.ground(p.x - p.tz * i, p.z + p.tx * i, p.y + 1, a); net.ground(p.x - p.tz * q, p.z + p.tx * q, p.y + 1, b); expect(Math.abs(a.y - b.y), `arcén de ${e.name}`).toBeLessThan(0.35); } n++; } } }
    gaps.sort((x, y) => x - y); expect(n).toBeGreaterThan(15000); expect(gaps[Math.floor(n * 0.5)]!).toBeLessThan(0.3); expect(gaps[Math.floor(n * 0.99)]!).toBeLessThan(0.7);
  });
  it('casas, estacionamientos y patios se apoyan en el suelo', () => {
    let n = 0; for (const l of net.world.lots) { const c = Math.cos(l.a), s = Math.sin(l.a); for (const q of slabsOf(l)) for (let i = -1; i <= 1; i += 0.5) for (let j = -1; j <= 1; j += 0.5) { const u = q.u + i * q.hw, v = q.v + j * q.hd, x = l.x + u * c + v * s, z = l.z - u * s + v * c; if (net.clearance(x, z) < 0.3) continue; const y = l.y + q.y0 + q.gu * u + q.gv * v, h = net.terrainHeight(x, z); n++; expect(h - y, `${l.kind} ${x.toFixed(0)},${z.toFixed(0)}: el terreno asoma`).toBeLessThan(0.12); expect(y - h, `${l.kind} ${x.toFixed(0)},${z.toFixed(0)}: flota`).toBeLessThan(1.4); } }
    expect(n).toBeGreaterThan(10000);
  });
});
describe('escapes', () => {
  // Salidas que de verdad no están atrás: laterales delante de la rueda, sobre el motor y por la tapa trasera.
  const AHEAD: Record<string, number> = { 'bmw-m3-gtr-race': 0.15, 'porsche-918': 0.2, 'lamborghini-sesto-elemento': 0.25, 'aston-victor': 0.12, 'aston-vulcan': 0.12, 'corvette-c2': 0.15, 'mazda-787b': 0.15, 'mustang-boss-429': 0.24, 'mercedes-slr': -0.16 };
  it('cada auto tiene su salida de escape en la parte trasera', () => { for (const m of manifests()) { const E = EXHAUSTS[m.id]; expect(E, m.id).toBeDefined(); for (const [x, y, z, r] of E!) { expect(Math.abs(x)).toBeLessThan(m.dimensions.width / 2); expect(y).toBeGreaterThan(0.1); expect(y).toBeLessThan(m.dimensions.height); expect(z, m.id).toBeLessThan(-m.dimensions.length * (AHEAD[m.id] ?? 0.3)); expect(r).toBeGreaterThan(0.02); } } });
});
