import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Debris } from '@/rendering/effects/Debris';
import { Breakers, type Site } from '@/gameplay/police/Breakers';
import { BREAKER_CUTS, BREAKER_LENGTH, BREAKER_LIST, PARTS, breakerGeometry } from '@/gameplay/police/models';
import { HURT_MIN, hurtFor } from '@/gameplay/police/PoliceSystem';
import { Dispatcher, MEGA_REACH, RADIO_RANK, radioClarity, type RadioBook, type RadioClip, type RadioKey } from '@/gameplay/police/radioLines';

describe('patrullas con vida', () => {
  it('un roce no cuenta; entre tres y seis choques fuertes la destruyen; en niveles altos aguanta más', () => { expect(hurtFor(HURT_MIN, 1)).toBeLessThan(0.08); const n = (v: number, l: number): number => Math.ceil(1 / hurtFor(v, l)); expect(n(6, 1)).toBeGreaterThanOrEqual(3); expect(n(6, 1)).toBeLessThanOrEqual(6); expect(n(12, 1)).toBe(2); expect(hurtFor(6, 5)).toBeLessThan(hurtFor(6, 1)); });
});
describe('estructuras en tramos', () => {
  it('cada tramo tiene malla y arranca en su punto de quiebre', () => { for (const k of BREAKER_LIST) for (const i of PARTS) { const g = breakerGeometry(k, i); expect(g.index.length).toBeGreaterThan(30); expect(g.min[1]).toBeGreaterThan(-1.3); if (i === 2) expect(g.max[1] + BREAKER_CUTS[k][2]).toBeLessThan(BREAKER_LENGTH[k] + 1.2); expect(g.index.length / 3).toBeLessThan(9000); } });
  it('de pie queda recta; caída, los tramos siguen unidos, llegan a la calle y no se entierran', () => {
    const pose = (o: Partial<Site>): THREE.Vector3[] => { const out: THREE.Vector3[] = [], s = { id: 1, model: 'andamio', x: 0, y: 0, z: 0, h: 0, t: 0, angle: 0, state: 'up', ...o } as Site; Breakers.prototype.pose.call({} as Breakers, s, (i: number, p: THREE.Vector3, q: THREE.Quaternion) => { out.push(p.clone()); if (i === 2) out.push(new THREE.Vector3(0, BREAKER_LENGTH[s.model] - BREAKER_CUTS[s.model][2], 0).applyQuaternion(q).add(p)); }); return out; };
    const up = pose({}); expect(up[2]!.y).toBeCloseTo(8.4, 5); expect(Math.hypot(up[3]!.x, up[3]!.z)).toBeLessThan(1e-6);
    for (const model of BREAKER_LIST) for (let id = 0; id < 12; id++) { const d = pose({ id, model, state: 'down', angle: 1.5, t: 4 }), c = BREAKER_CUTS[model]; expect(d[1]!.distanceTo(d[0]!)).toBeCloseTo(c[1], 4); expect(d[2]!.distanceTo(d[1]!)).toBeCloseTo(c[2] - c[1], 4); expect(d[3]!.z).toBeGreaterThan(BREAKER_LENGTH[model] * 0.85); expect(d[3]!.y).toBeGreaterThan(-0.9); expect(d[3]!.y).toBeLessThan(1.6); }
  });
});
it('los escombros rebotan, se quedan quietos sobre el suelo y desaparecen', () => { const d = new Debris(() => 2); d.burst(['d-panel', 'd-llanta'], 100, 0, 3, 0, 4, 0, 5); expect(d.pieces.length).toBe(72); for (let i = 0; i < 600; i++) d.update(1 / 60); expect(d.pieces.every((p) => p.still && p.p.y >= 2 && p.p.y < 2.3)).toBe(true); for (let i = 0; i < 300; i++) d.update(1 / 60); expect(d.pieces.length).toBe(0); });

