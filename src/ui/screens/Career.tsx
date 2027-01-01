/** APEX ELITE: los quince, lo que pide el siguiente y las pruebas que lo acercan. */
import { useMemo, useState } from 'react';
import { barred, campaign, eventState, logOf, nextGoal, piOf, requirements, rivalState, type Requirement, type RivalState } from '@/gameplay/career/career';
import { RIVALS, rivalAt, type Rival } from '@/gameplay/career/rivals';
import type { EventInfo, Profile, RaceKind } from '@/shared/contracts';
import { modelOf } from '@/shared/model';
import { classOf } from '@/vehicles/config/specs';
import { Btn, ClassBadge, H_BACK, H_MOVE, H_OK, Lock, Page, Stepper, cx } from '../components';
import { fmtCredits, fmtDec, fmtInt, fmtTime } from '../format';
import { DISTRICT, KIND, KIND_CODE, MEDAL, TAG, WEATHER } from '../labels';
import { garageEntry } from '../route';
import { game, useUi } from '../store';

const scored = (k: RaceKind): boolean => k === 'drift' || k === 'speedtrap';
const mark = (e: EventInfo, v: number): string => (scored(e.kind) ? fmtInt(v) : fmtTime(v));
const STATE: Record<RivalState, string> = { beaten: 'Vencido', ready: 'Acepta el duelo', pending: 'En curso', locked: 'Bloqueado' };
const NEED_T: Record<Requirement['id'], string> = { wins: 'Carreras ganadas', challenges: 'Retos superados', reputation: 'Reputación' };
type Show = 'all' | 'races' | 'challenges' | 'duels' | 'left';
const SHOW: { v: Show; t: string }[] = [{ v: 'all', t: 'Todas' }, { v: 'left', t: 'Por ganar' }, { v: 'races', t: 'Carreras' }, { v: 'challenges', t: 'Retos' }, { v: 'duels', t: 'Duelos' }];
const fits = (e: EventInfo, s: Show, p: Profile): boolean => s === 'all' || (s === 'duels' ? !!e.rivalId : s === 'challenges' ? e.challenge && !e.rivalId : s === 'races' ? !e.challenge && !e.rivalId : eventState(p, e).state !== 'done');

export function Career({ onBack }: { onBack: () => void }) {
  const { profile, events, vehicles } = useUi();
  const now = profile?.career.stage ?? 15, [stage, setStage] = useState(now), [show, setShow] = useState<Show>('all'), [kind, setKind] = useState<RaceKind | 'all'>('all'), goal = useMemo(() => (profile ? nextGoal(profile, events) : null), [profile, events]), [sel, setSel] = useState<string | null>(goal?.event?.id ?? null), [pane, setPane] = useState<'list' | 'stage' | 'event'>('stage');
  if (!profile) return <Page title="APEX ELITE" onBack={onBack} hints={[H_BACK]}><p className="empty">Todavía no hay una partida guardada.</p></Page>;
  const rival = rivalAt(stage), mine = events.filter((e) => e.stage === stage), list = mine.filter((e) => fits(e, show, profile) && (kind === 'all' || e.kind === kind)).sort((a, b) => Number(!!b.rivalId) - Number(!!a.rivalId) || a.duel - b.duel || Number(a.challenge) - Number(b.challenge) || a.pi - b.pi), event = mine.find((e) => e.id === sel) ?? null;
  const pick = (r: number): void => { setStage(r); setSel(null); setShow('all'); setKind('all'); setPane('stage'); }, open = (e: EventInfo): void => { setSel(e.id); setPane('event'); };
  /** Un requisito pendiente lleva a las pruebas que lo suman. */
  const guide = (q: Requirement): void => { setShow(q.ok ? 'all' : q.id === 'challenges' ? 'challenges' : q.id === 'wins' ? 'races' : 'left'); setKind('all'); setPane('stage'); };
  return (
    <Page title="APEX ELITE" note={`${15 - Math.min(15, now)} de 15 vencidos, ${Math.round(campaign(profile) * 100)} % de la campaña`} wallet onBack={onBack} hints={[H_MOVE, H_OK, H_BACK]} className={cx('elite', `on-${pane}`)}>
      {goal && <div className="e-goal"><span>Siguiente objetivo</span><b>{goal.text}</b>{goal.event && <Btn onClick={() => { pick(goal.event!.stage); open(goal.event!); }}>Ver {goal.event.name}</Btn>}</div>}
      <nav className="e-tabs" aria-label="Partes">{([['list', 'Lista'], ['stage', 'Etapa'], ['event', 'Prueba']] as const).map(([v, t]) => <button key={v} type="button" aria-pressed={pane === v} onClick={() => setPane(v)}>{t}</button>)}</nav>

      <section className="e-list" aria-label="Clasificación"><ol>
        {now === 0 && <li><button type="button" className={cx('tower-row', stage === 0 && 'is-active')} onClick={() => pick(0)}><b>★</b><span>Leyendas</span><small>Después de la corona</small></button></li>}
        {RIVALS.map((r) => { const st = rivalState(profile, r); return <li key={r.id}><button type="button" data-rank={r.rank} className={cx('tower-row', `is-${st}`, stage === r.rank && 'is-active')} data-autofocus={r.rank === now || undefined} onClick={() => pick(r.rank)}><b>{r.rank}</b><span>{r.alias}</span><small>{st === 'locked' ? <><Lock /> {r.tier}</> : STATE[st]}</small></button></li>; })}
      </ol></section>

      <section className="e-stage" aria-label="Etapa">
        {rival ? <Head r={rival} p={profile} car={vehicles.find((v) => v.id === rival.vehicle)?.name ?? ''} onGuide={guide} /> : <header className="e-head"><b className="rank">★</b><div><h2>Leyendas de APEX</h2><p>Pruebas largas para quien ya tiene la corona.</p></div></header>}
        <div className="filters"><Stepper label="Mostrar" value={show} options={SHOW} onChange={setShow} /><Stepper label="Tipo" value={kind} options={[{ v: 'all' as const, t: 'Todos' }, ...[...new Set(mine.map((e) => e.kind))].map((v) => ({ v, t: KIND[v] }))]} onChange={setKind} /></div>
        <ul className="event-list">{list.map((e) => <li key={e.id}><Row e={e} p={profile} active={event?.id === e.id} onPick={() => open(e)} /></li>)}{list.length === 0 && <li className="empty">Ninguna prueba coincide. <Btn onClick={() => { setShow('all'); setKind('all'); }}>Ver todas</Btn></li>}</ul>
      </section>

      <Board e={event} p={profile} />
    </Page>
  );
}

