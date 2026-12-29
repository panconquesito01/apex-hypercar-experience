import { describe, expect, it } from 'vitest';
import { sanitizeBuild } from '@/gameplay/progression/profile';
import { cleanBuild as netBuild } from '@/net/protocol';
import type { CarSetup, VehicleBuild } from '@/shared/contracts';
import { CHARACTER } from '@/vehicles/config/character';
import { DRIVE, type DriveSpec, STOCK_SETUP, VEHICLES, defaultBuild, tuned } from '@/vehicles/config/specs';
import { distance, render, rms, timbre } from '../voices';
import { car } from './helpers';

const withSetup = (id: string, s: Partial<CarSetup>): VehicleBuild => ({ ...defaultBuild(id), setup: { ...STOCK_SETUP, ...s } });
const pairs = VEHICLES.flatMap((a, i) => VEHICLES.slice(i + 1).map((b) => [a.id, b.id] as const));

describe('cada auto es distinto', () => {
  it('ninguna pareja comparte manejo, motor ni descripción', () => {
    expect(Object.keys(CHARACTER).sort()).toEqual(VEHICLES.map((v) => v.id).sort());
    for (const k of ['trait', 'engine'] as const) expect(new Set(VEHICLES.map((v) => v[k])).size).toBe(163);
    for (const [a, b] of pairs) {
      const p = CHARACTER[a]!.feel, q = CHARACTER[b]!.feel, keys = Object.keys(p) as (keyof typeof p)[];
      expect(keys.filter((k) => Math.abs(p[k] - q[k]) > 0.01 * Math.abs(p[k])).length, `${a} / ${b}`).toBeGreaterThanOrEqual(5);
    }
  });
  it('conducidos igual, dan resultados distintos', async () => {
    const out: Record<string, number[]> = {};
    for (const { id } of VEHICLES) { const { v, run } = await car(id); v.teleport(0, 0, 0, 0, 30); Object.assign(v.input, { throttle: 1, steer: 1, handbrake: true }); run(0.35); v.input.handbrake = false; run(1.2); out[id] = [v.pos.x, v.pos.z, v.speed, Math.abs(v.driftAngle) * 20]; }
    for (const [a, b] of pairs) expect(Math.hypot(...out[a]!.map((x, i) => x - out[b]![i]!)), `${a} / ${b}`).toBeGreaterThan(0.15);
  }, 60000);
});

describe('voz de cada motor (sintetizador real)', () => {
  const states = [[0, 0], [0.45, 0.6], [0.9, 1]] as const;
  const wave = new Map(VEHICLES.map(({ id }) => [id, states.map(([r, l]) => render(DRIVE.get(id)!.audio, r, l))]));
  const T = new Map([...wave].map(([id, w]) => [id, w.map(timbre)]));
  const gap = (a: number[][], b: number[][]): number => a.reduce((s, x, i) => s + distance(x, b[i]!), 0) / a.length;
  it('suenan sin valores inválidos y con volumen parecido', () => {
    for (const [id, w] of wave) { expect(w.every((x) => x.every(Number.isFinite)), id).toBe(true); const full = 20 * Math.log10(rms(w[2]!)); expect(full, id).toBeGreaterThan(-11); expect(full, id).toBeLessThan(1); expect(rms(w[0]!), id).toBeGreaterThan(0.015); }
  });
  it('dos autos cualesquiera se diferencian mucho más que un auto consigo mismo', () => {
    let self = 0;
    for (const id of ['ccx', 'ferrari-enzo', 'bugatti-chiron']) self = Math.max(self, gap(T.get(id)!, states.map(([r, l]) => timbre(render(DRIVE.get(id)!.audio, r, l, 2).slice(SR_SKIP)))));
    for (const [a, b] of pairs) expect(gap(T.get(a)!, T.get(b)!), `${a} / ${b}`).toBeGreaterThan(Math.max(2, self * 2));
  });
});
const SR_SKIP = 24000;

