/** Carga, menú principal, pausa y créditos. */
import { useState } from 'react';
import type { WeatherKind } from '@/shared/contracts';
import { Btn, Confirm, H_BACK, H_MOVE, H_OK, Hints, Page, Slider, Stepper } from '../components';
import { fmtClock, fmtCredits, fmtDistance, fmtInt } from '../format';
import { KIND, WEATHER } from '../labels';
import { useBack } from '../nav';
import { garageEntry, openSub } from '../route';
import { modelOf } from '@/shared/model';
import { useNet } from '@/net/Online';
import { game, hudFrame, useUi } from '../store';

/** Lo que se ve lo dibuja la pantalla de arranque de index.html (ui/boot); aquí van la accesibilidad y el aviso de error. */
export function Loading() {
  const { progress, label, error } = useUi((s) => s.loading);
  const pct = Math.floor(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <main className="loading" data-layer aria-label="Cargando">
      <div className="sr" role="progressbar" aria-label="Progreso de carga" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${label}, ${pct} %`} />
      {error && <div className="load-err" role="alert"><h2>No se pudo cargar el juego</h2><p>{error}</p><Btn kind="primary" auto onClick={() => location.reload()}>Reintentar</Btn></div>}
    </main>
  );
}

export const Wordmark = () => <div className="wordmark"><b>APEX</b><span>Hypercar Experience</span></div>;

/** Aporte voluntario: es un enlace normal, sin código de terceros, y no da nada dentro del juego. */
const COFFEE = 'https://buymeacoffee.com/davidrivera2077';

export function Menu() {
  const { profile, vehicles, rivals, map, gpuWarning } = useUi();
  const [warn, setWarn] = useState(true);
  useBack(() => undefined);
  const car = vehicles.find((v) => v.id === modelOf(profile?.vehicle ?? '')), party = useNet((s) => (s.room?.config.live ? s.room.members.length : 0));
  const started = !!profile && (profile.stats.playTime > 0 || profile.stats.distance > 0);
  const next = rivals.find((r) => r.rank === profile?.career.stage);
  const units = useUi((s) => s.settings?.gameplay.units ?? 'kmh');
  const items: { t: string; v: string; go: () => void; off?: boolean }[] = [
    { t: 'Continuar', v: started ? 'Última partida' : 'Sin partida previa', go: () => game().continueGame(), off: !started },
    { t: 'Conducción libre', v: map ? `${map.districts.length} distritos` : '', go: () => game().startFreeRoam() },
    { t: 'Modo carrera', v: next ? `Puesto ${next.rank}: ${next.alias}` : 'La corona es tuya', go: () => openSub('career') },
    { t: 'Multijugador', v: party ? `Partida abierta, ${party} en línea` : 'Con amigos, hasta 8', go: () => useUi.setState({ screen: 'online' }) },
    { t: 'Garaje', v: car?.name ?? '', go: () => { garageEntry.tab = 'mine'; game().enterGarage(); } },
    { t: 'Concesionario', v: `${vehicles.length} autos`, go: () => { garageEntry.tab = 'dealer'; game().enterGarage(); } },
    { t: 'Mapa', v: '', go: () => openSub('map') },
    { t: 'Estadísticas', v: profile ? fmtDistance(profile.stats.distance, units) : '', go: () => openSub('stats') },
    { t: 'Configuración', v: '', go: () => openSub('settings') },
    { t: 'Créditos', v: '', go: () => openSub('credits') },
  ];
  const auto = started ? 0 : 1;
  return (
    <main className="menu" data-layer aria-label="Menú principal">
      <Wordmark />
      {profile && <p className="menu-driver"><b>{fmtCredits(profile.credits)}</b><b>{fmtInt(profile.reputation)} REP</b></p>}
      <nav aria-label="Menú principal">
        {items.map((m, i) => (
          <button key={m.t} type="button" className="menu-row" aria-disabled={m.off || undefined} data-autofocus={i === auto || undefined} onClick={() => { if (!m.off) m.go(); }}>
            <span>{m.t}</span><small>{m.v}</small>
          </button>
        ))}
      </nav>
      {gpuWarning && warn && <div className="warn" role="alert"><p>{gpuWarning}</p><Btn onClick={() => setWarn(false)}>Entendido</Btn></div>}
      <Hints items={[{ ...H_MOVE, k: '↑ ↓' }, H_OK]} />
      <a className="coffee" href={COFFEE} target="_blank" rel="noopener noreferrer" aria-label="Invítame un café, opcional (se abre en otra pestaña)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10.5h1.5a2.5 2.5 0 0 1 0 5H17M8 3.2c-1 1.2 1 2 0 3.3M12.5 3.2c-1 1.2 1 2 0 3.3" /></svg>
        <span><b>Invítame un café</b><small>Opcional: el juego es gratis</small></span>
      </a>
    </main>
  );
}

const WEATHERS = (Object.keys(WEATHER) as WeatherKind[]).map((v) => ({ v, t: WEATHER[v] }));
export function Paused() {
  // La simulación está detenida (salvo en línea): basta con leer el fotograma una vez al montar.
  const [race] = useState(() => (hudFrame.race ? { name: hudFrame.race.name, kind: hudFrame.race.kind } : null));
  const [place] = useState(() => hudFrame.district), [chased] = useState(() => hudFrame.pursuit.state !== 'none');
  const [hour, setHour] = useState(() => Math.round(hudFrame.clock * 2) / 2 % 24);
  const [weather, setWeather] = useState<WeatherKind | ''>('');
  const [ask, setAsk] = useState<'abandon' | 'menu' | null>(null);
  const room = useNet((s) => s.room), live = room?.config.live === true, friends = live ? room.members.length - 1 : 0, online = room !== null && !live, host = room?.members.find((m) => m.id === useNet.getState().me)?.host ?? false;
  const duel = useNet((s) => s.duel !== null && s.duel.phase !== 'FINISHED'), resume = (): void => game().resume();
  useBack(resume);
  return (
    <>
      <main className="paused" data-layer aria-label="Pausa">
        <h1>{online ? 'Menú' : 'Pausa'}</h1>
        <p className="paused-at">{race ? `${race.name}, ${KIND[race.kind].toLowerCase()}` : place ? `Conducción libre en ${place}` : 'Conducción libre'}</p>
        <nav aria-label="Pausa">
          <button type="button" className="menu-row" data-autofocus onClick={resume}><span>Reanudar</span></button>
          {online && <button type="button" className="menu-row" onClick={() => game().online.back()}><span>{race ? 'Abandonar y volver a la sala' : 'Volver a la sala'}</span></button>}
          {online && host && <button type="button" className="menu-row" onClick={() => game().online.end()}><span>Terminar para todos</span></button>}
          {!online && race && !duel && <button type="button" className="menu-row" onClick={() => game().restartEvent()}><span>Reiniciar evento</span></button>}
          {!online && race && <button type="button" className="menu-row" onClick={() => setAsk('abandon')}><span>{duel ? 'Abandonar el reto' : 'Abandonar evento'}</span></button>}
          {!online && <button type="button" className="menu-row" onClick={() => openSub('party')}><span>{live ? 'Partida con amigos' : 'Invitar amigos'}</span>{live && <small>{friends ? `${friends + 1} jugadores` : 'Abierta'}</small>}</button>}
          <button type="button" className="menu-row" onClick={() => openSub('map')}><span>Mapa</span></button>
          {!online && !race && !chased && <button type="button" className="menu-row" onClick={() => game().startPursuit()}><span>Provocar persecución</span></button>}
          {!online && !race && <button type="button" className="menu-row" onClick={() => openSub('career')}><span>Modo carrera</span></button>}
          {!online && !race && <button type="button" className="menu-row" onClick={() => { garageEntry.tab = 'mine'; game().enterGarage(); }}><span>Garaje</span></button>}
          <button type="button" className="menu-row" onClick={() => openSub('settings')}><span>Configuración</span></button>
          {!online && <button type="button" className="menu-row" onClick={() => (race ? setAsk('menu') : game().toMenu())}><span>Menú principal</span></button>}
        </nav>
        {online && <p className="paused-at">La partida sigue mientras este menú está abierto.</p>}
        {live && friends > 0 && <p className="paused-at">Tus amigos siguen jugando; tu auto queda quieto y no estorba.</p>}
        {!online && !race && (!live || host) && (
          <section className="conditions" aria-label="Condiciones">
            <Slider label="Hora" value={hour} min={0} max={23.5} step={0.5} format={fmtClock} onChange={(h) => { setHour(h); game().setTime(h); }} />
            <Stepper label="Clima" value={weather} options={weather === '' ? [{ v: '' as const, t: 'Sin cambios' }, ...WEATHERS] : WEATHERS} onChange={(w) => { setWeather(w); if (w) game().setWeather(w); }} />
          </section>
        )}
        <Hints items={[H_MOVE, H_OK, { ...H_BACK, t: 'Reanudar' }]} />
      </main>
      {ask && <Confirm title={ask === 'abandon' ? '¿Abandonar el evento?' : '¿Salir al menú?'} body="Perderás el avance de esta carrera. Tus créditos y tu reputación no cambian." ok={ask === 'abandon' ? 'Abandonar' : 'Salir al menú'} danger
        onCancel={() => setAsk(null)} onOk={() => { setAsk(null); if (ask === 'abandon') game().abandonEvent(); else game().toMenu(); }} />}
    </>
  );
}

const FONTS = [
  { name: 'Saira', by: 'Omnibus-Type', url: 'https://github.com/Omnibus-Type/Saira' },
  { name: 'Atkinson Hyperlegible Next', by: 'Braille Institute', url: 'https://github.com/googlefonts/atkinson-hyperlegible-next' },
];
export function Credits({ onBack }: { onBack: () => void }) {
  const vehicles = useUi((s) => s.vehicles);
  return (
    <Page title="Créditos" note="Los modelos 3D de los vehículos son obra de sus autores y se usan según la licencia indicada. Voces de la policía generadas con ElevenLabs (elevenlabs.io)." onBack={onBack} hints={[H_MOVE, { ...H_OK, t: 'Abrir fuente' }, H_BACK]} className="credits">
      <section>
        <h2>Vehículos</h2>
        <ul className="credit-list">
          {vehicles.map((v) => (
            <li key={v.id}><b>{v.name}</b><span>{v.author || 'Autor sin verificar'}</span><span>{v.license || 'Licencia sin verificar'}</span>
              {/^https?:\/\//.test(v.sourceUrl) ? <a href={v.sourceUrl} target="_blank" rel="noreferrer">Ver fuente<span className="sr"> de {v.name}</span></a> : <em>Sin enlace</em>}</li>
          ))}
        </ul>
        {vehicles.length === 0 && <p className="empty">Todavía no hay vehículos cargados.</p>}
      </section>
      <aside>
        <h2>Tipografías</h2>
        <ul className="credit-fonts">{FONTS.map((f) => <li key={f.name}><b>{f.name}</b><span>{f.by}, SIL Open Font License 1.1</span><a href={f.url} target="_blank" rel="noreferrer">Ver fuente<span className="sr"> de {f.name}</span></a></li>)}</ul>
        <h2>Aviso</h2>
        <p>Proyecto personal sin relación con los fabricantes. Las marcas y los nombres de los vehículos pertenecen a sus titulares. La ciudad, los rivales y los eventos son ficticios.</p>
      </aside>
    </Page>
  );
}
