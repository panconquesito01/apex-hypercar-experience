/** Reglas de «Road to the Crown»: qué está abierto, qué falta y qué pasa al ganar. Funciones puras sobre el perfil. */
import type { EventInfo, Profile, StageLog, VehicleBuild } from '@/shared/contracts';
import { DRIVE, classOf, defaultBuild, infoOf, performanceOf, tuned } from '@/vehicles/config/specs';
import { CLASSES } from '@/vehicles/config/performance';
import { NEED, rivalAt, type Rival } from './rivals';
type Ev = Pick<EventInfo, 'id' | 'stage' | 'rivalId' | 'duel' | 'challenge' | 'brand' | 'maxClass' | 'name'>;
const EMPTY: StageLog = Object.freeze({ wins: [], challenges: [], duels: [] }) as unknown as StageLog;
export const logOf = (p: Profile, stage: number): StageLog => p.career.log[stage] ?? EMPTY;
/** Una etapa está abierta desde que se llega a ella; las anteriores quedan abiertas para repetir. */
export const stageOpen = (p: Profile, stage: number): boolean => p.career.stage <= stage;
export interface Requirement { id: 'wins' | 'challenges' | 'reputation'; have: number; need: number; ok: boolean }
export function requirements(p: Profile, r: Rival): Requirement[] { const l = logOf(p, r.rank), row = (id: Requirement['id'], have: number, need: number): Requirement => ({ id, have: Math.min(have, need), need, ok: have >= need }); return [row('wins', l.wins.length, r.need.wins), row('challenges', l.challenges.length, r.need.challenges), row('reputation', p.reputation, r.need.reputation)]; }
export type RivalState = 'beaten' | 'ready' | 'pending' | 'locked';
export const rivalState = (p: Profile, r: Rival): RivalState => (p.career.stage < r.rank ? 'beaten' : p.career.stage > r.rank ? 'locked' : requirements(p, r).every((q) => q.ok) ? 'ready' : 'pending');
export type EventState = 'open' | 'done' | 'locked' | 'duel';
/** `why` explica un candado en palabras. */
export function eventState(p: Profile, e: Ev): { state: EventState; why: string | null } {
  const done = (p.completed[e.id]?.medal ?? 0) > 0;
  if (!stageOpen(p, e.stage)) return { state: 'locked', why: e.stage === 0 ? 'Se abre al ganar la corona' : `Se abre en la etapa de ${rivalAt(e.stage)?.alias ?? '—'}` };
  if (e.rivalId && p.career.stage === e.stage) { const r = rivalAt(e.stage)!, l = logOf(p, e.stage); if (l.duels.includes(e.id)) return { state: 'done', why: null }; const miss = requirements(p, r).filter((q) => !q.ok); if (miss.length) return { state: 'locked', why: miss.map(missText).join(' · ') }; if (l.duels.length < e.duel) return { state: 'locked', why: `Primero el duelo ${l.duels.length + 1}` }; return { state: 'duel', why: null }; }
  return { state: done ? 'done' : 'open', why: null };
}
export const missText = (q: Requirement): string => { const n = q.need - q.have; return q.id === 'wins' ? `${n === 1 ? 'Falta 1 carrera' : `Faltan ${n} carreras`}` : q.id === 'challenges' ? `${n === 1 ? 'Falta 1 reto' : `Faltan ${n} retos`}` : `Faltan ${n} de reputación`; };
export const piOf = (key: string, b?: VehicleBuild): number => { const d = DRIVE.get(key); return d ? performanceOf(tuned(d, b ?? defaultBuild(key))) : 0; };
/** Motivo por el que un auto no puede entrar; null = puede. */
export function barred(e: Ev, key: string, b?: VehicleBuild): string | null {
  const v = infoOf(key); if (!v) return 'Sin auto'; if (e.brand && v.brand !== e.brand) return `Solo autos ${e.brand}`;
  if (e.maxClass) { const c = classOf(piOf(key, b)), i = (x: string): number => CLASSES.findIndex((q) => q.id === x); if (i(c) < i(e.maxClass)) return `Solo hasta clase ${e.maxClass}; este auto es ${c}`; } return null;
}
/** Anota una prueba terminada. Lo logrado solo cuenta para la etapa en curso. */
export function record(p: Profile, e: Ev, won: boolean): { beaten: Rival | null; counted: boolean } {
  const s = p.career.stage; if (!won || e.stage !== s || s === 0) return { beaten: null, counted: false }; const l = (p.career.log[s] ??= { wins: [], challenges: [], duels: [] }), list = e.rivalId ? l.duels : e.challenge ? l.challenges : l.wins; if (list.includes(e.id)) return { beaten: null, counted: false };
  if (e.rivalId && list.length !== e.duel) return { beaten: null, counted: false }; list.push(e.id); const r = rivalAt(s)!; if (!e.rivalId || l.duels.length < NEED[s]![2]) return { beaten: null, counted: true };
  if (!p.defeatedRivals.includes(r.id)) p.defeatedRivals.push(r.id); p.career.stage = s - 1; return { beaten: r, counted: true };
}
/** Qué conviene hacer ahora: alimenta la pantalla de liga, el menú y el GPS. */
export function nextGoal(p: Profile, events: readonly EventInfo[]): { text: string; event: EventInfo | null } {
  const r = rivalAt(p.career.stage); if (!r) return { text: 'La corona es tuya. Quedan las Leyendas.', event: events.find((e) => e.stage === 0 && !(p.completed[e.id]?.wins)) ?? null }; const q = requirements(p, r).find((x) => !x.ok), l = logOf(p, r.rank), mine = events.filter((e) => e.stage === r.rank);
  if (!q) { const e = mine.find((x) => x.rivalId === r.id && x.duel === l.duels.length) ?? null; return { text: `Duelo ${l.duels.length + 1} de ${r.need.duels} contra ${r.alias}`, event: e }; }
  const open = mine.filter((e) => !e.rivalId && !barred(e, p.vehicle, p.builds[p.vehicle])), want = q.id === 'challenges' ? open.filter((e) => e.challenge && !l.challenges.includes(e.id)) : open.filter((e) => !e.challenge && !l.wins.includes(e.id)); return { text: missText(q) + ` para retar a ${r.alias}`, event: want[0] ?? open[0] ?? null };
}
/** Avance de la campaña, 0..1. */
export const campaign = (p: Profile): number => { let a = 0, b = 0; for (let s = 1; s <= 15; s++) { const n = NEED[s]!, t = n[0] + n[1] + n[2]; b += t; if (p.career.stage < s) a += t; else if (p.career.stage === s) { const l = logOf(p, s); a += Math.min(n[0], l.wins.length) + Math.min(n[1], l.challenges.length) + l.duels.length; } } return a / b; };
