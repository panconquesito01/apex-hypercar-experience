/** Multijugador: lista de salas y sala. El estado llega de `useNet`; las acciones pasan por `game().online`. */
import { useEffect, useState } from 'react';
import type { EventInfo, Profile, VehicleInfo, WeatherKind } from '@/shared/contracts';
import { useNet } from '@/net/Online';
import { MAX_PLAYERS, NAME_MAX, cleanCode, type Member, type RoomPhase, type RoomState } from '@/net/protocol';
import { Chat, Party } from './Party';
import { CarBrowser } from '../CarBrowser';
import { Btn, ClassBadge, Confirm, Field, H_BACK, H_MOVE, H_OK, Page, Row, Slider, Stepper, Toggle, cx } from '../components';
import { fmtClock, fmtTime } from '../format';
import { DISTRICT, KIND, WEATHER } from '../labels';
import { focusFirst, useBack } from '../nav';
import { game, toast, useUi } from '../store';

const PHASE: Record<RoomPhase, string> = { lobby: 'En espera', loading: 'Cargando', race: 'En carrera', roam: 'Paseo libre' };
const WHERE: Record<Member['where'], string> = { room: '', loading: 'Cargando', track: 'En pista' };
const invited = (): string => cleanCode(new URLSearchParams(location.search).get('sala') ?? '');
let usedInvite = false;

export function Online() {
  const room = useNet((s) => s.room), code = room?.code, [fresh] = useState(() => invited().length === 5 && !usedInvite && !useNet.getState().name), on = useNet((s) => s.status === 'on');
  useEffect(() => { const c = invited(); if (fresh && on && c && !usedInvite) { usedInvite = true; game().online.join(c); } }, [fresh, on]);
  useEffect(() => { const root = document.querySelector<HTMLElement>('.apex'); if (root) focusFirst(root); }, [code]);
  return room ? room.config.live ? <Party onBack={() => useUi.setState({ screen: 'menu' })} /> : <Room room={room} /> : fresh ? <Invited /> : <Lobby />;
}

/** Llegó con un enlace: solo falta su nombre. */
function Invited() {
  const { status, name, error } = useNet(), api = game().online, [nick, setNick] = useState(name), [asked, setAsked] = useState(false), busy = asked && status !== 'off' && !error;
  const enter = (): void => { if (!nick.trim() || busy) return; setAsked(true); if (status === 'on' && nick.trim() === name) api.join(invited()); else { usedInvite = false; api.connect(nick); } };
  return (
    <Page title="Te invitaron a jugar" note={`Partida ${invited()}`} onBack={api.exit} hints={[H_MOVE, H_OK, H_BACK]} className="party">
      <section className="p-open">
        <p className="p-lead">Escribe cómo quieres que te vean y entra a la ciudad de tu amigo.</p>
        <h2>Tu nombre</h2>
        <div className="p-row"><Field label="Nombre" value={nick} max={NAME_MAX} auto onChange={setNick} onEnter={enter} /><Btn kind="primary" locked={!nick.trim() || busy} onClick={enter}>{busy ? 'Entrando…' : 'Entrar'}</Btn></div>
        <p className={cx('inline-msg', error && 'bad')} role="status">{error}</p>
      </section>
    </Page>
  );
}

