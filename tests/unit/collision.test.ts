import { describe, expect, it } from 'vitest';
import { PhysicsWorld, initPhysics } from '@/physics/PhysicsWorld';
import { VehicleBody } from '@/physics/VehicleBody';
import { DRIVE } from '@/vehicles/config/specs';
import { DentSet } from '@/vehicles/dents';
import { shapeOf } from '@/vehicles/shape';
import { CK } from '@/world/roads/roadMesh';
import { CarDecals, Particles } from '@/rendering/effects/Effects';
import { Scrapes, scrapeRate } from '@/rendering/effects/Scrapes';
import { DT, flat, manifests } from './helpers';

interface Result { out: number; back: number; yaw: number; top: number; spin: number; side: number }
/** Lanza un auto a `kmh` hacia +Z contra cajas y devuelve lo que pasa en los 2 s siguientes, sin tocar los mandos. */
async function crash(kmh: number, boxes: number[][], opt: { x?: number; heading?: number; id?: string; other?: boolean } = {}): Promise<Result & { o: Result | null }> {
  await initPhysics(); const w = new PhysicsWorld(DT), net = flat(), make = (id: string): VehicleBody => new VehicleBody(w, net, shapeOf(manifests().find((m) => m.id === id)!), DRIVE.get(id)!);
  const v = make(opt.id ?? 'bmw-m3-gtr'), o = opt.other ? make('bmw-m5-cs') : null, h0 = opt.heading ?? 0; if (boxes.length) { w.addStatic(1, Float32Array.from(boxes.flat()), 0, 0); w.focus([{ x: 0, z: 0 }]); } v.teleport(opt.x ?? 0, 0, -20, h0, kmh / 3.6); o?.teleport(0, 0, 4, Math.PI / 2, 0);
  const track = (b: VehicleBody, h: number): { r: Result; step(): void } => { const r: Result = { out: 0, back: 0, yaw: 0, top: 0, spin: 0, side: 0 }; let last = h, turn = 0; return { r, step() { const d = Math.atan2(Math.sin(b.heading - last), Math.cos(b.heading - last)); last = b.heading; turn += d; r.yaw = Math.max(r.yaw, Math.abs(turn)); r.top = Math.max(r.top, b.pos.y); r.spin = Math.max(r.spin, Math.abs(b.ang.y)); r.back = Math.min(r.back, b.vel.z); r.out = Math.hypot(b.vel.x, b.vel.z); r.side = Math.max(r.side, Math.abs(b.pos.x)); } }; };
  const a = track(v, h0), c = o ? track(o, Math.PI / 2) : null; for (let t = 0; t < 2 + 20 / (kmh / 3.6); t += DT) { v.update(DT); o?.update(DT); w.step(); v.read(); o?.read(); a.step(); c?.step(); } const res = { ...a.r, o: c?.r ?? null }; w.dispose(); return res;
}
const wall = (x: number, hx: number, kind: number = CK.Building): number[] => [x, 1.5, 1, hx, 2, 0.5, 0, kind], side = (kind: number): number[] => [2.2, 0.6, 0, 0.2, 0.8, 60, 0, kind];
describe('choques', () => {
  it('de frente: se detiene sin rebotar como pelota', async () => { const r = await crash(100, [wall(0, 8)]); expect(-r.back).toBeLessThan(2.6); expect(r.out).toBeLessThan(2.6); expect(r.top).toBeLessThan(0.4); });
  it('golpear descentrado hace girar el auto', async () => { const tree = await crash(80, [[0.6, 1.5, 1, 0.2, 2, 0.2, 0, CK.Tree]]), corner = await crash(100, [wall(-3.6, 3)]); expect(tree.yaw).toBeGreaterThan(0.55); expect(corner.yaw).toBeGreaterThan(0.8); });
  it('rozar una barrera quita velocidad pero no detiene ni voltea', async () => { const r = await crash(120, [side(CK.Barrier)], { heading: 0.2 }); expect(r.out).toBeGreaterThan(22); expect(r.out).toBeLessThan(30); expect(r.top).toBeLessThan(0.4); });
  it('chocar a otro auto lo empuja y lo hace girar', async () => { const s = await crash(80, [], { other: true, x: 1.4 }); expect(s.o!.yaw).toBeGreaterThan(0.8); expect(s.o!.out).toBeGreaterThan(1.5); expect(s.out).toBeLessThan(12); });
  it('el aturdimiento se pasa y manejar sin golpes nunca lo activa', async () => {
    await initPhysics(); const w = new PhysicsWorld(DT), v = new VehicleBody(w, flat(), shapeOf(manifests().find((m) => m.id === 'ccx')!), DRIVE.get('ccx')!); v.teleport(0, 0, 0, 0, 30); let peak = 0; for (let t = 0; t < 6; t += DT) { v.input.throttle = t < 3 ? 1 : 0; v.input.brake = t > 4 ? 1 : 0; v.input.steer = Math.sin(t * 2); v.input.handbrake = t > 3 && t < 3.4; v.update(DT); w.step(); v.read(); peak = Math.max(peak, v.shock); } expect(peak).toBe(0);
    v.shock = 1; for (let t = 0; t < 1.5; t += DT) { v.update(DT); w.step(); v.read(); } expect(v.shock).toBe(0);
    v.teleport(0, 0, 0, 0, 20); v.strike(v.pos.x, v.pos.z + 2, 130); w.step(); v.read(); expect(v.vel.z).toBeGreaterThan(15); expect(v.vel.z).toBeLessThan(19.5); w.dispose();
  });
  it('abolladuras: crecen con el golpe, se acumulan cerca y se reparan', () => { const d = new DentSet(); d.add(0, 0.5, 2, 0, 0, -1, 1); expect(d.total).toBe(0); d.add(0, 0.5, 2, 0, 0, -1, 6); const a = d.total; expect(a).toBeGreaterThan(0.05); d.add(0.1, 0.5, 2, 0, 0, -1, 12); expect(d.n.value).toBe(1); expect(d.total).toBeGreaterThan(a); for (let i = 0; i < 30; i++) d.add(i, 0.5, 0, 1, 0, 0, 20); expect(d.n.value).toBe(8); for (const q of d.dir.value) expect(q.w).toBeLessThanOrEqual(0.38); d.clear(); expect(d.total).toBe(0); });
});

