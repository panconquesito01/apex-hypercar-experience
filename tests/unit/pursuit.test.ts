import * as THREE from 'three';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Rng } from '@/shared/random';
import { PhysicsWorld, initPhysics } from '@/physics/PhysicsWorld';
import { VehicleBody } from '@/physics/VehicleBody';
import { DRIVE, STARTER, tuned, defaultBuild } from '@/vehicles/config/specs';
import { shapeOf } from '@/vehicles/shape';
import { RoadGraph } from '@/world/roads/RoadGraph';
import { TrafficSystem } from '@/gameplay/traffic/TrafficSystem';
import { HIDE_RATE, LEVELS, PoliceSystem, insideHideout } from '@/gameplay/police/PoliceSystem';
import { Breakers } from '@/gameplay/police/Breakers';
import { Pulse, PULSE_SCALE } from '@/engine/core/Pulse';
import { DEMANDS, checks, claim, coolOthers, deal, demandsMet, heatAfter, impounded, recordMarks, strike } from '@/gameplay/progression/league';
import { SAVE_VERSION, migrate, newProfile, sanitizeProfile } from '@/gameplay/progression/profile';
import { EVENTS, RIVALS } from '@/gameplay/races/data';
import type { PursuitReport } from '@/shared/contracts';
import { existsSync, readFileSync } from 'node:fs';
import { POLICE_CARS } from '@/gameplay/police/PoliceCars';
import { DT, car, loadNet, manifests } from './helpers';

const net = loadNet(), graph = new RoadGraph(net), never = (): boolean => false;
const report = (o: Partial<PursuitReport> = {}): PursuitReport => ({ duration: 0, level: 1, bounty: 0, cost: 0, taken: 0, paint: 0, blocks: 0, spikes: 0, breakers: 0, infractions: 0, ...o });
beforeAll(() => initPhysics());
/** Azar repetible: SEED=n prueba otra partida. */
beforeEach(() => { const r = new Rng(Number(process.env.SEED ?? 7)); vi.spyOn(Math, 'random').mockImplementation(() => r.next()); });
/** Jugador en una avenida con policía real sobre el mapa real, sin tráfico. */
function scene(): { p: VehicleBody; pol: PoliceSystem; w: PhysicsWorld; news: string[]; run(s: number, each?: (t: number) => boolean | void): void } {
  const w = new PhysicsWorld(DT), traffic = new TrafficSystem(net, graph, w, new THREE.MeshBasicMaterial()); traffic.enabled = false; const pol = new PoliceSystem(net, graph, w, traffic), p = new VehicleBody(w, net, shapeOf(manifests().find((m) => m.id === 'ccx')!), DRIVE.get('ccx')!), news: string[] = []; pol.onNews = (t) => news.push(t);
  const e = net.edges.find((x) => x.cls === 'highway' && x.length > 900)!, q = net.pointAt(e.id, 200, { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, bank: 0 }); p.teleport(q.x - q.tz * 5, q.y, q.z + q.tx * 5, Math.atan2(q.tx, q.tz)); let t = 0;
  return { p, pol, w, news, run: (s, each) => { for (let k = 0; k < s; k += DT) { t += DT; p.update(DT); pol.step(DT, t, p, [], never); w.contacts.length = 0; w.step(); p.read(); for (const u of pol.units) u.body.read(); if (each?.(k) === true) break; } } };
}