function Lobby() {
  const { status, name, rooms, error, ping } = useNet(), events = useUi((s) => s.events), api = game().online;
  const [nick, setNick] = useState(name), [code, setCode] = useState(invited);
  const on = status === 'on';
  useEffect(() => { if (useNet.getState().status === 'off' && useNet.getState().name && !useNet.getState().error) game().online.connect(useNet.getState().name); }, []);
  useEffect(() => { const c = invited(); if (on && c && !usedInvite) { usedInvite = true; game().online.join(c); } }, [on]);
  const connect = (): void => { if (nick.trim()) api.connect(nick); };
  return (
    <Page title="Multijugador" note={on ? `Conectado como ${name}${ping === null ? '' : `, ${ping} ms`}` : status === 'connecting' ? 'Conectando…' : 'Elige un nombre para entrar.'} onBack={api.exit} hints={[H_MOVE, H_OK, H_BACK]} className="online">
      <section className="o-side">
        <h2>Tu nombre</h2>
        <Field label="Nombre" value={nick} max={NAME_MAX} auto={!on} onChange={setNick} onEnter={connect} />
        <Btn kind={on ? 'plain' : 'primary'} locked={!nick.trim() || (on && nick.trim() === name) || status === 'connecting'} onClick={connect}>{on ? 'Cambiar nombre' : 'Conectar'}</Btn>
        <h2>Entrar con código</h2>
        <Field label="Código de sala" value={code} max={5} onChange={(v) => setCode(cleanCode(v))} onEnter={() => { if (on) api.join(code); }} className="is-code" />
        <Btn locked={!on || code.length !== 5} onClick={() => api.join(code)}>Unirse</Btn>
        <p className={cx('inline-msg', error && 'bad')} role="status">{error}</p>
      </section>
      <section className="o-main">
        <header><h2>Salas abiertas</h2><Btn locked={!on} onClick={api.create}>Crear sala</Btn></header>
        <button type="button" className="o-live" aria-disabled={!on || undefined} data-autofocus={on || undefined} onClick={() => { if (on) api.share(name); }}><b>Jugar mi partida con amigos</b><small>Sales a conducir como siempre, con tráfico, policía y eventos, y ellos entran cuando quieran con tu enlace.</small></button>
        <ul className="room-list">
          {rooms.map((r) => { const full = r.players >= MAX_PLAYERS; return (
            <li key={r.code}><button type="button" className="event-row" aria-disabled={full || undefined} onClick={() => { if (!full) api.join(r.code); }}>
              <b>{r.players}/{MAX_PLAYERS}</b><span>{r.live ? 'Partida' : 'Sala'} de {r.host}<small>{r.live ? 'Conducción libre' : r.mode === 'race' ? events.find((e) => e.id === r.event)?.name ?? 'Carrera' : 'Paseo libre'}, código {r.code}</small></span><em>{full ? 'Llena' : r.live ? 'Abierta' : PHASE[r.phase]}</em>
            </button></li>); })}
        </ul>
        {rooms.length === 0 && <p className="empty">{on ? 'No hay salas públicas ahora. Crea una e invita con su código.' : 'Conéctate para ver las salas.'}</p>}
      </section>
    </Page>
  );
}