describe('radio policial', () => {
  const clip = (file: string): RadioClip => ({ file, who: 'x', text: file }), book: RadioBook = { spotted: [clip('a1'), clip('a2')], unitdown: [clip('b')], chase: [clip('c')], 'mega-stop': [clip('m')], 'mega-heli': [clip('h')], 'mega-wall': [clip('w')] };
  const make = (): { d: Dispatcher; said: { f: string; mega: boolean; clear: number }[] } => { const said: { f: string; mega: boolean; clear: number }[] = [], d = new Dispatcher({ say: (c, at, clear) => { said.push({ f: c.file, mega: at !== null, clear }); return 1.5; } }, () => 0.5); d.book = book; return { d, said }; }, near = (m: number): { x: number; y: number; z: number; d: number } => ({ x: 0, y: 0, z: 0, d: m });
  it('una voz a la vez, primero lo importante, y lo viejo se descarta', () => { const { d, said } = make(); d.report('spotted'); d.report('unitdown'); d.step(0.02, 'pursuit', near(100)); d.step(0.02, 'pursuit', near(100)); expect(said.map((s) => s.f)).toEqual(['b']); expect(d.now?.text).toBe('b'); for (let t = 0; t < 4; t += 0.1) d.step(0.1, 'pursuit', near(100)); expect(said[1]!.f).toMatch(/^a/); expect(said.length).toBe(2); });
  it('cerca hablan por altavoz; lejos, por radio y más nítido', () => { const run = (m: number): { f: string; mega: boolean; clear: number }[] => { const { d, said } = make(); for (let t = 0; t < 40; t += 0.1) d.step(0.1, 'pursuit', near(m)); return said; }; const c = run(15), l = run(300); expect(c.length).toBeGreaterThan(1); expect(c.every((s) => s.mega)).toBe(true); expect(l.length).toBeGreaterThan(1); expect(l.every((s) => !s.mega && s.clear === 1)).toBe(true); expect(radioClarity(20)).toBe(0); expect(radioClarity(100)).toBeLessThan(1); expect(MEGA_REACH).toBeLessThan(80); });
  it('el bloqueo y el helicóptero hablan por megáfono desde su sitio; cada patrulla conserva su voz', () => {
    const said: { f: string; hand: boolean; x: number | undefined }[] = [], d = new Dispatcher({ say: (c, at, _k, hand) => { said.push({ f: c.file, hand, x: at?.x }); return 1; } }, () => 0.3); d.book = { ...book, 'mega-stop': [{ ...clip('p1'), voice: 'a' }, { ...clip('p2'), voice: 'b' }, { ...clip('p3'), voice: 'a' }] };
    d.step(0.1, 'pursuit', null, { wall: { x: 7, y: 0, z: 0, d: 60 } }); expect(said).toEqual([{ f: 'w', hand: true, x: 7 }]); expect(d.now?.from).toBe('wall');
    for (let t = 0; t < 12; t += 0.1) d.step(0.1, 'pursuit', null, { heli: { x: 9, y: 40, z: 0, d: 45 } }); expect(said.some((s) => s.f === 'h' && s.hand && s.x === 9)).toBe(true);
    d.clear(); said.length = 0; for (let t = 0; t < 60; t += 0.1) d.step(0.1, 'pursuit', { ...near(12), id: 4 }); expect(said.length).toBeGreaterThan(3); expect(said.every((s) => (s.f === 'p1' || s.f === 'p3') && !s.hand)).toBe(true);
  });
  it('sin grabación para un momento, se calla', () => { const { d, said } = make(); d.report('heli'); d.step(0.1, 'none', null); expect(said).toEqual([]); });
  it('el manifiesto solo nombra momentos conocidos y archivos que existen', () => { const m = JSON.parse(readFileSync('public/assets/radio/manifest.json', 'utf8')) as { lines: RadioBook }; for (const [k, l] of Object.entries(m.lines)) { expect(RADIO_RANK[k as RadioKey]).toBeDefined(); for (const c of l) { expect(existsSync(`public/assets/radio/${c.file}`)).toBe(true); expect(c.text.length).toBeGreaterThan(5); } } });
});
