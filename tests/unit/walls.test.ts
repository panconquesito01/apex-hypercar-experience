import { describe, expect, it } from 'vitest';
import { buildCourse } from '@/gameplay/races/course';
import { EVENTS } from '@/gameplay/races/data';
import { planWalls, straight, wallOn } from '@/gameplay/races/gates';
import { PhysicsWorld, initPhysics } from '@/physics/PhysicsWorld';
import { VehicleBody } from '@/physics/VehicleBody';
import { DRIVE } from '@/vehicles/config/specs';
import { shapeOf } from '@/vehicles/shape';
import { RoadGraph } from '@/world/roads/RoadGraph';
import { CK } from '@/world/roads/roadMesh';
import { ChunkBuilder } from '@/world/streaming/buildChunk';
import { seenColliders } from '@/world/streaming/WorldStreamer';
import { CHUNK } from '@/world/types';
import { escapes, ghosts } from '../walls';
import { propGeometries } from '@/world/props/propGeometry';
import { SIGN } from '@/world/props/streetProps';
import { DT, flat, loadNet, manifests } from './helpers';
const net = loadNet(), graph = new RoadGraph(net), w = net.world;

describe('ninguna colisión invisible', () => {
  it('todo el mapa: cada muro, riel, edificio y árbol sólido se dibuja', () => {
    const b = new ChunkBuilder(net), bad: string[] = []; let total = 0;
    for (let z = 0; z < Math.ceil(((w.rows - 1) * w.cell) / CHUNK); z++) for (let x = 0; x < Math.ceil(((w.cols - 1) * w.cell) / CHUNK); x++) { const g = ghosts(net, b.near(x, z)); total += g.total; bad.push(...g.bad.map((q) => `${q.kind} ${q.x.toFixed(0)},${q.z.toFixed(0)} ${(q.share * 100).toFixed(0)}%`)); }
    expect(total).toBeGreaterThan(50000); expect(bad).toEqual([]);
  }, 60000);
  it('con menos vegetación, los árboles que no se dibujan tampoco chocan', () => {
    const m = (xs: number[]): Float32Array => Float32Array.from(xs.flatMap((x) => { const a = new Array<number>(16).fill(0); a[12] = x; a[14] = 5; return a; })), box = (x: number, k: number): number[] => [x, 1, 5, 0.2, 1, 0.2, 0, k], c = { colliders: Float32Array.from([...box(1.1, CK.Tree), ...box(2.2, CK.Tree), ...box(3.3, CK.Tree), ...box(4.4, CK.Tree), ...box(9, CK.Building)]), props: { tree: { matrix: m([1.1, 2.2, 3.3, 4.4]), color: null } } } as unknown as Parameters<typeof seenColliders>[0], n = (d: number): number => seenColliders(c, d).length / 8;
    expect([n(1), n(0.5), n(0)]).toEqual([5, 3, 1]);
  });
});
describe('mobiliario urbano', () => {
  it('todo lo que se coloca en el mapa tiene modelo, y cada señal existe en el atlas', () => {
    const b = new ChunkBuilder(net), geo = propGeometries(), used = new Set<string>(), signs = new Set<number>(), max = Object.keys(SIGN).length; for (let z = 0; z < Math.ceil(((w.rows - 1) * w.cell) / CHUNK); z += 2) for (let x = 0; x < Math.ceil(((w.cols - 1) * w.cell) / CHUNK); x += 2) for (const [k, q] of Object.entries(b.near(x, z).props)) { used.add(k); if (k === 'sign') for (let i = 0; i < q.color!.length; i += 3) signs.add(q.color![i]!); }
    for (const k of used) expect(geo[k], k).toBeDefined(); for (const k of ['bin', 'sign', 'shelter', 'planter', 'mailbox', 'recycle', 'oak', 'jacaranda', 'flowers', 'dumpster']) expect(used, k).toContain(k); expect(signs.size).toBeGreaterThan(14); for (const i of signs) expect(Number.isInteger(i) && i >= 0 && i < max, `señal ${i}`).toBe(true);
  }, 60000);
});
describe('barreras guía de las carreras', () => {
  const races = EVENTS.filter((e) => e.kind !== 'evasion').map((e) => [e.id, buildCourse(graph, e)] as const);
  it.each(races)('%s: los muros no tocan la trazada', (_id, p) => {
    const W = planWalls(net, p); expect(W.length).toBeGreaterThan(0);
    for (const w of W) { const s = straight(w.pts); for (let i = w.side ? 0 : 2; i < p.n; i++) { if (!wallOn(w, i, p.n, p.closed)) continue; for (let k = 3; k < s.length; k += 3) { if (Math.abs(p.y[i]! - s[k + 1]!) > 4.5) continue; const dx = s[k]! - s[k - 3]!, dz = s[k + 2]! - s[k - 1]!, u = Math.max(0, Math.min(1, ((p.x[i]! - s[k - 3]!) * dx + (p.z[i]! - s[k - 1]!) * dz) / (dx * dx + dz * dz))); expect(Math.hypot(p.x[i]! - s[k - 3]! - dx * u, p.z[i]! - s[k - 1]! - dz * u), `cruce ${w.node}, punto ${i}`).toBeGreaterThan(1.9); } } }
  });
  it.each(races)('%s: por el asfalto y las aceras no hay por dónde salirse', (_id, p) => { expect(escapes(net, p, true)).toEqual([]); });
  it('frenan al jugador y no a los demás', async () => {
    await initPhysics(); const go = async (heed: boolean, on: boolean): Promise<number> => { const q = new PhysicsWorld(DT), v = new VehicleBody(q, flat(), shapeOf(manifests().find((m) => m.id === 'ccx')!), DRIVE.get('ccx')!), g = q.createGate([-8, 0, 20, 8, 0, 20]); g.setEnabled(on); if (heed) q.heedGates(v.body); v.teleport(0, 0, 0, 0, 25); for (let t = 0; t < 1.5; t += DT) { v.update(DT); q.step(); v.read(); } const z = v.pos.z; q.dispose(); return z; };
    expect(await go(true, true)).toBeLessThan(20); expect(await go(false, true)).toBeGreaterThan(25); expect(await go(true, false)).toBeGreaterThan(25);
  });
});