function Room({ room }: { room: RoomState }) {
  const { me: myId, urls, error, ping } = useNet(), { vehicles, events, profile, map } = useUi(), api = game().online;
  const [leaving, setLeaving] = useState(false), [pick, setPick] = useState<'' | 'car' | 'course'>('');
  const me = room.members.find((m) => m.id === myId), host = me?.host ?? false, c = room.config, lobby = room.phase === 'lobby', edit = host && lobby;
  if (!me) return null;
  const courses = events.filter((e) => e.kind !== 'evasion'), course = events.find((e) => e.id === c.event), cars = c.equal ? vehicles : vehicles.filter((v) => profile?.owned.includes(v.id));
  const mine = cars.find((v) => v.id === me.vehicle) ?? cars.find((v) => v.id === profile?.vehicle), waiting = room.members.filter((m) => !m.host && !m.ready).length;
  const shared = urls.length > 0 || !/^(localhost|127\.)/.test(location.hostname);
  const link = `${urls[0] ?? `${location.origin}/`}?sala=${room.code}`;
  const copy = (): void => { (navigator.clipboard?.writeText(link) ?? Promise.reject(new Error())).then(() => toast('Enlace copiado', undefined, 'good'), () => toast('No se pudo copiar', 'Dicta el código de la sala.', 'bad')); };
  const why = !lobby ? (room.phase === 'roam' ? '' : 'Hay una carrera en curso. Entrarás en la próxima.') : host ? (c.mode === 'race' && room.members.length < 2 ? 'Una carrera necesita al menos dos jugadores.' : c.mode === 'race' && waiting ? `Falta${waiting > 1 ? 'n' : ''} ${waiting} por marcar «Listo».` : '') : me.ready ? 'Esperando a que el anfitrión inicie.' : 'Marca «Listo» para participar.';
  const race = c.mode === 'race', free = Math.max(0, MAX_PLAYERS - room.members.length);
  if (pick === 'car' && me.where === 'room' && profile && mine) return <CarPick cars={cars} profile={profile} value={mine} equal={c.equal} onPick={api.car} onDone={() => setPick('')} />;
  if (pick === 'course' && edit) return <CoursePick courses={courses} value={c.event} onPick={(event) => { api.config({ event }); setPick(''); }} onDone={() => setPick('')} />;
  return (
    <Page title={`Sala ${room.code}`} note={`${PHASE[room.phase]}, ${room.members.length} de ${MAX_PLAYERS} jugadores${ping === null ? '' : `, ${ping} ms`}`} onBack={() => setLeaving(true)} hints={[H_MOVE, H_OK, { ...H_BACK, t: 'Salir de la sala' }]} className="online is-room">
      <section className="o-side">
        <h2>Jugadores</h2>
        <ul className="players">{room.members.map((m) => { const v = vehicles.find((q) => q.id === m.vehicle), ok = m.host || m.ready; return (
          <li key={m.id} className={cx(m.id === myId && 'me', ok && 'is-ok')}>{v ? <ClassBadge v={v} /> : <span className="cls" />}<b>{m.name}</b><small>{v?.name ?? m.vehicle}</small>
            <em className={cx(ok && 'ok')}>{WHERE[m.where] || (m.host ? 'Anfitrión' : m.ready ? 'Listo' : 'Sin marcar')}</em>
            {host && m.id !== myId && <button type="button" onClick={() => api.kick(m.id)} aria-label={`Sacar a ${m.name}`}>Sacar</button>}</li>); })}
          {free > 0 && <li className="free">{free === 1 ? 'Queda 1 lugar libre' : `Quedan ${free} lugares libres`}</li>}
        </ul>
        <div className="invite"><p>Invita con el código <b>{room.code}</b>{shared && <> o esta dirección:<span>{link}</span></>}</p>
          {shared ? <Btn onClick={copy}>Copiar enlace</Btn> : <p className="fine">Ahora solo se puede entrar desde este equipo. Para jugar con otros de tu red, abre el juego con Iniciar-APEX.ps1 -Multijugador.</p>}</div>
      </section>

      <section className="o-main">
        <h2>{race ? course?.name ?? 'Carrera' : 'Paseo libre'}</h2>
        <p className="blurb">{race ? `${course ? `${map?.districts.find((d) => d.id === course.district)?.name ?? ''}, ${course.lengthKm.toLocaleString('es', { maximumFractionDigits: 1 })} km${course.laps > 1 ? `, ${course.laps} vueltas` : ''}. ` : ''}Sin tráfico ni policía: solo ustedes.` : 'Recorran juntos Port Meridian, sin tráfico ni policía.'}</p>
        {mine && me.where === 'room' && <button type="button" className="o-car" onClick={() => setPick('car')}><ClassBadge v={mine} /><b>{mine.name}</b><small>{c.equal ? 'Todos los autos rinden igual en esta sala' : 'Corre con el rendimiento y las mejoras de tu garaje'}</small><em>Cambiar auto</em></button>}
        <div className="o-config">
          {edit ? <>
            <Stepper label="Modo" value={c.mode} options={[{ v: 'race' as const, t: 'Carrera' }, { v: 'roam' as const, t: 'Paseo libre' }]} onChange={(mode) => api.config({ mode })} />
            {race && <Row label="Trazado"><button type="button" className="o-open" onClick={() => setPick('course')}><span>{course?.name ?? 'Elegir'}</span><small>Cambiar</small></button></Row>}
            <Slider label="Hora" value={c.hour} min={0} max={23.5} step={0.5} format={fmtClock} onChange={(hour) => api.config({ hour })} />
            <Stepper label="Clima" value={c.weather} options={(Object.keys(WEATHER) as WeatherKind[]).map((v) => ({ v, t: WEATHER[v] }))} onChange={(weather) => api.config({ weather })} />
            <Toggle label="Igualar rendimiento" hint="Cualquier auto, mismas prestaciones" value={c.equal} onChange={(equal) => api.config({ equal })} />
            <Toggle label="Choques entre jugadores" value={c.collisions} onChange={(collisions) => api.config({ collisions })} />
            <Toggle label="Mostrar en la lista" hint="Si no, solo se entra con el código" value={c.open} onChange={(open) => api.config({ open })} />
          </> : <dl className="slats">
            <div><dt>Hora</dt><dd>{fmtClock(c.hour)}</dd></div><div><dt>Clima</dt><dd>{WEATHER[c.weather]}</dd></div><div><dt>Rendimiento</dt><dd>{c.equal ? 'Igualado' : 'El de cada auto'}</dd></div><div><dt>Choques</dt><dd>{c.collisions ? 'Sí' : 'No'}</dd></div>
          </dl>}
        </div>
        <div className="o-go">
          <p role="status" className={cx(error && 'bad')}>{error || why}</p>
          <div className="actions">
            {lobby && host && <Btn kind="primary" auto locked={!!why} onClick={api.start}>{race ? 'Iniciar carrera' : 'Salir a pasear'}</Btn>}
            {lobby && !host && <Btn kind="primary" auto pressed={me.ready} onClick={() => api.ready(!me.ready)}>{me.ready ? 'Listo' : 'Estoy listo'}</Btn>}
            {room.phase === 'roam' && <Btn kind="primary" auto onClick={api.enter}>Unirse al paseo</Btn>}
            {!lobby && host && <Btn onClick={api.end}>Terminar para todos</Btn>}
          </div>
        </div>
      </section>

      <section className="o-chat">
        {room.results.length > 0 && <><h2>{room.phase === 'race' ? 'Resultados parciales' : 'Última carrera'}</h2>
          <ol className="podium">{room.results.map((r, i) => <li key={r.id} className={cx(r.id === myId && 'me')}><b>{r.time === null ? '—' : i + 1}</b><span>{r.name}</span><em>{r.time === null ? (room.phase === 'race' || room.phase === 'loading' ? 'En pista' : 'No terminó') : fmtTime(r.time)}</em></li>)}</ol></>}
        <Chat />
      </section>
      {leaving && <Confirm title="¿Salir de la sala?" body={host && room.members.length > 1 ? 'Otro jugador quedará como anfitrión.' : 'Puedes volver a entrar con el código.'} ok="Salir" onCancel={() => setLeaving(false)} onOk={api.leave} />}
    </Page>
  );
}