function Head({ r, p, car, onGuide }: { r: Rival; p: Profile; car: string; onGuide: (q: Requirement) => void }) {
  const st = rivalState(p, r), list = requirements(p, r), duels = st === 'beaten' ? r.need.duels : st === 'locked' ? 0 : logOf(p, r.rank).duels.length;
  return (
    <>
      <header className="e-head"><b className="rank">{r.rank}</b><div><h2>{r.alias}</h2><p>{r.name}, {r.tier.toLowerCase()}. Estilo {r.style}.</p></div><ClassBadge v={{ cls: classOf(r.pi), performance: r.pi }} /></header>
      <p className="bio">{r.bio}</p>
      <p className="fine">Conduce {car}{r.nitro ? ` con nitro` : ' sin nitro'}. Al vencerlo: {fmtCredits(r.reward.credits)}, {fmtInt(r.reward.reputation)} de reputación y dos fichas.</p>
      {st === 'beaten' ? <p className="e-done">Le ganaste los {r.need.duels === 1 ? 'duelos' : `${r.need.duels} duelos`}. Puedes repetir sus pruebas.</p> : (
        <ul className="e-needs" aria-label="Requisitos del rival">
          {list.map((q) => { const have = st === 'locked' && q.id !== 'reputation' ? 0 : q.have, ok = st !== 'locked' && q.ok; return <li key={q.id}><button type="button" className={cx(ok && 'ok')} disabled={st === 'locked'} onClick={() => onGuide(q)}><span>{NEED_T[q.id]}</span><b>{fmtInt(have)} / {fmtInt(q.need)}</b><i style={{ width: `${Math.min(1, have / Math.max(1, q.need)) * 100}%` }} /></button></li>; })}
          <li><button type="button" className={cx(duels >= r.need.duels && 'ok')} disabled={st !== 'ready'} onClick={() => onGuide({ id: 'wins', have: 0, need: 0, ok: true })}><span>Duelos</span><b>{duels} / {r.need.duels}</b><i style={{ width: `${(duels / r.need.duels) * 100}%` }} /></button></li>
        </ul>)}
      {st === 'locked' && <p className="fine">Vence a los de abajo para abrir esta etapa. Lo que ganes antes no cuenta aquí, salvo la reputación.</p>}
    </>
  );
}