describe('persecución', () => {
  it('agotada la primera oleada, avisa, cuenta y manda otra completa', () => {
    const { pol, p, run, news } = scene(); pol.start(2, p.pos.x, p.pos.z); let peak = 0; run(24, () => { peak = Math.max(peak, pol.units.length); return peak >= LEVELS[2].units; }); expect(peak).toBe(LEVELS[2].units);
    for (const u of pol.units) u.health = 0; run(0.2); expect(pol.hud.taken).toBe(LEVELS[2].units); expect(pol.hud.cost).toBeGreaterThanOrEqual(LEVELS[2].units * LEVELS[2].cost); run(0.5); expect(pol.hud.backup).toBeGreaterThan(0); expect(news).toContain('Pidieron refuerzos'); pol.hud.backup = 0.05; pol.hud.bust = 0; run(12, () => { pol.hud.bust = 0; return pol.hud.units > 0; }); expect(news).toContain('Llegaron los refuerzos'); expect(pol.hud.units).toBeGreaterThan(0); pol.clear();
  });
  it('una patrulla destruida desaparece sola a los pocos segundos y sigue contando', () => {
    const { pol, p, run } = scene(); pol.start(1, p.pos.x, p.pos.z); run(20, () => pol.units.length > 0); const u = pol.units[0]!; u.body.teleport(p.pos.x + Math.sin(p.heading) * 20, p.pos.y, p.pos.z + Math.cos(p.heading) * 20, p.heading); u.health = 0; const keep = (): void => { pol.hud.bust = 0; }; run(5, keep); expect(u.state).toBe('DISABLED'); expect(pol.units).toContain(u); run(4, keep); expect(pol.units).not.toContain(u); expect(pol.hud.taken).toBe(1); pol.clear();
  });
  it('desde el nivel 3 llegan camionetas de frente que pesan más y van contra el jugador', () => {
    const { pol, p, run } = scene(); p.input.throttle = 0.6; pol.start(3, p.pos.x, p.pos.z); Object.assign(pol, { ramT: 2 }); let ram: (typeof pol.units)[number] | undefined, d0 = 0, near = 1e9; run(40, () => { p.input.throttle = p.speed < 34 ? 0.7 : 0; pol.hud.bust = 0; ram ??= pol.units.find((u) => u.state === 'RAM'); if (!ram) return; const d = Math.hypot(ram.body.pos.x - p.pos.x, ram.body.pos.z - p.pos.z); d0 ||= d; near = Math.min(near, d); return near < 12; }); expect(ram).toBeDefined(); expect(ram!.body.mass).toBeGreaterThan(2400); expect(d0).toBeGreaterThan(120); expect(near).toBeLessThan(40); pol.clear();
  });
  it('en el nivel 4 aparece el helicóptero: te ve sin patrullas cerca, menos bajo techo', () => {
    const { pol, p, w } = scene(); pol.start(4, p.pos.x, p.pos.z); let t = 0, lone = false, lost = false; const go = (s: number, roof: boolean): void => { for (let k = 0; k < s; k += DT) { t += DT; p.update(DT); pol.hud.bust = 0; if (lone) Object.assign(pol, { pool: 0 }); pol.step(DT, t, p, [], never, roof); w.step(); p.read(); for (const u of pol.units) u.body.read(); lost ||= pol.hud.state === 'searching'; } };
    go(20, false); expect(pol.heli.on).toBe(true); lost = false; const drop = (): void => { lone = true; Object.assign(pol, { pool: 0, ramT: 99, blockT: 99, contactMade: true }); pol.hud.backup = 60; for (const u of pol.units) u.body.teleport(p.pos.x + 900, 0, p.pos.z, 0); }; drop(); go(5, false); expect(pol.hud.state).toBe('pursuit'); expect(lost).toBe(false); drop(); go(4, true); expect(lost).toBe(true); pol.clear();
  });
  it('el enfriamiento corre más rápido escondido en un estacionamiento', () => {
    const time = (hide: boolean): number => { const { pol, p, w } = scene(), h = pol.hideouts[0]!; expect(insideHideout(h, h.x, h.z)).toBe(true); pol.start(1, p.pos.x, p.pos.z); Object.assign(pol, { contactMade: true, pool: 0 }); pol.clear.bind(pol); while (pol.units.length) { pol.units.pop()!.body.dispose(); } p.teleport(hide ? h.x : h.x + 900, h.y, hide ? h.z : h.z + 900, 0); let t = 0, done = 0; pol.onEscape = () => { done = t; }; while (!done && t < 60) { t += DT; pol.step(DT, t, p, [], never); w.step(); p.read(); } expect(done).toBeGreaterThan(0); return done; };
    const open = time(false), hidden = time(true); expect(open - 2.2).toBeCloseTo(LEVELS[1].evade, 0); expect((open - 2.2) / (hidden - 2.2)).toBeGreaterThan(HIDE_RATE * 0.8);
  });
  it('las faltas se anotan una vez y un auto fichado arranca con su alerta', () => { const { pol, p } = scene(); pol.base = 3.4; pol.start(1, p.pos.x, p.pos.z); expect(pol.hud.level).toBe(3); pol.fault('speed'); pol.fault('speed'); pol.property(40); expect(pol.hud.infractions).toBe(2); expect(pol.hud.cost).toBeGreaterThan(0); pol.clear(); expect(pol.hud.cost).toBe(0); });
});