/** Selector de auto a pantalla completa: la lista a la izquierda y el auto elegido girando en el escenario. */
function CarPick({ cars, profile, value, equal, onPick, onDone }: { cars: VehicleInfo[]; profile: Profile; value: VehicleInfo; equal: boolean; onPick: (id: string) => void; onDone: () => void }) {
  const loading = useUi((s) => s.vehicleLoading); useBack(onDone);
  useEffect(() => { game().garageFocus('orbit'); return () => game().garageFocus('cinematic'); }, []);
  useEffect(() => { const root = document.querySelector<HTMLElement>('.apex'); if (root) focusFirst(root); return () => { setTimeout(() => { const r = document.querySelector<HTMLElement>('.apex'); if (r) focusFirst(r); }, 0); }; }, []);
  return (
    <main className="garage is-pick" data-layer aria-label="Elegir auto">
      <section className="g-left panel" aria-label="Autos"><h1>Tu auto</h1><CarBrowser vehicles={cars} profile={profile} value={value.id} auto mode="pick" onPick={onPick} /></section>
      <div className="g-stage">
        <div className="g-name"><h2>{value.name}</h2><ClassBadge v={value} /><p>{loading ? 'Cargando modelo…' : value.engine}</p></div>
        <div className="g-tools pick-go"><div className="pick-rates">{STATS.map(([k, t]) => <div className="rate" key={k}><span>{t}</span><div><div className="rbar a" role="img" aria-label={`${t}: ${Math.round(value.ratings[k] * 100)} de 100`}><i style={{ width: `${value.ratings[k] * 100}%` }} /></div><b>{Math.round(value.ratings[k] * 100)}</b></div></div>)}</div>
          <p>{equal ? 'Rendimiento igualado: elige por gusto, todos corren lo mismo.' : 'Aquí aparecen solo los autos de tu garaje.'}</p><Btn kind="primary" onClick={onDone}>Usar este auto</Btn></div>
      </div>
    </main>
  );
}
const STATS: [keyof VehicleInfo['ratings'], string][] = [['speed', 'Velocidad'], ['acceleration', 'Aceleración'], ['handling', 'Manejo'], ['drift', 'Derrape']];

function CoursePick({ courses, value, onPick, onDone }: { courses: EventInfo[]; value: string; onPick: (id: string) => void; onDone: () => void }) {
  const [kind, setKind] = useState(''), kinds = [...new Set(courses.map((e) => e.district))], list = courses.filter((e) => !kind || e.district === kind);
  useEffect(() => { const root = document.querySelector<HTMLElement>('.apex'); if (root) focusFirst(root); }, []);
  return (
    <Page title="Elegir trazado" note={`${list.length} trazados`} onBack={onDone} hints={[H_MOVE, H_OK, H_BACK]} className="courses">
      <div className="cb-cls" role="radiogroup" aria-label="Zona">{['', ...kinds].map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{k ? DISTRICT[k as EventInfo['district']] : 'Todas'}</button>)}</div>
      <ul className="course-grid">{list.map((e) => <li key={e.id}><button type="button" className={cx(e.id === value && 'is-active')} data-autofocus={e.id === value || undefined} onClick={() => onPick(e.id)}><b>{e.name}</b><small>{DISTRICT[e.district]}, {KIND[e.kind].toLowerCase()}</small><em>{e.lengthKm.toLocaleString('es', { maximumFractionDigits: 1 })} km{e.laps > 1 ? `, ${e.laps} vueltas` : ''}</em></button></li>)}</ul>
    </Page>
  );
}
