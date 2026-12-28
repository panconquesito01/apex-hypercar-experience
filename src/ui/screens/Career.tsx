import { useMemo, useState } from 'react';
import type { DistrictId, EventInfo, RaceKind, RivalInfo } from '@/shared/contracts';
import { Btn, H_BACK, H_MOVE, H_OK, Lock, Page, Stepper, cx } from '../components';
import { fmtCredits, fmtDec, fmtInt, fmtTime } from '../format';
import { checks, demandsMet } from '@/gameplay/progression/league';
import { DISTRICT, MARK, KIND, KIND_CODE, MEDAL, WEATHER, eventGate, rivalGate, rivalState } from '../labels';
import { game, useUi } from '../store';

const best = (e: EventInfo, v: number): string => (e.kind === 'drift' || e.kind === 'speedtrap' ? fmtInt(v) : fmtTime(v));

export function Career({ onBack }: { onBack: () => void }) {
  const { profile, rivals, events, map, vehicles } = useUi();
  const rep = profile?.reputation ?? 0;
  const ladder = useMemo(() => [...rivals].sort((a, b) => a.rank - b.rank), [rivals]);
  const next = [...ladder].reverse().find((r) => rivalState(r, profile, events) !== 'defeated');
  const [district, setDistrict] = useState<DistrictId | 'all'>('all');
  const [kind, setKind] = useState<RaceKind | 'all'>('all');
  const [sel, setSel] = useState<{ type: 'rival' | 'event'; id: string } | null>(() => (next ? { type: 'rival', id: next.id } : events[0] ? { type: 'event', id: events[0].id } : null));
  const shown = events.filter((e) => (district === 'all' || e.district === district) && (kind === 'all' || e.kind === kind));
  const place = (d: DistrictId): string => map?.districts.find((x) => x.id === d)?.name ?? DISTRICT[d];
  const rival = sel?.type === 'rival' ? rivals.find((r) => r.id === sel.id) : undefined;
  const event = sel?.type === 'event' ? events.find((e) => e.id === sel.id) : rival ? events.find((e) => e.rivalId === rival.id) : undefined;
  const wins = profile?.defeatedRivals.length ?? 0;
  return (
    <Page title="APEX League" note={`${wins} de ${rivals.length} rivales vencidos`} wallet onBack={onBack} hints={[H_MOVE, H_OK, H_BACK]} className="career">
      <section className="ladder" aria-label="Clasificación de rivales">
        <h2>Clasificación</h2>
        <ol>
          {ladder.map((r) => {
            const st = rivalState(r, profile, events);
            return (
              <li key={r.id}><button type="button" className={cx('tower-row', `is-${st}`, rival?.id === r.id && 'is-active')} data-autofocus={r.id === next?.id || undefined} onClick={() => setSel({ type: 'rival', id: r.id })}>
                <b>{r.rank}</b><span>{r.alias}</span><small>{st === 'defeated' ? 'Vencido' : st === 'locked' ? <><Lock /> {fmtInt(rivalGate(r, events))}</> : st === 'pending' ? 'Con requisitos' : 'Desafiable'}</small>
              </button></li>
            );
          })}
        </ol>
        {ladder.length === 0 && <p className="empty">Sin rivales registrados.</p>}
      </section>

      <section className="events" aria-label="Eventos">
        <div className="filters">
          <Stepper label="Distrito" value={district} options={[{ v: 'all' as const, t: 'Todos' }, ...(Object.keys(DISTRICT) as DistrictId[]).map((v) => ({ v, t: place(v) }))]} onChange={setDistrict} />
          <Stepper label="Tipo" value={kind} options={[{ v: 'all' as const, t: 'Todos' }, ...(Object.keys(KIND) as RaceKind[]).map((v) => ({ v, t: KIND[v] }))]} onChange={setKind} />
        </div>
        <ul className="event-list">
          {shown.map((e) => {
            const gate = eventGate(e, rivals), done = profile?.completed[e.id];
            return (
              <li key={e.id}><button type="button" className={cx('event-row', rep < gate && 'is-locked', event?.id === e.id && 'is-active')} onClick={() => setSel({ type: 'event', id: e.id })}>
                <b aria-label={KIND[e.kind]}>{KIND_CODE[e.kind]}</b>
                <span>{e.name}<small>{place(e.district)}, {fmtDec(e.lengthKm)} km{e.laps > 1 ? ` × ${e.laps} vueltas` : ''}</small></span>
                {rep < gate ? <em><Lock /> {fmtInt(gate)} REP</em> : done ? <em className={`medal m${done.medal}`}>{MEDAL[done.medal]}</em> : <em>{fmtCredits(e.reward)}</em>}
              </button></li>
            );
          })}
        </ul>
        {shown.length === 0 && <div className="empty"><p>Ningún evento coincide con estos filtros.</p><Btn onClick={() => { setDistrict('all'); setKind('all'); }}>Quitar filtros</Btn></div>}
      </section>

      <Board rival={rival} event={event} rep={rep} gate={event ? eventGate(event, rivals) : (rival?.requiredReputation ?? 0)} place={event ? place(event.district) : ''} car={vehicles.find((v) => v.id === rival?.vehicle)?.name} />
    </Page>
  );
}