describe('estructuras derribables', () => {
  it('están repartidas y junto a la calle', () => { const b = new Breakers(net, null); expect(b.sites.length).toBeGreaterThanOrEqual(14); for (const s of b.sites) { const o = { edge: -1, s: 0, lat: 0, dist: 0, y: 0 }; expect(net.nearest(s.x, s.z, s.y, 30, o)).toBe(true); expect(o.dist).toBeGreaterThan(6); expect(o.dist).toBeLessThan(15); const [u] = Breakers.local(s, s.x + Math.sin(s.h), s.z + Math.cos(s.h)); expect(u).toBeCloseTo(1, 3); net.nearest(s.x + Math.sin(s.h) * 6, s.z + Math.cos(s.h) * 6, s.y, 30, o); expect(o.dist).toBeLessThan(6); } });
  it('chocar la base la tira sobre la calle, aplasta al que viene detrás y vuelve a levantarse', async () => {
    const b = new Breakers(net, null), s = b.sites[0]!, me = (await car('ccx')).v, cop = (await car('ccx')).v, far = (await car('ccx')).v; me.teleport(s.x, s.y, s.z, 0, 4); const f = Math.sin(s.h), g = Math.cos(s.h); cop.teleport(s.x + f * 7, s.y, s.z + g * 7, 0); far.teleport(s.x + f * 7 + g * 30, s.y, s.z + g * 7 - f * 30, 0);
    const go = (t: number): Set<unknown> => { const o = new Set<unknown>(); for (let k = 0; k < t; k += DT) for (const x of b.step(DT, me, [cop, far], never, false)) o.add(x); return o; }; go(0.5); expect(s.state).toBe('up'); me.teleport(s.x, s.y, s.z, 0, 20); me.speed = 20; const hit = go(1.5); expect(s.state).toBe('down'); expect(hit.has(cop)).toBe(true); expect(hit.has(far)).toBe(false); me.teleport(s.x + 400, s.y, s.z, 0); go(12); expect(s.state).toBe('gone'); go(91); expect(s.state).toBe('up');
  });
});

describe('pulso', () => {
  it('frena el mundo, se agota en unos cinco segundos y se recarga solo en movimiento', () => { const p = new Pulse(); expect(p.toggle(30)).toBe(true); let t = 0, k = 1; while (p.on && t < 20) { k = Math.min(k, p.update(DT, 30, true)); t += DT; } expect(k).toBeCloseTo(PULSE_SCALE, 2); expect(t).toBeGreaterThan(4.5); expect(t).toBeLessThan(5.5); expect(p.toggle(30)).toBe(false); for (let i = 0; i < 1200; i++) p.update(DT, 0, true); expect(p.level).toBe(0); for (let i = 0; i < 1200; i++) p.update(DT, 60, true); expect(p.level).toBeGreaterThan(0.4); });
  it('el auto aguanta mejor un golpe', async () => { const hit = async (heft: number): Promise<number> => { const { v, w } = await car('ccx'), o = new VehicleBody(w, net, v.shape, DRIVE.get('ccx')!); Object.assign(o, { net: (v as unknown as { net: unknown }).net }); v.teleport(0, 0, 0, 0, 40); o.teleport(0, 0, 8, Math.PI / 2); for (let i = 0; i < 60; i++) { v.update(DT); o.update(DT); w.contacts.length = 0; w.step(); if (w.contacts.length) v.heft = heft; v.read(); o.read(); } return v.speed; }; expect(await hit(0.72)).toBeGreaterThan((await hit(0)) + 4); });
});

