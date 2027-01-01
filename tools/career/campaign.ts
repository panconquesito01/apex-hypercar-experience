/** Simula una campaña completa con las reglas reales de premios, compras y requisitos. No conduce: gana o pierde según la habilidad dada. */
import type { Profile, UpgradeId } from '@/shared/contracts';
import { EVENTS, toInfo } from '@/gameplay/races/data';
import { barred, eventState, piOf, record, requirements } from '@/gameplay/career/career';
import { RIVALS, rivalAt } from '@/gameplay/career/rivals';
import { drop, effective, give, preview, sellBlock, sellValue } from '@/gameplay/progression/economy';
import { newProfile, rewardFor, upgradeCost, upgradeNeeds } from '@/gameplay/progression/profile';
import { UPGRADE_IDS } from '@/vehicles/config/upgrades';
import { VEHICLES } from '@/vehicles/config/specs';
export interface Player { name: string; starter: string; /** Probabilidad de ganar con el auto al nivel recomendado. */ win: number; /** Cuánto cambia esa probabilidad por cada 10 puntos de ventaja. */ slope: number; /** Prefiere preparar (1) o cambiar de auto (0). */ loyal: number; /** Segundos de traslado y menús por prueba. */ idle: number; side: boolean }
export const PLAYERS: Player[] = [
  { name: 'Habitual', starter: 'vw-golf-mk1', win: 0.68, slope: 0.03, loyal: 0.5, idle: 70, side: false },
  { name: 'Hábil', starter: 'mazda-mx5-na', win: 0.88, slope: 0.02, loyal: 0.5, idle: 50, side: false },
  { name: 'Novato', starter: 'vw-beetle', win: 0.45, slope: 0.035, loyal: 0.5, idle: 85, side: false },
  { name: 'Completista', starter: 'mazda-mx5-na', win: 0.68, slope: 0.03, loyal: 0.5, idle: 70, side: true },
];
export interface Report { name: string; hours: number; races: number; lost: number; repeats: number; stuck: string | null; spent: number; left: number; cars: number; owned: number; stages: { rank: number; hours: number; pi: number; need: number; credits: number; repeats: number; car: string }[] }
/** Duración observada en la simulación física frente a la estimada. */
const REAL = 1.0;
export function play(who: Player, seed = 7): Report {
  let s = seed; const rnd = (): number => ((s = (s * 16807) % 2147483647) / 2147483647), p: Profile = newProfile(); p.credits = newProfile().credits; const first = p.owned[0]!; if (first !== who.starter) { give(p, who.starter, 'starter', 0); drop(p, first); } p.vehicle = p.owned[0]!; p.career.started = true;
  const R: Report = { name: who.name, hours: 0, races: 0, lost: 0, repeats: 0, stuck: null, spent: 0, left: 0, cars: 0, owned: 0, stages: [] }, infos = EVENTS.map(toInfo); let sec = 600;
  const pi = (): number => piOf(p.vehicle, p.builds[p.vehicle]);
  /** Mejora el auto en uso o lo cambia, con el mejor rendimiento por crédito que alcance. */
  const shop = (goal: number): void => {
    for (let n = 0; n < 40 && pi() < goal; n++) {
      const b = p.builds[p.vehicle]!, now = pi(); let best: { v: number; go: () => void } | null = null;
      for (const u of UPGRADE_IDS) { const c = upgradeCost(p.vehicle, b, u); if (c === null || c > p.credits) continue; const need = upgradeNeeds(p.vehicle, b, u); if (need) continue; const g = preview(p.vehicle, b, u as UpgradeId).performanceIndex - now; if (g <= 0) continue; const v = (g / c) * (0.6 + who.loyal); if (!best || v > best.v) best = { v, go: () => { p.credits -= c; R.spent += c; b.upgrades[u]++; } }; }
      const back = sellValue(p, p.vehicle); for (const v of VEHICLES) { if (p.owned.includes(v.id) || v.price > p.credits + back || v.requiredReputation > p.reputation || v.performance < now + 12 || v.performance > goal + 70) continue; const g = Math.min(v.performance, goal + 20) - now, net = Math.max(400, v.price - back), q = (g / net) * (1.4 - who.loyal); if (!best || q > best.v) best = { v: q, go: () => { const old = p.vehicle; if (v.price > p.credits) { /* vender antes de comprar exige tener otro: se compra con lo justo */ if (p.owned.length < 2) { return; } drop(p, old); p.credits += back; } p.credits -= v.price; R.spent += v.price; p.vehicle = give(p, v.id, 'dealer', v.price); R.cars++; if (p.owned.includes(old) && !sellBlock(p, old)) { const c = sellValue(p, old); drop(p, old); p.credits += c; } } }; }
      const was = p.credits; if (!best) return; best.go(); if (p.credits === was) return; if (p.credits < 0) throw new Error('dinero negativo');
    }
  };
  const run = (id: string): boolean => {
    const d = EVENTS.find((e) => e.id === id)!, i = toInfo(d), chance = Math.min(0.97, Math.max(0.04, who.win + ((pi() - d.pi) / 10) * who.slope - (d.rivalId ? 0.08 : 0))), won = rnd() < chance, prev = p.completed[id], field = i.racers > 1, pos = won ? 1 : field ? 2 + Math.floor(rnd() * (i.racers - 1)) : 1, medal = (won ? (field ? 3 : 1 + Math.floor(rnd() * 3)) : field && i.racers > 2 && pos <= 3 ? 4 - pos : 0) as 0 | 1 | 2 | 3;
    const w = rewardFor(d.reward, d.reputation, pos, prev?.medal ?? 0, medal, d.kind, 'normal', prev?.wins ?? 0); p.credits += w.credits; p.reputation += w.reputation; p.completed[id] = { best: 1, medal: Math.max(medal, prev?.medal ?? 0) as 0 | 1 | 2 | 3, wins: (prev?.wins ?? 0) + (won ? 1 : 0) }; p.garage[p.vehicle]!.meters += i.lengthKm * i.laps * 1400; sec += i.seconds * REAL + who.idle; R.races++; if (!won) R.lost++; const r = record(p, i, won); if (r.beaten) { p.credits += r.beaten.reward.credits; p.reputation += r.beaten.reward.reputation; } return won;
  };
  for (let guard = 0; p.career.stage > 0; guard++) {
    const stage = p.career.stage, r = rivalAt(stage)!, t0 = sec, rep0 = R.repeats; if (guard > 20) { R.stuck = `etapa ${stage}`; break; }
    for (let k = 0; p.career.stage === stage; k++) {
      if (k > 400) { R.stuck = `etapa ${stage}: ${requirements(p, r).filter((q) => !q.ok).map((q) => q.id).join(', ') || 'duelo'}`; break; }
      shop(r.pi); const need = requirements(p, r).filter((q) => !q.ok), log = p.career.log[stage], open = infos.filter((e) => e.stage === stage && !e.rivalId && !barred(e, p.vehicle, p.builds[p.vehicle])).sort((a, b) => a.pi - b.pi), left = open.filter((e) => !(log?.wins.includes(e.id) || log?.challenges.includes(e.id)));
      if (!need.length) { const duel = infos.find((e) => e.rivalId === r.id && eventState(p, e).state === 'duel')!; if (pi() < duel.pi - 60 && k < 120) { R.repeats++; run((left[0] ?? open[Math.floor(rnd() * open.length)] ?? duel).id); continue; } run(duel.id); continue; }
      const w = need.find((q) => q.id === 'challenges') ? left.filter((e) => e.challenge) : need.find((q) => q.id === 'wins') ? left.filter((e) => !e.challenge) : left, next = w[0] ?? left[0] ?? open[Math.floor(rnd() * open.length)]; if (!next) { const any = infos.filter((e) => e.stage >= stage && !e.rivalId && !barred(e, p.vehicle, p.builds[p.vehicle]))[0]; if (!any) { R.stuck = `etapa ${stage}: ningún auto entra`; break; } R.repeats++; run(any.id); continue; } if (!w.length) R.repeats++; run(next.id);
    }
    if (who.side && p.career.stage < stage) for (const e of infos.filter((x) => x.stage === stage && !x.rivalId && !p.completed[x.id]?.wins)) { if (!barred(e, p.vehicle, p.builds[p.vehicle])) for (let k = 0; k < 4 && !run(e.id); k++); }
    const q = effective(p.vehicle, p.builds[p.vehicle]!); R.stages.push({ rank: stage, hours: (sec - t0) / 3600, pi: q.performanceIndex, need: r.pi, credits: p.credits, repeats: R.repeats - rep0, car: p.vehicle }); if (R.stuck) break;
  }
  R.hours = sec / 3600; R.left = p.credits; R.owned = p.owned.length; return R;
}
export const rivalCount = RIVALS.length;