function Row({ e, p, active, onPick }: { e: EventInfo; p: Profile; active: boolean; onPick: () => void }) {
  const { state } = eventState(p, e), done = p.completed[e.id], no = barred(e, p.vehicle, p.builds[p.vehicle]);
  return (
    <button type="button" data-event={e.id} className={cx('event-row', state === 'locked' && 'is-locked', e.rivalId && 'is-duel', active && 'is-active')} onClick={onPick}>
      <b aria-label={KIND[e.kind]}>{KIND_CODE[e.kind]}</b>
      <span>{e.name}<small>{[e.tag ? TAG[e.tag] : e.challenge ? 'Reto' : '', DISTRICT[e.district], `${fmtDec(e.lengthKm)} km${e.laps > 1 ? ` en ${e.laps} vueltas` : ''}`].filter(Boolean).join(', ')}</small></span>
      {done?.medal ? <em className={`medal m${done.medal}`}>{MEDAL[done.medal]}</em> : state === 'locked' ? <em><Lock /></em> : no ? <em className="bad">Otro auto</em> : <em>{fmtCredits(e.reward)}</em>}
    </button>
  );
}

function Board({ e, p }: { e: EventInfo | null; p: Profile }) {
  const { vehicles } = useUi();
  if (!e) return <aside className="board"><p className="empty">Elige una prueba de la lista para ver el recorrido, el premio y el auto que conviene.</p></aside>;
  const { state, why } = eventState(p, e), done = p.completed[e.id], no = barred(e, p.vehicle, p.builds[p.vehicle]), pi = piOf(p.vehicle, p.builds[p.vehicle]), gap = pi - e.pi, car = (k: string): string => vehicles.find((v) => v.id === modelOf(k))?.name ?? '', best = e.targets, other = no ? p.owned.find((k) => !barred(e, k, p.builds[k])) : undefined;
  return (
    <aside className="board" aria-label="Detalle" aria-live="polite">
      <h3 className="main">{e.name}</h3><p className="bio">{e.description}</p>
      <dl className="slats">
        <div><dt>Tipo</dt><dd>{KIND[e.kind]}</dd></div>
        <div><dt>Recorrido</dt><dd>{fmtDec(e.lengthKm)} km{e.laps > 1 ? `, ${e.laps} vueltas` : ''}</dd></div>
        <div><dt>Duración estimada</dt><dd>{fmtTime(e.seconds, 0)}</dd></div>
        <div><dt>Condiciones</dt><dd>{e.night ? 'Noche' : 'Día'}{e.weather ? `, ${WEATHER[e.weather].toLowerCase()}` : ''}</dd></div>
        {e.racers > 1 && <div><dt>Corredores</dt><dd>{e.racers}</dd></div>}
        {best && <div><dt>Oro, plata, bronce</dt><dd>{best.map((v) => (scored(e.kind) ? fmtInt(v) : fmtTime(v, 0))).join(' · ')}</dd></div>}
        {(e.brand || e.maxClass) && <div><dt>Solo para</dt><dd>{e.brand ?? `clase ${e.maxClass} o menos`}</dd></div>}
        <div><dt>Nivel recomendado</dt><dd>{classOf(e.pi)} {e.pi}</dd></div>
        <div><dt>Tu {car(p.vehicle)}</dt><dd className={gap < -45 || no ? 'red' : undefined}>{classOf(pi)} {pi}</dd></div>
        <div><dt>Premio</dt><dd className="amb">{fmtCredits(e.reward)}, +{fmtInt(e.reputation)} REP</dd></div>
        {done && <div><dt>Tu marca</dt><dd>{mark(e, done.best)}{done.position && e.racers > 1 && done.position < 9 ? `, ${done.position}.º` : ''}</dd></div>}
      </dl>
      <div className="board-go">
        {why ? <p>{why}.</p> : no ? <p className="bad">{no}.</p> : gap < -45 ? <p>Tu auto queda corto. Mejóralo o ve con otro más rápido.</p> : done?.wins ? <p>Ya la ganaste {done.wins === 1 ? 'una vez' : `${done.wins} veces`}: repetirla paga menos.</p> : null}
        {state !== 'locked' && !no && <Btn kind="primary" onClick={() => game().startEvent(e.id)}>{e.rivalId ? 'Correr el duelo' : 'Correr ahora'}</Btn>}
        {state !== 'locked' && no && (other ? <Btn kind="primary" onClick={() => game().selectVehicle(other)}>Usar {car(other)}</Btn> : <Btn kind="primary" onClick={() => { garageEntry.tab = 'dealer'; game().enterGarage(); }}>Buscar un auto</Btn>)}
        {state === 'locked' && why && <Btn locked onClick={() => undefined}>Bloqueada</Btn>}
        {state !== 'locked' && <Btn onClick={() => game().guideTo(e.id)}>Ir manejando con GPS</Btn>}
        {state !== 'locked' && gap < -45 && !no && <Btn onClick={() => { garageEntry.tab = 'perf'; game().enterGarage(); }}>Mejorar mi auto</Btn>}
      </div>
    </aside>
  );
}