function Board({ rival, event, rep, gate, place, car }: { rival?: RivalInfo; event?: EventInfo; rep: number; gate: number; place: string; car?: string }) {
  const done = useUi((s) => (event ? s.profile?.completed[event.id] : undefined));
  if (!rival && !event) return <aside className="board"><p className="empty">Elige un rival o un evento.</p></aside>;
  const profile = useUi((s) => s.profile), foe = rival?.id ?? event?.rivalId ?? null, list = foe && profile ? checks(foe, profile) : [], ready = !foe || !profile || demandsMet(foe, profile), beaten = !!foe && !!profile?.defeatedRivals.includes(foe);
  const show = (id: keyof typeof MARK, v: number): string => (MARK[id].f === 's' ? fmtTime(v, 0) : fmtInt(v));
  const locked = rep < gate;
  return (
    <aside className="board" aria-label="Detalle" aria-live="polite">
      {rival && <header><b className="rank">{rival.rank}</b><div><h2>{rival.alias}</h2><p>{rival.name}</p></div></header>}
      {rival && <p className="bio">{rival.bio}</p>}
      {rival && <dl className="slats two"><div><dt>Especialidad</dt><dd>{KIND[rival.specialty]}</dd></div><div><dt>Conduce</dt><dd>{car ?? 'Vehículo desconocido'}</dd></div></dl>}
      {list.length > 0 && !beaten && <ul className="demands" aria-label="Requisitos del rival">{list.map((c) => <li key={c.id} className={c.ok ? 'ok' : undefined}><span>{c.ok ? '✓ ' : ''}{MARK[c.id].t}</span><b>{show(c.id, Math.min(c.have, c.need))} / {show(c.id, c.need)}</b></li>)}</ul>}
      {event && <><h3 className={rival ? 'sub' : 'main'}>{event.name}</h3><p className="bio">{event.description}</p>
        <dl className="slats">
          <div><dt>Tipo</dt><dd>{KIND[event.kind]}</dd></div>
          <div><dt>Distrito</dt><dd>{place}</dd></div>
          <div><dt>Recorrido</dt><dd>{fmtDec(event.lengthKm)} km{event.laps > 1 ? ` × ${event.laps}` : ''}</dd></div>
          <div><dt>Condiciones</dt><dd>{event.night ? 'Noche' : 'Día'}{event.weather ? `, ${WEATHER[event.weather].toLowerCase()}` : ''}</dd></div>
          <div><dt>Premio</dt><dd className="amb">{fmtCredits(event.reward)}</dd></div>
          <div><dt>Reputación</dt><dd className="amb">+{fmtInt(event.reputation)}</dd></div>
          {done && <div><dt>Tu marca</dt><dd>{best(event, done.best)}</dd></div>}
        </dl></>}
      <div className="board-go">
        {locked ? <p>Te faltan {fmtInt(gate - rep)} puntos de reputación.</p> : event && !ready ? <p>Cumple los requisitos de arriba. Las persecuciones cuentan solo si escapas.</p> : !event && <p>Este rival todavía no tiene un evento asignado.</p>}
        <Btn kind="primary" locked={locked || !event || !ready} onClick={() => { if (event) game().startEvent(event.id); }}>{rival ? 'Desafiar' : 'Iniciar evento'}</Btn>
      </div>
    </aside>
  );
}
