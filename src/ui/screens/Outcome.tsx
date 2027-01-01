/** Resultados, captura y estadísticas. */
import { useEffect, useState } from 'react';
import { Print } from '../hud/Photo';
import { Btn, H_BACK, H_MOVE, H_OK, Hints, Page, Stars, cx } from '../components';
import { fmtCredits, fmtDistance, fmtDuration, fmtInt, fmtTime, speedUnit, toSpeed, type Units } from '../format';
import { KIND, MARK, MEDAL } from '../labels';
import { useBack } from '../nav';
import { garageEntry, openSub } from '../route';
import { game, useUi } from '../store';

/** Cuenta de 0 al valor, después de una pausa. Con movimiento reducido aparece directo. */
function Count({ to, wait, pre = '' }: { to: number; wait: number; pre?: string }) {
  const calm = useUi((s) => s.settings?.gameplay.reducedMotion ?? false), [v, setV] = useState(calm ? to : 0);
  useEffect(() => {
    if (calm) { setV(to); return undefined; }
    let raf = 0; const t0 = performance.now() + wait;
    const step = (now: number): void => { const k = Math.min(1, Math.max(0, (now - t0) / 900)); setV(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [to, wait, calm]);
  return <>{pre}{fmtInt(v)}</>;
}
const PLACE = ['', 'Victoria', 'Segundo lugar', 'Tercer lugar'];

/** Llegada: el auto queda en cámara a la derecha y el resultado entra por la izquierda. */
export function Results() {
  const r = useUi((s) => s.result), units: Units = useUi((s) => s.settings?.gameplay.units ?? 'kmh');
  const { vehicles, events, rivals, profile, finishShot } = useUi();
  const go = (): void => game().continueGame();
  useBack(go);
  if (!r) return <main className="results" data-layer aria-label="Resultados"><div className="r-board"><p className="empty">No hay resultados que mostrar.</p><Btn auto kind="primary" onClick={go}>Continuar</Btn></div></main>;
  const name = (id: string): string => vehicles.find((v) => v.id === id)?.name ?? events.find((e) => e.id === id)?.name ?? rivals.find((x) => x.id === id)?.alias ?? id;
  const scored = r.kind === 'drift' || r.kind === 'speedtrap', field = r.standings.length > 0, title = r.won ? 'Victoria' : field && r.position <= 3 && r.medal > 0 ? PLACE[r.position]! : 'Evento terminado';
  const first = r.standings[0]?.time ?? null, goal = r.targets?.[3 - r.medal - 1], rep = profile?.reputation ?? 0, gates = [...vehicles.map((v) => ({ n: v.name, at: v.requiredReputation }))], next = gates.filter((g) => g.at > rep).sort((x, y) => x.at - y.at)[0], floor = gates.reduce((m, g) => (g.at <= rep ? Math.max(m, g.at) : m), 0);
  return (
    <main className={cx('results', 'is-finish', r.won && 'won')} data-layer aria-label="Resultados">
      <div className="r-frame" aria-hidden="true" />
      <div className="r-board">
        <header><p>{r.name}, {KIND[r.kind].toLowerCase()}</p><h1>{r.rank ? `Puesto ${r.rank}` : title}</h1>{r.medal > 0 && <span className={`r-medal m${r.medal}`}>{MEDAL[r.medal]}</span>}</header>
        {field && <ol className="r-rows">{r.standings.map((s, i) => <li key={s.name} className={cx(s.isPlayer && 'me')} style={{ animationDelay: `${0.35 + i * 0.07}s` }}><b>{i + 1}</b><span>{s.name}<small>{s.isPlayer ? name(profile?.vehicle ?? '') : name(s.vehicle)}</small></span><em>{s.time === null ? (s.gap > 0 ? `a ${fmtDistance(s.gap, units)}` : 'No llegó') : i === 0 || first === null ? fmtTime(s.time) : `+${(s.time - first).toFixed(2)} s`}</em></li>)}</ol>}
        <dl className="r-stats">
          {scored && <div><dt>Puntos</dt><dd>{fmtInt(r.score)}</dd></div>}
          <div><dt>Tiempo</dt><dd>{fmtTime(r.time)}</dd></div>
          <div><dt>{scored ? 'Tu mejor marca' : 'Tu mejor tiempo'}</dt><dd>{r.bestTime === null ? '—' : scored ? fmtInt(r.bestTime) : fmtTime(r.bestTime)}</dd></div>
          <div><dt>Velocidad máx.</dt><dd>{fmtInt(toSpeed(r.topSpeed, units))} <small>{speedUnit(units)}</small></dd></div>
        </dl>
        {goal !== undefined && r.medal < 3 && <p className="r-goal">Para {MEDAL[(r.medal + 1) as 1].toLowerCase()}: {scored ? `${fmtInt(goal)} puntos` : fmtTime(goal)}</p>}
        {r.note && <p className="r-note"><b>{r.note.who}</b>{r.note.text}</p>}
        {r.progress && <p className="r-goal">{r.progress}</p>}
        {r.newRecord && <p className="r-record">Nuevo récord personal</p>}
        <div className="r-pay">
          <dl className="r-gain"><div><dt>Créditos</dt><dd><Count to={r.credits} wait={700} pre="+" /></dd></div><div><dt>Reputación</dt><dd><Count to={r.reputation} wait={950} pre="+" /></dd></div></dl>
          {next && <div className="r-next"><div className="bar"><i style={{ transform: `scaleX(${Math.min(1, (rep - floor) / Math.max(1, next.at - floor))})` }} /></div><p>{next.n} se abre con {fmtInt(next.at - rep)} más de reputación</p></div>}
        </div>
        {r.unlocked.length > 0 && <div className="r-unlock"><h2>Desbloqueaste</h2><ul>{r.unlocked.slice(0, 5).map((u) => <li key={u}>{name(u)}</li>)}{r.unlocked.length > 5 && <li>y {r.unlocked.length - 5} más</li>}</ul></div>}
        {r.prizes && <section className="r-prizes" aria-label="Fichas del rival"><h2>{r.picks > 0 ? `Elige ${r.picks} ${r.picks === 1 ? 'ficha' : 'fichas'} de tu rival` : 'Fichas elegidas'}</h2><ul>{r.prizes.map((c, i) => <li key={i}><button type="button" data-snd="none" className={cx(c.hidden && 'shut', c.taken && 'won')} disabled={!!c.taken || r.picks <= 0} onClick={() => game().claimPrize(i)}>{c.taken ?? (c.hidden ? 'Ficha tapada' : c.amount ? `${fmtInt(c.amount)} créditos` : c.label)}</button></li>)}</ul></section>}
        <div className="actions"><Btn kind="primary" auto onClick={go}>Continuar</Btn><Btn onClick={() => game().restartEvent()}>Repetir</Btn><Btn onClick={() => openSub('career')}>Otro evento</Btn><Btn onClick={() => game().toMenu()}>Menú</Btn></div>
      </div>
      {finishShot && <Print s={finishShot} className="print-pin" />}
      <Hints items={[H_MOVE, H_OK, { ...H_BACK, t: 'Continuar' }]} />
    </main>
  );
}

export function Busted() {
  const b = useUi((s) => s.bust), credits = useUi((s) => s.profile?.credits);
  const go = (): void => game().continueGame();
  useBack(go);
  return (
    <main className="results is-finish busted" data-layer aria-label="Captura">
      <div className="r-frame" aria-hidden="true" />
      <div className="r-board">
        <header><p>La policía te detuvo</p><h1>Capturado</h1></header>
        {b && <dl className="slats">
          <div><dt>Nivel de alerta</dt><dd><Stars level={b.level} label={`${b.level} de 5`} /></dd></div>
          <div><dt>Duración</dt><dd>{fmtTime(b.duration, 0)}</dd></div>
          <div><dt>Botín perdido</dt><dd>{fmtInt(b.bounty)}</dd></div>
          <div><dt>Multa</dt><dd className={b.pardoned ? undefined : 'red'}>{b.pardoned ? 'Perdonada con ficha' : `−${fmtCredits(b.fine)}`}</dd></div>
          <div><dt>Capturas de este auto</dt><dd className={b.impounded ? 'red' : undefined}>{b.impounded ? 'Incautado' : `${b.strikes} de 3`}</dd></div>
          {credits !== undefined && <div><dt>Te quedan</dt><dd>{fmtCredits(credits)}</dd></div>}
        </dl>}
        {b?.impounded && <p className="bio">A la tercera captura el auto queda incautado. Puedes recuperarlo en el garaje.</p>}
        <div className="actions"><Btn kind="primary" auto onClick={go}>Volver a la calle</Btn><Btn onClick={() => { garageEntry.tab = 'mine'; game().enterGarage(); }}>Garaje</Btn><Btn onClick={() => game().toMenu()}>Menú</Btn></div>
      </div>
      <Hints items={[H_MOVE, H_OK]} />
    </main>
  );
}

export function Stats({ onBack }: { onBack: () => void }) {
  const { profile, events, rivals, vehicles } = useUi();
  const u: Units = useUi((s) => s.settings?.gameplay.units ?? 'kmh');
  if (!profile) return <Page title="Estadísticas" onBack={onBack} hints={[H_BACK]}><p className="empty">Todavía no hay una partida guardada.</p></Page>;
  const s = profile.stats, medals = [0, 0, 0, 0];
  for (const c of Object.values(profile.completed)) medals[c.medal] = (medals[c.medal] ?? 0) + 1;
  const records = events.filter((e) => profile.completed[e.id]);
  const D = ({ t, v }: { t: string; v: string }) => <div><dt>{t}</dt><dd>{v}</dd></div>;
  return (
    <Page title="Estadísticas" note={`${fmtDuration(s.playTime)} al volante`} wallet onBack={onBack} hints={[H_BACK]} className="stats">
      <section className="st-lead"><dl><div><dt>Velocidad máxima</dt><dd>{fmtInt(toSpeed(s.topSpeed, u))}<small>{speedUnit(u)}</small></dd></div><div><dt>Distancia total</dt><dd>{fmtDistance(s.distance, u)}</dd></div></dl></section>
      <section><h2>Carreras</h2><dl className="slats"><D t="Disputadas" v={fmtInt(s.races)} /><D t="Ganadas" v={fmtInt(s.wins)} /><D t="Efectividad" v={s.races ? `${Math.round((s.wins / s.races) * 100)} %` : '—'} /><D t="Rivales vencidos" v={`${profile.defeatedRivals.length} de ${rivals.length}`} /><D t="Mejor derrape" v={fmtInt(s.driftScore)} /><D t="Vehículos" v={`${profile.owned.length} de ${vehicles.length}`} /></dl></section>
      <section><h2>Policía</h2><dl className="slats"><D t="Persecuciones" v={fmtInt(s.pursuits)} /><D t="Escapes" v={fmtInt(s.escapes)} /><D t="Capturas" v={fmtInt(s.busts)} /><D t="Persecución más larga" v={fmtTime(s.longestPursuit, 0)} /><D t="Botín acumulado" v={fmtInt(s.bounty)} /></dl></section>
      <section><h2>Marcas en una persecución</h2><dl className="slats">{(['bounty', 'cost', 'time', 'taken', 'paint', 'blocks', 'spikes', 'breakers', 'infractions'] as const).map((k) => <D key={k} t={MARK[k].t} v={MARK[k].f === 's' ? fmtTime(profile.marks[k] ?? 0, 0) : fmtInt(profile.marks[k] ?? 0)} />)}</dl></section>
      <section className="st-rec"><h2>Récords<span className="medals"><i className="m3">{medals[3]} oro</i><i className="m2">{medals[2]} plata</i><i className="m1">{medals[1]} bronce</i></span></h2>
        {records.length ? <ul>{records.map((e) => { const c = profile.completed[e.id]!; return <li key={e.id}><span>{e.name}</span><small>{KIND[e.kind]}</small><b>{e.kind === 'drift' || e.kind === 'speedtrap' ? fmtInt(c.best) : fmtTime(c.best)}</b><em className={`medal m${c.medal}`}>{MEDAL[c.medal]}</em></li>; })}</ul>
          : <p className="empty">Termina un evento para registrar tu primera marca.</p>}
      </section>
    </Page>
  );
}