describe('chispas al rayarse', () => {
  /** Lanza el auto contra un lateral y cuenta chispas y virutas por separado. */
  async function graze(kind: number, heading: number, kmh: number): Promise<{ spark: number; chip: number; touch: number; x: number }> {
    await initPhysics(); const w = new PhysicsWorld(DT), v = new VehicleBody(w, flat(), shapeOf(manifests().find((m) => m.id === 'bmw-m3-gtr')!), DRIVE.get('bmw-m3-gtr')!), n = { spark: 0, chip: 0, touch: 0, x: 0 };
    const fake = { density: 1, emit: (k: 'spark' | 'chip', x: number) => { n[k]++; n.x += x; } } as unknown as Particles, S = new Scrapes(w, fake); w.addStatic(1, Float32Array.from(side(kind)), 0, 0); w.focus([{ x: 0, z: 0 }]); v.teleport(0, 0, -20, heading, kmh / 3.6);
    for (let t = 0; t < 1.5; t += DT) { v.input.steer = heading > 0 ? 0.25 : 0; v.input.throttle = 1; v.update(DT); w.step(); v.read(); S.begin(); if (S.step(DT, v, v.pos, true) > 0) n.touch++; } w.dispose(); n.x /= Math.max(1, n.spark + n.chip); return n;
  }
  it('raspar un muro suelta chispas seguidas y justo donde toca', async () => { const r = await graze(CK.Barrier, 0.08, 90); expect(r.touch).toBeGreaterThan(15); expect(r.spark).toBeGreaterThan(40); expect(r.chip).toBe(0); expect(r.x).toBeGreaterThan(1.8); expect(r.x).toBeLessThan(2.2); });
  it('sin tocar nada no hay chispas; un árbol suelta virutas', async () => { expect((await graze(CK.Barrier, 0, 90)).spark).toBe(0); const t = await graze(CK.Tree, 0.08, 90); expect(t.spark).toBe(0); expect(t.chip).toBeGreaterThan(0); });
  it('más rápido, más chispas, con tope; parado, ninguna', () => { expect(scrapeRate(1)).toBe(0); expect(scrapeRate(30)).toBeGreaterThan(scrapeRate(8)); expect(scrapeRate(500)).toBe(420); });
  it('el resplandor se apaga solo', async () => { await initPhysics(); const w = new PhysicsWorld(DT); let g = 0; const S = new Scrapes(w, { density: 1, emit: () => undefined } as unknown as Particles), d = { glow: () => { g++; } } as unknown as CarDecals; S.burst(0, 0, 0, 1, 0, 0, 0, 5, 0); for (let i = 0; i < 60; i++) S.draw(d, 1 / 60); expect(g).toBeGreaterThan(1); expect(g).toBeLessThan(8); w.dispose(); });
});
