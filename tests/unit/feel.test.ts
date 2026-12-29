import { describe, expect, it } from 'vitest';
import { keyRate } from '@/engine/input/Input';
import { clamp } from '@/shared/random';
import { VEHICLES } from '@/vehicles/config/specs';
import { Surface, newHit, newPoint } from '@/world/roads/RoadNetwork';
import { ChunkBuilder } from '@/world/streaming/buildChunk';
import { CHUNK } from '@/world/types';
import { DT, car, flat, loadNet } from './helpers';

const ids = VEHICLES.map((v) => v.id);
type C = Awaited<ReturnType<typeof car>>;
/** Metros hasta detenerse desde 144 km/h, tras preparar la situación. */
async function stop(id: string, prep: (c: C) => void): Promise<number> { const c = await car(id); c.v.teleport(0, 0, 0, 0, 40); prep(c); let d = 0; c.run(12, () => { d += c.v.speed * DT; return c.v.speed < 0.6; }); expect(c.v.speed, `${id} no se detiene`).toBeLessThan(0.7); c.w.dispose(); return d; }

describe('frenos', () => {
  it.each(ids)('%s: frena igual con el gas pisado y casi igual en curva', async (id) => {
    const straight = await stop(id, (c) => { c.v.input.brake = 1; }); expect(straight).toBeLessThan(45);
    expect(await stop(id, (c) => { Object.assign(c.v.input, { brake: 1, throttle: 1 }); })).toBeLessThan(straight * 1.1);
    expect(await stop(id, (c) => { c.v.input.steer = 1; c.run(0.6); c.v.input.brake = 1; })).toBeLessThan(straight * 1.15);
    expect(await stop(id, (c) => { Object.assign(c.v.input, { steer: 1, throttle: 1, handbrake: true }); c.run(0.5); Object.assign(c.v.input, { throttle: 0, handbrake: false, brake: 1 }); })).toBeLessThan(straight * 1.15);
  });
});
describe('dirección', () => {
  it('con teclas responde rápido a cualquier velocidad y cruza más rápido de lo que entra', () => { for (const v of [10, 40, 80]) { let s = 0, t = 0; while (s < 0.45) { s = clamp(s + keyRate(s, v) * DT, -1, 1); t += DT; } expect(t).toBeLessThan(0.08); while (s < 1) { s = clamp(s + keyRate(s, v) * DT, -1, 1); t += DT; } expect(t).toBeLessThan(0.3); expect(keyRate(-1, v)).toBeGreaterThan(keyRate(0, v)); } });
  it.each(['ccx', 'jesko-attack', 'bugatti-chiron'])('%s: a 280 km/h gira con peso, no sobre rieles', async (id) => { const { v, run } = await car(id); v.teleport(0, 0, 0, 0, 78); Object.assign(v.input, { throttle: 0.5, steer: 1 }); run(1.5); const g = (v.ang.y * v.speed) / 9.81; expect(g).toBeGreaterThan(1.2); expect(g).toBeLessThan(3); });
});
describe('reversa', () => {
  it.each(ids)('%s: arranca con fuerza, tiene tope y gira sin trompos', async (id) => { const { v, w, run } = await car(id); v.input.brake = 1; run(2); expect(-v.forward).toBeGreaterThan(9); run(5); expect(-v.forward).toBeGreaterThan(15); expect(-v.forward).toBeLessThan(25.5); v.input.steer = 1; run(1.5); expect(v.upright).toBeGreaterThan(0.97); expect(Math.abs(v.lateral)).toBeLessThan(9); Object.assign(v.input, { steer: 0, brake: 0, throttle: 1 }); expect(run(4, () => v.forward > 1), 'no vuelve a avanzar').toBeLessThan(3.9); w.dispose(); });
});
describe('peso', () => {
  it('en el aire cae más rápido que en caída libre', async () => { const { v, run } = await car('ccx', flat(Surface.Asphalt, () => -8)); let t = 0; v.teleport(0, 0, 0, 0, 30); run(3, (q) => { t = q; return v.wheels[0]!.ground; }); expect(t).toBeLessThan(Math.sqrt((2 * 8) / 9.81) * 0.85); });
  it('salirse a fondo por cualquier parte del mapa no lanza ni vuelca el auto', async () => {
    const net = loadNet(), b = new ChunkBuilder(net), W = net.world, nx = Math.ceil(((W.cols - 1) * W.cell) / CHUNK), nz = Math.ceil(((W.rows - 1) * W.cell) / CHUNK), cache = new Map<number, Float32Array>(), pt = newPoint(), h = newHit(); let seed = 7, n = 0, high = 0, tilted = 0, kick = 0; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 150; k++) {
      const e = Math.floor(rnd() * net.edges.length), E = net.edges[e]!; if (E.length < 60) continue; net.pointAt(e, 20 + rnd() * (E.length - 40), pt); const hd = Math.atan2(pt.tx, pt.tz) + (rnd() - 0.5) * 1.4, kmh = 90 + rnd() * 190, { v, w } = await car(['ccx', 'bmw-m3-gtr', 'jesko-attack', 'bmw-m3-e30'][k % 4]!, net), ci = Math.floor((pt.x - W.minX) / CHUNK), cj = Math.floor((pt.z - W.minZ) / CHUNK);
      for (let x = Math.max(0, ci - 1); x <= Math.min(nx - 1, ci + 1); x++) for (let z = Math.max(0, cj - 1); z <= Math.min(nz - 1, cj + 1); z++) { const id = x * 1000 + z; let c = cache.get(id); if (!c) cache.set(id, (c = b.near(x, z).colliders)); if (c.length) w.addStatic(id, c, pt.x, pt.z); } for (let q = 0; q < 6; q++) w.focus([pt]);
      v.teleport(pt.x, pt.y, pt.z, hd, kmh / 3.6); v.input.throttle = 1; v.input.steer = rnd() < 0.4 ? (rnd() - 0.5) * 2 : 0; let top = 0, up = 1, air = false; const slope: number[][] = []; for (let t = 0; t < 3.5; t += DT) { v.update(DT); w.step(); v.read(); net.ground(v.pos.x, v.pos.z, v.pos.y, h); top = Math.max(top, v.pos.y - h.y); /* pegado a una ladera muy parada no es volcar: se descuenta lo que se inclina el suelo que pisa */ up = Math.min(up, v.airborne ? v.upright : v.upright + 1 - h.ny); slope.push([h.nx, h.ny, h.nz]); if (slope.length > 24) slope.shift(); /* contra la pendiente de la que venía (0,2 s) */ if (v.airborne && !air && t > 0.05) kick = Math.max(kick, Math.min(...slope.map((q) => v.vel.x * q[0]! + v.vel.y * q[1]! + v.vel.z * q[2]!))); air = v.airborne; } w.dispose(); n++; if (top > 1) high++; if (up < 0.6) tilted++;
    }
    expect(n).toBeGreaterThan(100); expect(tilted).toBe(0); expect(high / n).toBeLessThan(0.08); expect(kick, 'velocidad con que el suelo despide al auto (m/s)').toBeLessThan(5); // saltar una loma vale; que el piso lo dispare, no
  }, 90000);
});
