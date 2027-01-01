import { give } from './economy';
import { fitOf } from './profile';
import { UPGRADE_IDS, incompatible } from '@/vehicles/config/upgrades';
import type { UpgradeLevel, MarkId, Marks, PrizeCard, Profile, PursuitReport } from '@/shared/contracts';
import { STARTER, defaultBuild, infoOf } from '@/vehicles/config/specs';

export const MARK_IDS: MarkId[] = ['bounty', 'cost', 'time', 'taken', 'paint', 'blocks', 'spikes', 'breakers', 'infractions'];

/** Solo cuentan las persecuciones de las que se escapa. Devuelve los hitos que esta mejoró. */
export function recordMarks(p: Profile, r: PursuitReport): MarkId[] {
  const v: Marks = { bounty: r.bounty, cost: r.cost, time: r.duration, taken: r.taken, paint: r.paint, blocks: r.blocks, spikes: r.spikes, breakers: r.breakers, infractions: r.infractions }, up: MarkId[] = [];
  for (const k of MARK_IDS) { const n = Math.floor(v[k] ?? 0); if (n > (p.marks[k] ?? 0)) { p.marks[k] = n; up.push(k); } }
  return up;
}

// --- Alerta por auto e incautación ---
export const STRIKES = 3;
export const impounded = (p: Profile, id: string): boolean => (p.strikes[id] ?? 0) >= STRIKES;
export const releaseCost = (id: string): number => Math.max(500, Math.round(((infoOf(id)?.price ?? 0) * 0.12) / 500) * 500);
/** La alerta queda en el auto con el que se huyó. */
export const heatAfter = (now: number, level: number): number => Math.min(5, Math.max(now, level * 0.8) + 0.35);
/** Correr con otro auto enfría los que quedaron guardados. */
export function coolOthers(p: Profile, used: string, by = 0.7): void { for (const k of Object.keys(p.heat)) if (k !== used) { const h = (p.heat[k] ?? 0) - by; if (h > 0.05) p.heat[k] = h; else delete p.heat[k]; } }
/** Anota la captura; a la tercera el auto queda incautado y se pasa a otro. Sin ninguno libre, el inicial vuelve gratis. */
export function strike(p: Profile, id: string): boolean {
  p.strikes[id] = (p.strikes[id] ?? 0) + 1; delete p.heat[id]; if (!impounded(p, id)) return false;
  let next = p.owned.find((v) => !impounded(p, v)); if (!next) { if (p.owned.includes(STARTER)) { delete p.strikes[STARTER]; next = STARTER; } else next = give(p, STARTER, 'starter', 0); } if (p.vehicle === id) p.vehicle = next; return impounded(p, id);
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
    case 'part': { const b = (p.builds[p.vehicle] ??= defaultBuild(p.vehicle)), fit = fitOf(p.vehicle), ks = UPGRADE_IDS.filter((k) => k !== 'turbo' && k !== 'nitro' && b.upgrades[k] < 3 && !incompatible(fit, k)).sort((x, y) => b.upgrades[x] - b.upgrades[y]), k = ks[0]; if (!k) { p.credits += 20000; return 'Tu auto ya está al máximo: +20.000 créditos'; } b.upgrades[k] = (b.upgrades[k] + 1) as UpgradeLevel; return `Pieza ${['', 'Street', 'Sport', 'Race'][b.upgrades[k]]} instalada en tu auto`; }
    case 'car': { const id = c.vehicle!; if (p.owned.some((k) => k === id)) { const n = Math.round(((infoOf(id)?.price ?? 0) * 0.5) / 500) * 500; p.credits += n; return `Ya tenías ese auto: +${n.toLocaleString('es')} créditos`; } give(p, id, 'rival', 0); return `${infoOf(id)?.name ?? 'El auto'} ahora es tuyo`; }
  }
}