describe('ajustes del jugador', () => {
  it('de fábrica no cambian nada y cada uno mueve lo suyo', () => {
    const base = DRIVE.get('ccx')!, at = (s: Partial<CarSetup>) => tuned(base, withSetup('ccx', s));
    expect(at({})).toEqual({ ...base, nitroPush: 1, gears: at({}).gears }); at({}).gears.forEach((g, i) => expect(g).toBeCloseTo(base.gears[i]!));
    expect(at({ steering: 1 }).turn).toBeGreaterThan(base.turn); expect(at({ steering: 1 }).response).toBe(base.response); expect(at({ response: 1 }).response).toBeGreaterThan(base.response); expect(at({ response: 1 }).turn).toBe(base.turn); expect(at({ brakes: 1 }).brakeFront).toBeGreaterThan(base.brakeFront); expect(at({ drift: 1 }).driftAngle).toBeGreaterThan(base.driftAngle);
    expect(at({ suspension: 1 }).spring).toBeGreaterThan(base.spring); expect(at({ gearing: -1 }).gears[0]!).toBeLessThan(base.gears[0]!);
  });
  it.each(['ccx', 'bmw-m4-csl', 'ferrari-f50', 'bugatti-chiron'])('%s: cada control hace lo que dice su descripción', async (id) => {
    const at = async (s: Partial<CarSetup>, speed: number) => { const c = await car(id); c.v.spec = tuned(DRIVE.get(id)!, withSetup(id, s)); c.v.teleport(0, 0, 0, 0, speed); return c; };
    const turn = async (s: Partial<CarSetup>, t: number): Promise<number> => { const { v, run } = await at(s, 33); Object.assign(v.input, { throttle: 0.4, steer: 1 }); run(t); return v.ang.y; };
    expect(await turn({ response: 1 }, 0.12)).toBeGreaterThan((await turn({ response: -1 }, 0.12)) * 1.25);
    const mid = await turn({}, 1.5); expect(await turn({ steering: 1 }, 1.5)).toBeGreaterThan(mid * 1.12); expect(await turn({ steering: -1 }, 1.5)).toBeLessThan(mid * 0.88);
    const wet = async (suspension: number): Promise<number> => { const { v, run } = await at({ suspension }, 33); v.wetness = 1; Object.assign(v.input, { throttle: 0.4, steer: 1 }); run(1.5); return v.ang.y; }; expect(await wet(-1)).toBeGreaterThan((await wet(1)) * 1.1);
    const stop = async (brakes: number, steer: number): Promise<[number, number]> => { const { v, run } = await at({ brakes }, 40); Object.assign(v.input, { brake: 1, steer }); if (steer) run(1.2); else run(9, () => v.forward < 1); return [v.pos.z, v.heading]; };
    expect((await stop(-1, 0))[0]).toBeGreaterThan((await stop(0, 0))[0] + 0.5); expect((await stop(-1, 0.6))[1]).toBeGreaterThan((await stop(1, 0.6))[1] * 1.1);
    const slide = async (drift: number): Promise<[number, number]> => { const { v, run } = await at({ drift }, 30); Object.assign(v.input, { throttle: 1, steer: 1, handbrake: true }); run(0.35); v.input.handbrake = false; run(2); return [Math.abs(v.driftAngle), v.speed]; }, wide = await slide(1), tight = await slide(-1);
    expect(wide[0]).toBeGreaterThan(tight[0] * 1.2); expect(wide[1]).toBeLessThan(tight[1]);
    const top = DRIVE.get(id)!.topSpeed, pull = async (gearing: number): Promise<[number, number]> => { const { v, run } = await at({ gearing }, top * 0.4); v.input.throttle = 1; const t = run(30, () => v.forward > top * 0.65); run(60); return [t, v.forward]; }, short = await pull(-1), long = await pull(1);
    expect(short[0]).toBeLessThan(long[0]); expect(short[1]).toBeLessThan(long[1] * 0.96);
  }, 60000);
  it.each(VEHICLES.map((v) => v.id))('%s: con los extremos sigue controlable', async (id) => {
    const pull = async (spec: DriveSpec): Promise<[number, number]> => { const { v, run } = await car(id); v.spec = spec; v.input.throttle = 1; run(20); return [v.forward, v.gear]; }, [stock] = await pull(DRIVE.get(id)!);
    for (const k of [-1, 1]) {
      const { v, run } = await car(id); v.spec = tuned(DRIVE.get(id)!, withSetup(id, { steering: k, response: k, brakes: k, drift: k, suspension: k, gearing: k }));
      v.teleport(0, 0, 0, 0, 33); Object.assign(v.input, { throttle: 0.6, steer: 1, handbrake: true }); let m = 0; run(1.5, () => { m = Math.max(m, Math.abs(v.driftAngle)); }); expect(m).toBeLessThan(1);
      Object.assign(v.input, { steer: 0, handbrake: false }); run(1.8); expect(Math.abs(v.driftAngle)).toBeLessThan(0.15);
      Object.assign(v.input, { throttle: 0, brake: 1 }); run(9, () => v.forward < 1); expect(Math.abs(v.driftAngle)).toBeLessThan(0.15); expect(v.upright).toBeGreaterThan(0.97);
      const [speed, gear] = await pull(v.spec); expect(speed).toBeGreaterThan(stock * 0.9); expect(speed).toBeLessThan(stock * 1.1); expect(gear).toBeGreaterThan(v.spec.gears.length === 1 ? 0 : 2); // marchas cortas o largas, sin quedarse atascado
    }
  }, 60000);
  it('se limpian al cargar una partida vieja o recibirlos por red', () => {
    const old = { ...defaultBuild('ccx') } as Partial<VehicleBuild>; delete old.setup;
    expect(sanitizeBuild('ccx', old).setup).toEqual(STOCK_SETUP); expect(netBuild(old).setup).toEqual(STOCK_SETUP);
    const bad = { ...old, setup: { steering: 9, brakes: 'x', drift: NaN, suspension: -4, gearing: 0.5 } };
    expect(sanitizeBuild('ccx', old).handling).toBe('grip'); for (const h of ['drift', 'x']) for (const f of [sanitizeBuild('ccx', { ...old, handling: h }), netBuild({ ...old, handling: h })]) expect(f.handling).toBe(h === 'drift' ? 'drift' : 'grip');
    for (const f of [sanitizeBuild('ccx', bad), netBuild(bad)]) expect(f.setup).toEqual({ ...STOCK_SETUP, steering: 1, suspension: -1, gearing: 0.5 });
  });
});