describe('APEX League', () => {
  it('cada rival pide carreras, botín e hitos alcanzables', () => { for (const r of RIVALS) { const d = DEMANDS[r.id]!; expect(d.wins).toBeLessThanOrEqual(EVENTS.filter((e) => !e.rivalId && e.requiredReputation <= r.requiredReputation).length); const p = newProfile(); expect(demandsMet(r.id, p)).toBe(false); for (const e of EVENTS) p.completed[e.id] = { best: 1, medal: 1, wins: 1 }; p.stats.bounty = d.bounty; for (const [k, n] of d.marks) p.marks[k] = n; expect(checks(r.id, p).filter((c) => !c.ok)).toEqual([]); expect(demandsMet(r.id, p)).toBe(true); } });
  it('un rival ya vencido no vuelve a pedir nada', () => { const p = newProfile(); p.defeatedRivals.push('reina'); expect(demandsMet('reina', p)).toBe(true); });
  it('las marcas guardan solo el mejor valor', () => { const p = newProfile(); expect(recordMarks(p, report({ duration: 80.6, taken: 2 }))).toEqual(['time', 'taken']); expect(recordMarks(p, report({ duration: 40, taken: 3 }))).toEqual(['taken']); expect(p.marks).toEqual({ time: 80, taken: 3 }); });
  it('la alerta sube con el auto usado y baja al correr con otro', () => { const p = newProfile(); p.heat = { ccx: heatAfter(0, 3), regera: 1 }; expect(p.heat.ccx).toBeGreaterThan(2); coolOthers(p, 'regera'); expect(p.heat.ccx).toBeLessThan(2.1); expect(p.heat.regera).toBe(1); expect(heatAfter(5, 5)).toBe(5); });
  it('a la tercera captura el auto se incauta y siempre queda uno para manejar', () => { const p = newProfile(); p.owned.push('regera'); p.vehicle = 'regera'; expect(strike(p, 'regera')).toBe(false); strike(p, 'regera'); expect(strike(p, 'regera')).toBe(true); expect(p.vehicle).toBe(STARTER); for (let i = 0; i < 3; i++) strike(p, STARTER); expect(impounded(p, STARTER)).toBe(false); expect(p.vehicle).toBe(STARTER); });
  it('las fichas: seis, tres tapadas, y cada una entrega lo que dice', () => { const c = deal({ alias: 'Atlas', vehicle: 'jesko-absolut' }, 52000, () => 0.4); expect(c).toHaveLength(6); expect(c.filter((q) => q.hidden)).toHaveLength(3); const p = newProfile(); p.heat = { [p.vehicle]: 3 }; for (const q of c) expect(claim(p, q).length).toBeGreaterThan(5); expect(p.owned).toContain('jesko-absolut'); expect(p.heat).toEqual({}); expect(p.tokens).toEqual({ pardon: 1, release: 1 }); expect(p.credits).toBeGreaterThan(6000); expect(Object.values(p.builds[p.vehicle]!.upgrades).reduce<number>((a, b) => a + b, 0)).toBe(1); });
  it('una partida v3 gana los campos nuevos y los valores raros se limpian', () => { const { heat: _h, strikes: _s, marks: _m, tokens: _t, ...old } = newProfile(); void _h; void _s; void _m; void _t; const s = migrate({ app: 'apex-hypercar', version: 3, profile: { ...old, credits: 900 }, settings: {}, world: {} }); expect(s.version).toBe(SAVE_VERSION); expect(s.profile.owned).toContain('ccx'); expect(s.profile).toMatchObject({ credits: 900, heat: {}, strikes: {}, marks: {}, tokens: { pardon: 0, release: 0 } }); const q = sanitizeProfile({ heat: { ccx: 99, x: 2 }, strikes: { ccx: -1 }, marks: { time: 5, otro: 8 }, tokens: { pardon: 1e9 } }); expect(q.heat).toEqual({ ccx: 5 }); expect(q.strikes).toEqual({}); expect(q.marks).toEqual({ time: 5 }); expect(q.tokens.pardon).toBe(99); });
});
it('aerodinámica, nitro y turbo cambian el auto a cambio de algo', () => { const at = (s: object) => { const b = defaultBuild('ccx'); Object.assign(b.setup, s); return tuned(DRIVE.get('ccx')!, b); }, o = at({}); expect(at({ aero: 1 }).downforce).toBeGreaterThan(o.downforce); expect(at({ aero: 1 }).topSpeed).toBeLessThan(o.topSpeed); expect(at({ nitro: 1 }).nitroPush!).toBeGreaterThan(1); expect(at({ nitro: 1 }).nitro).toBeLessThan(o.nitro); expect(at({ turbo: 1 }).torquePeak).toBeGreaterThan(at({ turbo: -1 }).torquePeak); });
it('las medidas de las patrullas coinciden con sus modelos y el detalle baja con la distancia', () => { const m = JSON.parse(readFileSync('public/assets/police/manifest.json', 'utf8')); for (const k of ['sedan', 'suv'] as const) { expect(existsSync(`public/assets/police/${k}.glb`)).toBe(true); for (const p of ['l', 'wheel', 'axF', 'axR', 'track'] as const) expect(POLICE_CARS[k][p]).toBeCloseTo(m[k][p], 2); const [a, b, c] = m[k].tris; expect(a).toBeLessThan(24000); expect(b).toBeLessThan(a / 1.8); expect(c).toBeLessThan(2000); expect(m[k].source.license).toContain('CC-BY'); } });
