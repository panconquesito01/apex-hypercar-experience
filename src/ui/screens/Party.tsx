/** Partida abierta: tu conducción libre con amigos que entran y salen cuando quieren. */
import { useEffect, useRef, useState } from 'react';
import { useNet } from '@/net/Online';
import { CHAT_MAX, MAX_PLAYERS, NAME_MAX, type RoomState } from '@/net/protocol';
import { Btn, ClassBadge, Confirm, Field, H_BACK, H_MOVE, H_OK, Page, Toggle, cx } from '../components';
import { DuelDraft } from '../Duel';
import { game, hudFrame, toast, useUi } from '../store';

export function Party({ onBack }: { onBack: () => void }) {
  const room = useNet((s) => s.room), code = room?.config.live ? room.code : '';
  return room && code ? <Open key={code} room={room} onBack={onBack} /> : <Invite onBack={onBack} />;
}

/** Antes de abrirla: solo hace falta un nombre. */
function Invite({ onBack }: { onBack: () => void }) {
  const { name, status, error } = useNet(), [nick, setNick] = useState(name), [asked, setAsked] = useState(false), busy = asked && status !== 'off';
  const open = (): void => { if (nick.trim() && !busy) { setAsked(true); game().online.share(nick); } };
  return (
    <Page title="Invitar amigos" note="Tu partida sigue igual: ellos entran a tu ciudad." onBack={onBack} hints={[H_MOVE, H_OK, H_BACK]} className="party">
      <section className="p-open">
        <p className="p-lead">Abre tu partida y manda el enlace. Hasta {MAX_PLAYERS - 1} amigos pueden entrar cuando quieran, desde el computador o el teléfono, sin instalar nada.</p>
        <ul className="p-facts"><li>Cada quien usa su auto y conserva su dinero y su reputación.</li><li>Cuando están cerca comparten el tráfico, la hora, el clima y las patrullas.</li><li>Puedes correr eventos, ir al garaje o pausar sin sacar a nadie.</li></ul>
        <h2>Tu nombre</h2>
        <div className="p-row"><Field label="Nombre" value={nick} max={NAME_MAX} auto={!name} onChange={setNick} onEnter={open} /><Btn kind="primary" auto={!!name} locked={!nick.trim() || busy} onClick={open}>{busy ? 'Abriendo…' : 'Abrir mi partida'}</Btn></div>
        <p className={cx('inline-msg', error && 'bad')} role="status">{error}</p>
      </section>
    </Page>
  );
}

