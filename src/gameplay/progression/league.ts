import type { MarkId, Marks, PrizeCard, Profile, PursuitReport } from '@/shared/contracts';
import { EVENTS } from '@/gameplay/races/data';
import { DRIVE, STARTER, VEHICLES, defaultBuild } from '@/vehicles/config/specs';

/** Requisitos de cada rival, además de la reputación: carreras ganadas, botín acumulado e hitos de persecución. */
export interface Demand { wins: number; bounty: number; marks: [MarkId, number][] }
export const DEMANDS: Record<string, Demand> = {
  lince: { wins: 2, bounty: 3000, marks: [['time', 60], ['infractions', 3]] },
  cobalto: { wins: 4, bounty: 12000, marks: [['paint', 4], ['cost', 12000]] },
  vela: { wins: 5, bounty: 30000, marks: [['blocks', 2], ['taken', 4]] },
  indigo: { wins: 7, bounty: 60000, marks: [['breakers', 1], ['infractions', 6]] },
  atlas: { wins: 9, bounty: 110000, marks: [['time', 240], ['cost', 60000], ['spikes', 1]] },
  reina: { wins: 11, bounty: 180000, marks: [['bounty', 45000], ['taken', 10], ['blocks', 5]] },
};
export const MARK_IDS: MarkId[] = ['bounty', 'cost', 'time', 'taken', 'paint', 'blocks', 'spikes', 'breakers', 'infractions'];

/** Eventos ganados sin contar los duelos. */
export const eventWins = (p: Profile): number => EVENTS.filter((e) => !e.rivalId && (p.completed[e.id]?.medal ?? 0) > 0).length;
export interface Check { id: 'wins' | 'total' | MarkId; have: number; need: number; ok: boolean }
export function checks(rival: string, p: Profile): Check[] {
  const d = DEMANDS[rival]; if (!d) return [];
  const row = (id: Check['id'], have: number, need: number): Check => ({ id, have, need, ok: have >= need });
  return [row('wins', eventWins(p), d.wins), row('total', p.stats.bounty, d.bounty), ...d.marks.map(([id, n]) => row(id, p.marks[id] ?? 0, n))];
}
export const demandsMet = (rival: string, p: Profile): boolean => p.defeatedRivals.includes(rival) || checks(rival, p).every((c) => c.ok);

/** Solo cuentan las persecuciones de las que se escapa. Devuelve los hitos que esta mejoró. */
export function recordMarks(p: Profile, r: PursuitReport): MarkId[] {
  const v: Marks = { bounty: r.bounty, cost: r.cost, time: r.duration, taken: r.taken, paint: r.paint, blocks: r.blocks, spikes: r.spikes, breakers: r.breakers, infractions: r.infractions }, up: MarkId[] = [];
  for (const k of MARK_IDS) { const n = Math.floor(v[k] ?? 0); if (n > (p.marks[k] ?? 0)) { p.marks[k] = n; up.push(k); } }
  return up;
}

// --- Alerta por auto e incautación ---
export const STRIKES = 3;
export const impounded = (p: Profile, id: string): boolean => (p.strikes[id] ?? 0) >= STRIKES;
export const releaseCost = (id: string): number => Math.max(2500, Math.round(((VEHICLES.find((v) => v.id === id)?.price ?? 0) * 0.12) / 500) * 500);
/** La alerta queda en el auto con el que se huyó. */
export const heatAfter = (now: number, level: number): number => Math.min(5, Math.max(now, level * 0.8) + 0.35);
/** Correr con otro auto enfría los que quedaron guardados. */
export function coolOthers(p: Profile, used: string, by = 0.7): void { for (const k of Object.keys(p.heat)) if (k !== used) { const h = (p.heat[k] ?? 0) - by; if (h > 0.05) p.heat[k] = h; else delete p.heat[k]; } }
/** Anota la captura; a la tercera el auto queda incautado y se pasa a otro. Sin ninguno libre, el inicial vuelve gratis. */
export function strike(p: Profile, id: string): boolean {
  p.strikes[id] = (p.strikes[id] ?? 0) + 1; delete p.heat[id]; if (!impounded(p, id)) return false;
  let next = p.owned.find((v) => !impounded(p, v)); if (!next) { delete p.strikes[STARTER]; next = STARTER; } if (p.vehicle === id) p.vehicle = next; return impounded(p, id);
}

// --- Fichas al vencer a un rival: tres a la vista, tres tapadas, se eligen dos ---
export function deal(rival: { alias: string; vehicle: string }, reward: number, rnd: () => number): PrizeCard[] {
  const open: PrizeCard[] = [{ kind: 'part', label: 'Mejora gratis para tu auto' }, { kind: 'cash', label: 'Créditos', amount: Math.round((reward * 0.35) / 500) * 500 }, { kind: 'cool', label: 'Alerta en cero para todos tus autos' }];
  const shut: PrizeCard[] = [{ kind: 'car', label: `El auto de ${rival.alias}`, vehicle: rival.vehicle, hidden: true }, { kind: 'pardon', label: 'Ficha: salir sin multa', hidden: true }, { kind: 'release', label: 'Ficha: recuperar un auto incautado', hidden: true }];
  for (let i = 2; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [shut[i], shut[j]] = [shut[j]!, shut[i]!]; }
  return [...open, ...shut];
}
/** Entrega la ficha y devuelve el texto de lo que se ganó. */
export function claim(p: Profile, c: PrizeCard): string {
  switch (c.kind) {
    case 'cash': p.credits += c.amount ?? 0; return `+${(c.amount ?? 0).toLocaleString('es')} créditos`;
    case 'cool': p.heat = {}; return 'Todos tus autos quedaron limpios';
    case 'pardon': p.tokens.pardon++; return 'La próxima captura no lleva multa';
    case 'release': p.tokens.release++; return 'Recupera gratis un auto incautado';
    case 'part': { const b = (p.builds[p.vehicle] ??= defaultBuild(p.vehicle)), one = DRIVE.get(p.vehicle)!.gears.length === 1, ks = (Object.keys(b.upgrades) as (keyof typeof b.upgrades)[]).filter((k) => b.upgrades[k] < 3 && !(one && k === 'transmission')).sort((x, y) => b.upgrades[x] - b.upgrades[y]), k = ks[0]; if (!k) { p.credits += 20000; return 'Tu auto ya está al máximo: +20.000 créditos'; } b.upgrades[k] = (b.upgrades[k] + 1) as 1 | 2 | 3; return `Etapa ${b.upgrades[k]} instalada en tu auto`; }
    case 'car': { const id = c.vehicle!; if (p.owned.includes(id)) { p.credits += 40000; return 'Ya tenías ese auto: +40.000 créditos'; } p.owned.push(id); p.builds[id] = defaultBuild(id); return `${VEHICLES.find((v) => v.id === id)?.name ?? 'El auto'} ahora es tuyo`; }
  }
}
