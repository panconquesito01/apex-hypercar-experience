import { describe, expect, it } from 'vitest';
import { buildCourse } from '@/gameplay/races/course';
import { EVENTS } from '@/gameplay/races/data';
import { gateState, planGates } from '@/gameplay/races/gates';
import { PhysicsWorld, initPhysics } from '@/physics/PhysicsWorld';
import { VehicleBody } from '@/physics/VehicleBody';
import { DRIVE } from '@/vehicles/config/specs';
import { shapeOf } from '@/vehicles/shape';
import { RoadGraph } from '@/world/roads/RoadGraph';
import { CK } from '@/world/roads/roadMesh';
import { ChunkBuilder } from '@/world/streaming/buildChunk';
import { seenColliders } from '@/world/streaming/WorldStreamer';
import { CHUNK } from '@/world/types';
import { ghosts } from '../walls';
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
describe('barreras guía de las carreras', () => {
  const races = EVENTS.filter((e) => e.kind !== 'evasion').map((e) => [e.id, buildCourse(graph, e)] as const);
  it.each(races)('%s: cierra todo desvío y deja libre la ruta', (_id, p) => {
    const { gates, skipped } = planGates(net, p); expect(gates.length).toBeGreaterThan(0); expect(skipped).toBe(0);
    for (const g of gates) for (let i = 0; i < p.n; i++) { if (!gateState(g, i, p.n, p.closed) || Math.abs(p.y[i]! - g.y) > 4) continue; const dx = p.x[i]! - g.x, dz = p.z[i]! - g.z, l = dx * g.rx + dz * g.rz, f = dx * -g.rz + dz * g.rx; expect(Math.hypot(l < g.l0 ? g.l0 - l : l > g.l1 ? l - g.l1 : 0, f), `cruce ${g.node}, punto ${i}`).toBeGreaterThan(5); }
  });
  it('las flechas apuntan hacia donde sigue la ruta', () => {
    let n = 0; for (const [id, p] of races) for (const g of planGates(net, p).gates) for (const v of g.visits) { const k = v.at + 7, c = net.nodes[g.node]!; if (!v.dir || k >= p.n) continue; const side = (p.x[k]! - c.x) * g.rx + (p.z[k]! - c.z) * g.rz; if (Math.abs(side) < 25) continue; n++; expect(Math.sign(side), `${id}, cruce ${g.node}`).toBe(v.dir); } expect(n).toBeGreaterThan(100);
  });
  it('frenan al jugador y no a los demás', async () => {
    await initPhysics(); const go = async (heed: boolean, on: boolean): Promise<number> => { const q = new PhysicsWorld(DT), v = new VehicleBody(q, flat(), shapeOf(manifests().find((m) => m.id === 'ccx')!), DRIVE.get('ccx')!), g = q.createGate(0, 2, 20, 8, 3, 0.15, 0); g.setEnabled(on); if (heed) q.heedGates(v.body); v.teleport(0, 0, 0, 0, 25); for (let t = 0; t < 1.5; t += DT) { v.update(DT); q.step(); v.read(); } const z = v.pos.z; q.dispose(); return z; };
    expect(await go(true, true)).toBeLessThan(20); expect(await go(false, true)).toBeGreaterThan(25); expect(await go(true, false)).toBeGreaterThan(25);
  });
});
