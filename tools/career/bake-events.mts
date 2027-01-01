/** Genera el catálogo de la campaña sobre el grafo vial real y lo deja en src/gameplay/races/catalog.json. Determinista: misma semilla, mismo resultado.
 *  Uso: npx tsx --tsconfig tsconfig.json tools/career/bake-events.mts  ·  después: validate-events.mts (simula y anota rechazados en rejected.json). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { loadNet } from '../../tests/unit/helpers';
import { RoadGraph, type Path } from '@/world/roads/RoadGraph';
import { newPoint } from '@/world/roads/RoadNetwork';
import { buildCourse } from '@/gameplay/races/course';
import { planWalls, straight, wallOn } from '@/gameplay/races/gates';
import { escapes } from '../../tests/walls';
import { HAND, type EventDef } from '@/gameplay/races/data';
import { NEED, RIVALS, STAGE_PI } from '@/gameplay/career/rivals';
import { predict } from '@/vehicles/config/performance';
import { refCar } from './ref';
import { NAMES } from './names';
import type { DistrictId, RaceKind } from '@/shared/contracts';
const net = loadNet(), G = new RoadGraph(net), E = net.edges, REJ = new Set<string>(existsSync('tools/career/rejected.json') ? (JSON.parse(readFileSync('tools/career/rejected.json', 'utf8')) as string[]) : []);
let seed = 20270101; const rnd = (): number => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
type Zone = keyof typeof NAMES; const ZONE: Record<DistrictId, Zone> = { central: 'city', harbor: 'harbor', oceanfront: 'coast', oldtown: 'coast', heights: 'hills', ridge: 'hills', valley: 'valley', expressway: 'highway', brumal: 'brumal', foundry: 'foundry', campus: 'foundry', lakeside: 'lake', highlands: 'high' };
/** Zonas que abre cada etapa: la ciudad primero, las montañas y Brumal después. */
const WHERE: DistrictId[][] = [[], ['central', 'brumal', 'expressway', 'ridge', 'highlands', 'lakeside', 'oldtown'], ['brumal', 'expressway', 'ridge', 'lakeside', 'valley', 'foundry'], ['ridge', 'highlands', 'lakeside', 'heights', 'brumal'], ['brumal', 'campus', 'oldtown', 'highlands', 'lakeside'], ['expressway', 'valley', 'lakeside', 'oceanfront', 'brumal'], ['foundry', 'brumal', 'expressway', 'harbor'], ['highlands', 'lakeside', 'ridge', 'campus'], ['brumal', 'central', 'foundry', 'oldtown'], ['ridge', 'highlands', 'valley', 'heights'], ['central', 'oldtown', 'expressway', 'brumal'], ['expressway', 'lakeside', 'valley', 'oldtown'], ['heights', 'ridge', 'oldtown', 'campus'], ['oceanfront', 'heights', 'oldtown', 'harbor'], ['harbor', 'central', 'oceanfront'], ['central', 'harbor', 'oceanfront', 'heights']];
/** Cuántas pruebas ofrece cada etapa (siempre más de las que pide). */
export const OFFER: [number, number][] = [[6, 2], [12, 9], [11, 8], [10, 7], [10, 7], [9, 6], [9, 6], [9, 6], [8, 5], [8, 5], [8, 5], [7, 4], [7, 4], [6, 4], [6, 3], [5, 3]];
const RACE_MIX: RaceKind[] = ['circuit', 'sprint', 'sprint', 'circuit', 'elimination', 'sprint', 'circuit', 'drag', 'sprint', 'circuit', 'elimination', 'sprint'], SIDE_MIX: RaceKind[] = ['timetrial', 'speedtrap', 'drift', 'toll', 'evasion', 'timetrial', 'speedtrap', 'drift', 'toll'];
/** Cuánto tarda de verdad el auto simulado frente a la estimación rápida (mediana de validate-events.mts). */
const DRIVEN = 1.17; let tight = 0;
interface Cand { pts: [number, number][]; closed: boolean; path: Path; edges: Map<string, number>; district: DistrictId; curvy: number; climb: number; turns: number; h: number }
const used: { kind: string; c: Cand }[] = [], starts: [number, number][] = [], names = new Set<string>(HAND.map((e) => e.name)), sig = (p: [number, number][]): string => p.map((q) => q.join(',')).join(';');
const byD = new Map<DistrictId, number[]>(); for (const e of E) if (e.cls !== 'ramp' && e.cls !== 'alley' && e.length > 60) { const a = byD.get(e.district) ?? []; a.push(e.id); byD.set(e.district, a); }
const spot = (id: number): [number, number] => { const e = E[id]!, p = net.pointAt(id, e.length * (0.35 + rnd() * 0.3), newPoint()); return [Math.round(p.x), Math.round(p.z)]; };
function measure(pts: [number, number][], closed: boolean, id: string): Cand | null {
  let path: Path; try { path = buildCourse(G, { id, pts, closed }); } catch { return null; }
  const edges = new Map<string, number>(), dl: Record<string, number> = {}, once = new Set<number>(); for (const l of path.legs) { if (once.has(l.edge)) return null; /* pasar dos veces por la misma calle confunde controles y flechas */ once.add(l.edge); const e = E[l.edge]!; edges.set(`${l.edge}${l.dir > 0 ? '+' : '-'}`, e.length); dl[e.district] = (dl[e.district] ?? 0) + e.length; }
  let slow = 0, climb = 0, turns = 0, acc = 0; const H = (i: number): number => Math.atan2(path.tx[i]!, path.tz[i]!), dh = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a)); for (let i = 1; i < path.n; i++) { if (path.speed[i]! < 9) slow++; climb += Math.max(0, path.y[i]! - path.y[i - 1]!); const q = dh(H(i - 1), H(i)); if (Math.abs(q) > 0.03) acc += q; else { if (Math.abs(acc) > 0.5) turns++; acc = 0; } }
  // Parrilla recta y pareja: los primeros 90 m sin curva ni escalón; la meta también en recta.
  const m = Math.ceil(90 / path.step); if (path.n < m * 3) return null; for (let i = 0; i < m; i++) if (Math.abs(dh(H(0), H(i))) > 0.3 || Math.abs(path.y[i + 1]! - path.y[i]!) > path.step * 0.1) return null; if (!closed) { const e = path.n - 1; for (let i = e - 6; i < e; i++) if (Math.abs(dh(H(e), H(i))) > 0.35) return null; }
  let steep = 0; for (let i = 1; i < path.n; i++) steep = Math.max(steep, Math.abs(path.y[i]! - path.y[i - 1]!) / path.step); if (steep > 0.24) return null; const first = E[path.legs[0]!.edge]!.cls; if (first === 'ramp' || first === 'alley') return null;
  return { pts, closed, path, edges, district: Object.entries(dl).sort((a, b) => b[1] - a[1])[0]![0] as DistrictId, curvy: slow / path.n, climb, turns, h: H(0) };
}
function overlap(a: Cand, b: Cand): number { let s = 0, t = 0; for (const [k, l] of a.edges) { t += l; if (b.edges.has(k)) s += l; } for (const [k, l] of b.edges) if (!a.edges.has(k)) t += l; return s / t; }
const family = (k: RaceKind): string => (k === 'circuit' || k === 'elimination' ? 'lap' : k);
/** Distinta de verdad: poco tramo compartido con las de su tipo, nunca casi igual a ninguna, y con salida propia. */
function fresh(c: Cand, kind: RaceKind, k: number): boolean { const x = c.path.x[2]!, z = c.path.z[2]!; if (starts.some((s) => Math.hypot(s[0] - x, s[1] - z) < 42)) return false; return used.every((u) => { const o = overlap(u.c, c); return o < (family(u.kind as RaceKind) === family(kind) ? k : 0.8); }); }
const keep = (c: Cand, kind: RaceKind): void => { used.push({ kind, c }); starts.push([c.path.x[2]!, c.path.z[2]!]); };
function straightLine(ds: DistrictId[]): [number, number][] | null { const e = E[pick(ds.flatMap((d) => byD.get(d) ?? []))]!; if (e.length < 420) return null; const a = net.pointAt(e.id, 30, newPoint()); const b = net.pointAt(e.id, e.length - 30, newPoint()), p: [number, number] = [Math.round(a.x), Math.round(a.z)], q: [number, number] = [Math.round(b.x), Math.round(b.z)]; return rnd() < 0.5 ? [p, q] : [q, p]; }
/** Busca un trazado que cumpla duración, tipo y novedad. */
function find(kind: RaceKind, stage: number, ds: DistrictId[], secs: [number, number], laps: number, tag?: string, free = false): { c: Cand; est: number; laps: number } | null {
  const why: Record<string, number> = {}, no = (k: string): void => { why[k] = (why[k] ?? 0) + 1; };
  const ref = refCar(STAGE_PI[stage]!), closed = kind === 'circuit' || kind === 'elimination'; let ban = 0;
  for (let t = 0; t < 5200; t++) {
    const pool = ds.flatMap((d) => byD.get(d) ?? []); let pts: [number, number][];
    if (kind === 'drag') { const s = straightLine(ds); if (!s) continue; pts = s; }
    else if (kind === 'evasion') { pts = [spot(pick(pool))]; const o = pick(pool), q = spot(o); if (Math.hypot(q[0] - pts[0]![0], q[1] - pts[0]![1]) > 500) continue; pts.push(q); }
    else if (closed) { const o = spot(pick(pool)), R = (kind === 'elimination' ? 110 : 160) + rnd() * (150 + (16 - stage) * 24), n = 3 + Math.floor(rnd() * 3), a0 = rnd() * 6.28, dir = rnd() < 0.5 ? 1 : -1; const ids = new Set<number>(); pts = []; for (let i = 0; i < n; i++) { const a = a0 + (dir * i * 6.283) / n, l = G.nearestLeg(o[0] + Math.sin(a) * R * (0.7 + rnd() * 0.6), o[1] + Math.cos(a) * R * (0.7 + rnd() * 0.6), null, (e) => e.cls !== 'ramp' && e.cls !== 'alley' && e.length > 50); if (!l || ids.has(l.edge)) continue; ids.add(l.edge); pts.push(spot(l.edge)); } if (pts.length < 3) continue; }
    else { const a = spot(pick(pool)), b = spot(pick(rnd() < 0.7 ? pool : E.filter((e) => e.length > 80 && e.cls !== 'ramp').map((e) => e.id))), far = Math.hypot(a[0] - b[0], a[1] - b[1]); if (far < 350 || far > 7000) continue; pts = [a]; if (rnd() < 0.55) { const w = spot(pick(pool)); pts.push(w); } pts.push(b); }
    if (REJ.has(sig(pts))) { ban++; continue; } const c = measure(pts, closed, `${kind}-${stage}`); if (!c || (kind !== 'drag' && !ds.includes(c.district) && tag !== 'endurance')) continue;
    if (!fresh(c, kind, kind === 'evasion' ? 0.3 : t < 2600 ? 0.5 : 0.62)) { no('repetida'); continue; } const L = c.path.length; let est = predict(ref, c.path, closed ? laps : 1).time * DRIVEN;
    if (free && kind === 'circuit') for (const n of [2, 3, 4]) { const q = predict(ref, c.path, n).time * DRIVEN; if (q >= secs[0] && q <= secs[1]) { est = q; laps = n; break; } }
    if (kind === 'evasion') { if (L < 320) continue; return { c, est: 120, laps: 1 }; }
    if (kind === 'drag') { let bend = 0; for (let i = 1; i < c.path.n; i++) bend += Math.abs(Math.atan2(c.path.tx[i - 1]! * c.path.tz[i]! - c.path.tz[i - 1]! * c.path.tx[i]!, c.path.tx[i - 1]! * c.path.tx[i]! + c.path.tz[i - 1]! * c.path.tz[i]!)); if (bend > 0.55 || L < 400 || L > 2600) continue; }
    else if (kind === 'drift') { if (c.curvy < 0.09 || L < 800 || L > 3600 || c.turns < 3) continue; } else if (est < secs[0] || est > secs[1]) { no(est < secs[0] ? 'corta' : 'larga'); continue; } if (kind === 'speedtrap' && c.curvy > 0.16) continue; if (closed && c.turns < 3) { no('recta'); continue; }
    if (!walled(c.path)) { tight++; no('muros'); continue; } return { c, est, laps };
  }
  console.log('agotado', kind, stage, ds.length, JSON.stringify(why), ban); return null;
}
const WORDS: Record<RaceKind, string> = { circuit: 'Circuito', sprint: 'Sprint', timetrial: 'Contrarreloj', elimination: 'Eliminación', speedtrap: 'Radares', drift: 'Derrape', evasion: 'Evasión', drag: 'Arrancones', toll: 'Peajes' };
const DN: Record<DistrictId, string> = { central: 'el centro', harbor: 'el puerto', heights: 'Las Alturas', ridge: 'La Sierra', expressway: 'la autopista', oceanfront: 'la costanera', oldtown: 'Costa Vieja', valley: 'El Valle', brumal: 'Brumal', foundry: 'La Fundición', campus: 'la Ciudad Universitaria', lakeside: 'el Lago Bruma', highlands: 'Tierras Altas' };
function describe(kind: RaceKind, c: Cand, laps: number): string {
  const nm = [...new Set(c.path.legs.map((l) => E[l.edge]!.name).filter(Boolean))], a = nm[0], b = nm.length > 2 ? nm[Math.floor(nm.length / 2)] : nm.at(-1), feel = c.curvy < 0.05 ? 'Casi todo a fondo' : c.curvy < 0.14 ? 'Rectas largas con frenadas contadas' : c.curvy < 0.26 ? 'Ritmo mezclado' : 'Muy trabado: manda el freno', up = c.climb > 45 ? `, con ${Math.round(c.climb)} m de subida acumulada` : ''; if (kind === 'evasion') return `Te vieron en ${a ?? DN[c.district]}. Desaparece antes de que se cierre el cerco.`; if (kind === 'drag') return `${Math.round(c.path.length)} metros en línea por ${a ?? DN[c.district]}. Cambias tú.`; const turn = c.turns === 1 ? '1 curva' : `${c.turns} curvas`;
  return `${a && b && a !== b ? `${a} y ${b}` : (a ?? `Por ${DN[c.district]}`)}${closed(kind) ? `, ${laps} ${laps === 1 ? 'vuelta' : 'vueltas'} de ${turn}` : `, ${turn}`}${up}. ${feel}.`;
}
/** Los muros guía dejan libre la trazada y cierran todas las salidas (lo mismo que exige tests/unit/walls.test.ts). */
function walled(p: Path): boolean {
  if (p.length < 320) return false; const W = planWalls(net, p); if (!W.length) return false;
  for (const w of W) { const s = straight(w.pts); for (let i = w.side ? 0 : 2; i < p.n; i++) { if (!wallOn(w, i, p.n, p.closed)) continue; for (let k = 3; k < s.length; k += 3) { if (Math.abs(p.y[i]! - s[k + 1]!) > 4.5) continue; const dx = s[k]! - s[k - 3]!, dz = s[k + 2]! - s[k - 1]!, u = Math.max(0, Math.min(1, ((p.x[i]! - s[k - 3]!) * dx + (p.z[i]! - s[k - 1]!) * dz) / (dx * dx + dz * dz))); if (Math.hypot(p.x[i]! - s[k - 3]! - dx * u, p.z[i]! - s[k - 1]! - dz * u) < 2) return false; } } }
  return escapes(net, p, true).length === 0;
}
const closed = (k: RaceKind): boolean => k === 'circuit' || k === 'elimination';
const nameFor = (d: DistrictId): string => { const z = ZONE[d], order: Zone[] = [z, 'city', 'highway', 'brumal', 'coast', 'high', 'lake', 'hills', 'foundry', 'harbor', 'valley']; for (const k of order) { const f = NAMES[k].filter((x) => !names.has(x)); if (f.length) { const nm = pick(f); names.add(nm); return nm; } } throw new Error('sin nombres'); };
const slug = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const secsFor = (stage: number): [number, number] => [48 + (15 - stage) * 2.4, 96 + (15 - stage) * 4.6];
const out: EventDef[] = []; const meta: Record<string, object> = {};
function add(kind: RaceKind, stage: number, x: Partial<EventDef> & { ds?: DistrictId[]; secs?: [number, number]; laps?: number } = {}): boolean {
  let laps = x.laps ?? (kind === 'elimination' ? 4 + (stage < 8 ? 1 : 0) : kind === 'circuit' ? (stage > 11 ? 2 : 2 + Math.floor(rnd() * 2)) : 1); const f = find(kind, stage, x.ds ?? WHERE[stage]!, x.secs ?? secsFor(stage), laps, x.tag, !x.laps) ?? find(kind, stage, x.ds ?? [...byD.keys()], x.secs ?? secsFor(stage), laps, x.tag, !x.laps); if (!f) { console.log('SIN RUTA', kind, stage); return false; } laps = f.laps; keep(f.c, kind);
  const { ds: _d, secs: _s, ...rest } = x; void _d; void _s; const name = x.name ?? nameFor(f.c.district), hour = rnd() < 0.5 ? Math.round((18.5 + rnd() * 9) * 10) / 10 % 24 : Math.round((6 + rnd() * 12) * 10) / 10, wet = rnd();
  out.push({ id: x.id ?? slug(name), kind, district: f.c.district, laps: closed(kind) ? laps : 1, closed: closed(kind), pts: f.c.pts, racers: x.rivalId ? (kind === 'drift' || kind === 'speedtrap' || kind === 'timetrial' ? 1 : 2) : kind === 'elimination' ? 6 : kind === 'drag' ? 4 : closed(kind) || kind === 'sprint' ? (stage > 12 ? 4 : stage > 8 ? 5 : 6) : 1, hour, weather: wet < 0.12 ? 'rain' : wet < 0.17 ? 'fog' : wet < 0.2 && stage < 9 ? 'storm' : null, rivalId: null, ...rest, ...(kind === 'evasion' ? { level: Math.min(5, 1 + Math.floor((16 - stage) / 3.5)) } : {}), stage, name, description: x.description ?? describe(kind, f.c, laps), reward: 0, reputation: 0, requiredReputation: 0 } as EventDef); return true;
}
// 1. Las hechas a mano se miden primero: nada generado las repite.
for (const h of HAND) { const c = measure(h.pts, h.closed, h.id) ?? { pts: h.pts, closed: h.closed, path: buildCourse(G, h), edges: new Map(buildCourse(G, h).legs.map((l) => [`${l.edge}${l.dir > 0 ? '+' : '-'}`, E[l.edge]!.length])), district: h.district, curvy: 0, climb: 0, turns: 0, h: 0 }; keep(c, h.kind); }
// 2. Duelos: el terreno de cada rival y, arriba, un examen de todo.
const DUELS: Record<number, [RaceKind, string][]> = { 12: [['sprint', 'Ensayo General']], 11: [['drag', 'Carga Viva']], 10: [['sprint', 'Las Llaves']], 9: [['sprint', 'Notas de Copiloto'], ['timetrial', 'Tramo Cronometrado']], 8: [['elimination', 'Mudanza'], ['circuit', 'Carril y Medio']], 7: [['drift', 'Mecha Corta'], ['sprint', 'Cohete'], ['circuit', 'Gran Final']], 6: [['drag', 'Demolición'], ['circuit', 'Turno de Martillo'], ['sprint', 'Última Pared']], 5: [['speedtrap', 'Espacio Aéreo'], ['sprint', 'Aproximación'], ['circuit', 'Torre de Control']], 4: [['timetrial', 'Adagio'], ['sprint', 'Andante'], ['circuit', 'Presto']], 3: [['sprint', 'Primera Cuerda'], ['timetrial', 'Sin Magnesio'], ['circuit', 'Horquilla Ciega'], ['sprint', 'La Rodilla']], 2: [['speedtrap', 'Prototipo'], ['sprint', 'Una Décima'], ['circuit', 'Sombra Parcial'], ['sprint', 'Totalidad']], 1: [['drag', 'Silencio'], ['drift', 'La Maniobra de Mila'], ['sprint', 'Las Dos Ciudades'], ['elimination', 'Nadie Más'], ['circuit', 'Road to the Crown']] };
const HOME: Partial<Record<number, DistrictId[]>> = { 12: ['heights', 'campus'], 11: ['expressway', 'valley'], 10: ['central', 'oldtown'], 9: ['ridge', 'highlands', 'lakeside'], 8: ['brumal', 'central', 'foundry'], 7: ['highlands', 'ridge'], 6: ['foundry', 'brumal', 'expressway'], 5: ['expressway', 'valley', 'lakeside'], 4: ['brumal', 'campus'], 3: ['ridge', 'highlands', 'lakeside'], 2: ['expressway', 'brumal', 'lakeside'] };
for (const r of [...RIVALS].reverse()) (DUELS[r.rank] ?? []).forEach(([kind, title], i, all) => { const ds = HOME[r.rank], s = secsFor(r.rank), x = { rivalId: r.id, id: `duelo-${r.id}-${i + 1}`, name: `${r.alias}: ${title}`, tag: 'duel' as const, duel: HAND.filter((h) => h.rivalId === r.id).length + i, ...(r.rank === 1 && i === all.length - 1 ? { ds: ['central'] as DistrictId[], laps: 4, secs: [170, 330] as [number, number], hour: 0.5 } : r.rank === 1 && kind === 'sprint' ? { ds: ['brumal', 'expressway', 'lakeside', 'highlands'] as DistrictId[], secs: [150, 330] as [number, number], tag: 'duel' as const } : { ...(ds ? { ds } : {}), secs: [s[0] * 0.8, s[1] * 1.1] as [number, number] }) }; if (!add(kind, r.rank, x)) throw new Error(`duelo ${r.id} ${kind}`); });
// 3. Carreras y retos por etapa, completando los hechos a mano.
const BRANDS: Partial<Record<number, string>> = { 13: 'Honda', 12: 'Nissan', 11: 'Mitsubishi', 9: 'BMW', 8: 'Audi', 7: 'Ferrari', 5: 'Porsche', 4: 'Lamborghini', 3: 'McLaren', 2: 'Bugatti', 1: 'Koenigsegg' };
for (let s = 15; s >= 0; s--) {
  const S = s || 1, mine = HAND.filter((h) => h.stage === s && !h.rivalId), side = (k: RaceKind): boolean => ['timetrial', 'speedtrap', 'drift', 'toll', 'evasion'].includes(k), [wr, wc] = OFFER[s]!, races = mine.filter((h) => !side(h.kind)), sides = mine.filter((h) => side(h.kind)), has = (k: RaceKind, l: typeof mine): number => l.filter((h) => h.kind === k).length;
  let left = wr - races.length; const X: Partial<EventDef> = s ? {} : { stage: 0 }; const put = (k: RaceKind, x: Parameters<typeof add>[2] = {}): void => { if (left > 0 && add(k, S, x)) { left--; if (!s) out.at(-1)!.stage = 0; } }; void X;
  if (s && s <= 11 && left > 2) put(s % 2 ? 'circuit' : 'sprint', { tag: 'endurance', laps: s % 2 ? 4 : 1, secs: [secsFor(s)[1] * 1.15, secsFor(s)[1] * 1.9] }); if (s && left > 2) put(pick(['circuit', 'sprint'] as const), { tag: 'class' }); if (BRANDS[s] && left > 2) put(pick(['circuit', 'sprint'] as const), { tag: 'brand', brand: BRANDS[s]! }); if (!s) { put('sprint', { tag: 'special', secs: [200, 400] }); put('circuit', { tag: 'special', laps: 4, secs: [200, 420] }); }
  for (let i = 0, g = 0; left > 0 && g < 40; i++, g++) { const k = RACE_MIX[(i + s * 5) % RACE_MIX.length]!; if (k === 'drag' && has('drag', races) + out.filter((e) => e.stage === s && e.kind === 'drag').length) continue; put(k); }
  left = wc - sides.length; for (let i = 0, g = 0; left > 0 && g < 30; i++, g++) { const k = SIDE_MIX[(i + s * 4) % SIDE_MIX.length]!; if (g < 9 && has(k, sides)) continue; put(k); }
}
// 4. Medidas de todo, hechas a mano incluidas.
const DRIFT_RATE = 5200; for (const e of [...HAND, ...out]) {
  const p = buildCourse(G, e), ref = refCar(STAGE_PI[e.stage] ?? 960), pr = predict(ref, p, e.closed ? e.laps : 1, [1, 2, 3, 4, 5].map((i) => Math.round(((p.n - 3) * i) / 5))), T = pr.time, r5 = (n: number): number => Math.round(n / 50) * 50; let targets = e.targets; const curvy = Array.from(p.speed).filter((v) => v < 9).length / p.n, cls = Math.min(1, 0.5 + STAGE_PI[e.stage]! / 1100);
  if (e.kind === 'timetrial') targets = [T * 1.1 + 2, T * 1.22 + 3, T * 1.42 + 4].map(Math.round) as [number, number, number]; if (e.kind === 'toll') targets = [T * 1.16 + 3, T * 1.28 + 4, T * 1.45 + 5].map(Math.round) as [number, number, number]; if (e.kind === 'speedtrap') { const k = pr.traps.reduce((a, v) => a + v * 3.6, 0); targets = [r5(k * 0.88), r5(k * 0.76), r5(k * 0.62)]; } if (e.kind === 'drift') { const g = (p.length / 1000) * DRIFT_RATE * cls * (0.75 + curvy); targets = [r5(g), r5(g * 0.66), r5(g * 0.4)]; } if (e.kind === 'evasion') { const l = e.level ?? 2; targets = [70 + l * 12, 115 + l * 15, 190 + l * 20]; }
  meta[e.id] = { km: Math.round((p.length * (e.closed ? e.laps : 1)) / 10) / 100, x: Math.round(p.x[2]! * 10) / 10, y: Math.round(p.y[2]! * 10) / 10, z: Math.round(p.z[2]! * 10) / 10, est: Math.round(T * DRIVEN), curvy: Math.round(curvy * 100) / 100, ...(targets ? { targets } : {}) };
}
writeFileSync('src/gameplay/races/catalog.json', `{\n"events": [\n${out.map((e) => JSON.stringify(e)).join(',\n')}\n],\n"meta": {\n${Object.entries(meta).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}\n}\n`);
const all = [...HAND, ...out], count = (f: (e: EventDef) => boolean): number => all.filter(f).length, side = (e: EventDef): boolean => ['timetrial', 'speedtrap', 'drift', 'toll', 'evasion'].includes(e.kind); console.log('total', all.length, 'carreras', count((e) => !e.rivalId && !side(e) && e.stage > 0), 'retos', count((e) => !e.rivalId && side(e) && e.stage > 0), 'duelos', count((e) => !!e.rivalId), 'pos', count((e) => e.stage === 0), 'necesarios', NEED.slice(1).map((n) => n.join('/')).join(' ')); const K: Record<string, number> = {}; for (const e of all) K[WORDS[e.kind]] = (K[WORDS[e.kind]] ?? 0) + 1; console.log(K); const D: Record<string, number> = {}; for (const e of all) D[e.district] = (D[e.district] ?? 0) + 1; console.log(D);

console.log('descartadas por muros', tight);