function Open({ room, onBack }: { room: RoomState; onBack: () => void }) {
  const { me: myId, urls, ping, status, error } = useNet(), vehicles = useUi((s) => s.vehicles), api = game().online, [leaving, setLeaving] = useState(false), [foe, setFoe] = useState(0), duel = useNet((s) => s.duel), [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const me = room.members.find((m) => m.id === myId), host = me?.host ?? false, out = me?.where !== 'track', c = room.config, busy = !!hudFrame.race || hudFrame.pursuit.state === 'pursuit' || hudFrame.pursuit.state === 'searching';
  const local = urls.length === 0 && /^(localhost|127\.)/.test(location.hostname), link = `${urls[0] ?? `${location.origin}/`}?sala=${room.code}`, free = MAX_PLAYERS - room.members.length;
  const copy = (): void => { (navigator.clipboard?.writeText(link) ?? Promise.reject(new Error())).then(() => toast('Enlace copiado', 'Mándaselo a tus amigos', 'good'), () => toast('No se pudo copiar', 'Dicta el código de la partida.', 'bad')); };
  const send = (): void => { navigator.share({ title: 'APEX', text: 'Entra a mi partida de APEX', url: link }).catch((e: unknown) => { if (!(e instanceof DOMException && e.name === 'AbortError')) copy(); }); };
  const far = (id: number): string => { const p = hudFrame.blips.find((b) => b.kind === 'player' && b.label === room.members.find((m) => m.id === id)?.name); if (!p || out) return ''; const d = Math.hypot(p.x - hudFrame.telemetry.x, p.z - hudFrame.telemetry.z); return d < 950 ? `A ${Math.max(10, Math.round(d / 10) * 10)} m` : `A ${(d / 1000).toLocaleString('es', { maximumFractionDigits: 1 })} km`; };
  if (foe) return <DuelDraft to={foe} onDone={() => setFoe(0)} />;
  return (
    <Page title="Partida con amigos" note={status === 'on' ? `${room.members.length} de ${MAX_PLAYERS} jugadores${ping === null ? '' : `, ${ping} ms`}` : 'Reconectando…'} onBack={onBack} hints={[H_MOVE, H_OK, H_BACK]} className="online is-room party">
      <section className="o-side">
        <h2>Invitar</h2>
        <div className="p-code"><small>Código</small><b>{room.code}</b></div>
        {local ? <p className="fine">Ahora solo se puede entrar desde este equipo. Para jugar con otros, abre el juego desde la web o con Iniciar-APEX.ps1 -Multijugador.</p> : <>
          <Btn kind="primary" auto onClick={copy}>Copiar enlace</Btn>{typeof navigator.share === 'function' && <Btn onClick={send}>Compartir</Btn>}<p className="p-link">{link}</p></>}
        {host && <div className="p-opts"><Toggle label="Choques" value={c.collisions} onChange={(collisions) => api.config({ collisions })} /><Toggle label="Pública" hint="Aparece en la lista y entra cualquiera" value={c.open} onChange={(open) => api.config({ open })} /></div>}
      </section>
      <section className="o-main">
        <h2>En la partida</h2>
        <ul className="players">{room.members.map((m) => { const v = vehicles.find((q) => q.id === m.vehicle), mine = m.id === myId, on = m.where === 'track'; return (
          <li key={m.id} className={cx(mine && 'me', on && 'is-ok')}>{v ? <ClassBadge v={v} /> : <span className="cls" />}<b>{m.name}</b><small>{v?.name ?? m.vehicle}</small>
            <em className={cx(on && 'ok')}>{mine ? (host ? 'Anfitrión' : 'Tú') : on ? far(m.id) || 'En la calle' : 'En el menú'}</em>
            {!mine && <div className="p-acts">
              {on && !out && <><button type="button" className="p-duel-go" aria-disabled={busy || !!duel || undefined} onClick={() => { if (duel && duel.phase !== 'FINISHED') toast('Ya tienes un reto en curso', undefined, 'bad'); else if (busy) toast('Ahora no se puede', hudFrame.race ? 'Termina o abandona el evento primero.' : 'Primero escapa de la policía.', 'bad'); else { api.duel.close(); setFoe(m.id); } }} aria-label={`Retar a ${m.name}`}>Retar a carrera</button>
                <button type="button" aria-disabled={busy || undefined} onClick={() => { if (busy) toast('Ahora no se puede', hudFrame.race ? 'Termina o abandona el evento primero.' : 'Primero escapa de la policía.', 'bad'); else if (!api.goTo(m.id)) toast('Todavía no se sabe dónde está', undefined, 'bad'); }} aria-label={`Ir con ${m.name}`}>Ir a su lado</button>
                <button type="button" onClick={() => { api.track(m.id); toast(`GPS hacia ${m.name}`, undefined, 'good'); }} aria-label={`Marcar a ${m.name} en el GPS`}>GPS</button></>}
              {host && <button type="button" onClick={() => api.kick(m.id)} aria-label={`Sacar a ${m.name}`}>Sacar</button>}
            </div>}</li>); })}
          {free > 0 && <li className="free">{free === 1 ? 'Queda 1 lugar libre' : `Quedan ${free} lugares libres`}</li>}
        </ul>
        <div className="o-go"><p role="status" className={cx(error && 'bad')}>{error}</p><div className="actions">
          {out && <Btn kind="primary" onClick={api.enter}>Salir a la calle</Btn>}
          <Btn onClick={() => setLeaving(true)}>{host && room.members.length === 1 ? 'Cerrar partida' : 'Dejar la partida'}</Btn></div></div>
      </section>
      <section className="o-chat"><Chat /></section>
      {leaving && <Confirm title={host && room.members.length === 1 ? '¿Cerrar la partida?' : '¿Dejar la partida?'} body={`Sigues jugando en solitario, justo donde estás.${host && room.members.length > 1 ? ' Otro jugador queda como anfitrión.' : ''}`} ok={host && room.members.length === 1 ? 'Cerrar' : 'Dejar'} onCancel={() => setLeaving(false)} onOk={() => { setLeaving(false); api.part(); toast('Juegas en solitario'); onBack(); }} />}
    </Page>
  );
}

export function Chat() {
  const chat = useNet((s) => s.chat), [text, setText] = useState(''), list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.scrollTo(0, 1e6); }, [chat]);
  const send = (): void => { if (text.trim()) { game().online.chat(text); setText(''); } };
  return (
    <>
      <h2>Mensajes</h2>
      <ul className="chat" ref={list} aria-live="polite">{chat.map((m) => <li key={m.n}><b>{m.from}</b> {m.text}</li>)}{chat.length === 0 && <li className="empty">Todavía nadie escribió.</li>}</ul>
      <div className="say"><Field label="Escribe un mensaje" value={text} max={CHAT_MAX} onChange={setText} onEnter={send} /><Btn locked={!text.trim()} onClick={send}>Enviar</Btn></div>
    </>
  );
}
