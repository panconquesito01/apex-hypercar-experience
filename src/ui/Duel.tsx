/** Retos entre jugadores: armar la ruta en el mapa, contestar una invitación y ver quién ganó. */
import { useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react';
import { useNet } from '@/net/Online';
import { MAX_LAPS, MAX_POINTS, type DuelSpec, type DuelView, type Duelist } from '@/net/challenge';
import { CLASSES } from '@/vehicles/config/specs';
import { Btn, Stepper, Toggle, cx } from './components';
import { fmtCredits, fmtDistance, fmtTime } from './format';
import { COL, paintBase, strokeRoute } from './mapDraw';
import { snd } from './nav';
import { MapView } from './screens/MapView';
import { game, hudFrame, useUi } from './store';
import { touching } from './hud/Touch';

/** Recuerda la última ruta armada: si piden otra, no se empieza de cero. */
interface Draft { a: [number, number] | null; b: [number, number] | null; via: [number, number][]; rule: DuelSpec['rule']; trip: number; maxPi: number; nitro: boolean; traffic: boolean; collisions: boolean }
const kept: Draft = { a: null, b: null, via: [], rule: 'fixed', trip: 0, maxPi: 999, nitro: true, traffic: false, collisions: true };
const TRIPS = [{ v: 0, t: 'De A a B' }, { v: 1, t: 'Ida y vuelta' }, ...Array.from({ length: MAX_LAPS - 1 }, (_, i) => ({ v: i + 2, t: `Circuito, ${i + 2} vueltas` }))];
const ruleText = (s: Pick<DuelSpec, 'rule' | 'loop' | 'laps' | 'nitro' | 'traffic' | 'collisions' | 'maxPi'>): string => [s.rule === 'free' ? 'Ruta libre' : 'Ruta definida', s.loop ? (s.laps > 1 ? `${s.laps} vueltas` : 'ida y vuelta') : 'de A a B', s.nitro ? 'con nitro' : 'sin nitro', s.traffic ? 'con tráfico' : 'sin tráfico', s.collisions ? 'con choques' : 'sin choques', ...(s.maxPi < 999 ? [`desempeño hasta ${s.maxPi}`] : [])].join(', ');

export function DuelDraft({ to, onDone }: { to: number; onDone: () => void }) {
  const { room, me } = useNet(), units = useUi((s) => s.settings?.gameplay.units ?? 'kmh'), [d, set] = useState<Draft>(() => ({ ...kept, a: kept.a ?? [hudFrame.telemetry.x, hudFrame.telemetry.z] })), [pen, setPen] = useState<'a' | 'b' | 'via'>(d.b ? 'via' : 'b'), [who, setWho] = useState<number[]>([to]);
  const put = (p: Partial<Draft>): void => { set((q) => { const n = { ...q, ...p }; Object.assign(kept, n); return n; }); };
  const loop = d.trip > 0, laps = Math.max(1, d.trip), here = (room?.members ?? []).filter((m) => m.id !== me && m.where === 'track'), on = who.filter((id) => here.some((m) => m.id === id));
  const plan = useMemo(() => (d.a && d.b ? game().online.duel.plan([d.a, ...d.via, d.b], loop, d.rule, laps) : null), [d.a, d.b, d.via, loop, laps, d.rule]), good = plan && !('error' in plan) ? plan : null;
  const point = (x: number, z: number, near: number): void => {
    const hit = (p: [number, number] | null): boolean => !!p && Math.hypot(p[0] - x, p[1] - z) < near, k = d.via.findIndex((p) => hit(p)); if (k >= 0) { put({ via: d.via.filter((_, i) => i !== k) }); snd('back'); return; }
    if (pen === 'via' && hit(d.b)) { put({ b: null }); setPen('b'); snd('back'); return; } snd('select'); if (pen === 'a') { put({ a: [x, z] }); setPen(d.b ? 'via' : 'b'); } else if (pen === 'b') { put({ b: [x, z] }); setPen('via'); } else if (d.via.length < MAX_POINTS - 2) put({ via: [...d.via, [x, z]] });
  };
  const send = (): void => { if (!good || !on.length) return; game().online.duel.send({ pts: good.pts, cps: good.cps, length: good.length, loop, laps, rule: d.rule, maxPi: d.maxPi, nitro: d.nitro, traffic: d.traffic, collisions: d.collisions, who: on }); onDone(); game().resume(); };
  const marks = [...(good ? [{ x: good.start[0], z: good.start[1], t: 'A' }] : d.a ? [{ x: d.a[0], z: d.a[1], t: 'A' }] : []), ...d.via.map((p, i) => ({ x: p[0], z: p[1], t: String(i + 1) })), ...(d.b ? [{ x: d.b[0], z: d.b[1], t: 'B' }] : [])];
  return (
    <MapView plan={{ marks, line: good?.line ?? null, onPoint: point, onClose: onDone, panel: <>
      <h1>Reto</h1>
      <p className="fine">{pen === 'a' ? 'Toca dónde empieza.' : pen === 'b' ? 'Toca dónde termina.' : 'Toca para sumar puntos intermedios. Toca uno para quitarlo.'}</p>
      <Stepper label="Punto" value={pen} options={[{ v: 'a', t: 'Salida (A)' }, { v: 'b', t: 'Meta (B)' }, { v: 'via', t: `Intermedio (${d.via.length})` }]} onChange={setPen} />
      <div className="map-zoom"><Btn onClick={() => put({ a: [hudFrame.telemetry.x, hudFrame.telemetry.z] })}>Salir desde mi auto</Btn>{(d.b || d.via.length > 0) && <Btn onClick={() => { put({ b: null, via: [] }); setPen('b'); }}>Borrar</Btn>}</div>
      <Stepper label="Recorrido" value={d.trip} options={TRIPS} onChange={(trip) => put({ trip })} />
      <Stepper label="Reglas" value={d.rule} options={[{ v: 'fixed', t: 'Ruta definida' }, { v: 'free', t: 'Ruta libre' }]} onChange={(rule) => put({ rule })} />
      <Stepper label="Clase máxima" value={d.maxPi} options={[{ v: 999, t: 'Sin límite' }, ...CLASSES.filter((c) => c.max < 999).map((c) => ({ v: c.max, t: `${c.id} (${c.max})` }))]} onChange={(maxPi) => put({ maxPi })} />
      <div className="d-opts"><Toggle label="Nitro" value={d.nitro} onChange={(nitro) => put({ nitro })} /><Toggle label="Tráfico" value={d.traffic} onChange={(traffic) => put({ traffic })} /><Toggle label="Choques" value={d.collisions} onChange={(collisions) => put({ collisions })} /></div>
      {here.length > 1 ? <div className="d-opts" role="group" aria-label="Retados">{here.map((m) => <Toggle key={m.id} label={m.name} value={who.includes(m.id)} onChange={(v) => setWho((w) => (v ? [...w, m.id] : w.filter((i) => i !== m.id)))} />)}</div> : here[0] && <p>Contra <b>{here[0].name}</b></p>}
      <div className="map-act"><p role="status" className={cx('d-sum', plan && 'error' in plan && 'bad')}>{!plan ? 'Falta la meta.' : 'error' in plan ? plan.error : !on.length ? 'Nadie de la lista está en la calle.' : `${fmtDistance(plan.length, units)}${laps > 1 ? ` por vuelta, ${fmtDistance(plan.length * laps, units)} en total` : ''}, ${plan.cps.length} ${plan.cps.length === 1 ? 'control' : 'controles'}`}</p><Btn kind="primary" locked={!good || !on.length} onClick={send}>Enviar reto</Btn><Btn snd="back" className="btn-back" onClick={onDone}>Volver</Btn></div>
    </> }} />
  );
}

/** Ruta de la invitación, encuadrada. */
function RouteThumb({ v }: { v: DuelView }) {
  const ref = useRef<HTMLCanvasElement>(null), map = useUi((s) => s.map), s = v.spec;
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d'); if (!c || !g || !map) return; const p = game().online.duel.plan(s.pts, s.loop, s.rule, s.laps), dpr = Math.min(2, devicePixelRatio || 1); if ('error' in p) return; const w = (c.width = Math.round(c.clientWidth * dpr)), h = (c.height = Math.round(c.clientHeight * dpr)); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < p.line.length; i += 2) { x0 = Math.min(x0, p.line[i]!); x1 = Math.max(x1, p.line[i]!); z0 = Math.min(z0, p.line[i + 1]!); z1 = Math.max(z1, p.line[i + 1]!); }
    const k = Math.min(w / (x1 - x0 + 160), h / (z1 - z0 + 160)), ox = w / 2 - ((x0 + x1) / 2) * k, oy = h / 2 - ((z0 + z1) / 2) * k; g.fillStyle = COL.land; g.fillRect(0, 0, w, h); g.setTransform(k, 0, 0, k, ox, oy); paintBase(g, map, k / dpr, dpr); g.setTransform(1, 0, 0, 1, 0, 0); strokeRoute(g, p.line, k, ox, oy); g.lineWidth = 7 * dpr; g.strokeStyle = COL.ink; g.stroke(); g.lineWidth = 4 * dpr; g.strokeStyle = COL.amber; g.stroke();
    const L = p.line, n = L.length; for (const [x, z, col] of [[L[0]!, L[1]!, COL.green], ...(s.loop ? [] : [[L[n - 2]!, L[n - 1]!, COL.red] as const])] as const) { g.beginPath(); g.arc(x * k + ox, z * k + oy, 6 * dpr, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 2 * dpr; g.strokeStyle = COL.ink; g.stroke(); }
  }, [map, s]);
  return <canvas ref={ref} className="d-thumb" role="img" aria-label="Recorrido del reto" />;
}
const outText = (r: Duelist): string => ({ '': '', abandono: 'Abandonó', tiempo: 'Fuera de tiempo', posiciones: 'Descalificado', auto: 'Auto no permitido' })[r.out] || 'No llegó';

/** Tarjeta sobre la conducción: no detiene el juego ni tapa la calle. */
export function DuelCard() {
  const v = useNet((s) => s.duel), me = useNet((s) => s.me), units = useUi((s) => s.settings?.gameplay.units ?? 'kmh'), touch = useUi(touching), pad = useUi((s) => s.padConnected), driving = useUi((s) => s.screen === 'driving'), [left, setLeft] = useState(0), api = (): ReturnType<typeof game>['online']['duel'] => game().online.duel;
  const mine = v?.racers.find((r) => r.id === me), ask = mine?.answer === 'wait', done = v?.phase === 'FINISHED', open = v?.phase === 'INVITED' || v?.phase === 'ACCEPTED';
  useEffect(() => { if (!open) return; const end = performance.now() + (v?.left ?? 0) * 1000, f = (): void => setLeft(Math.max(0, Math.ceil((end - performance.now()) / 1000))); f(); const t = setInterval(f, 250); return () => clearInterval(t); }, [open, v?.id, v?.left]);
  useLayoutEffect(() => {
    if (!driving || !v || (!ask && !done)) return; const key = (e: KeyboardEvent): void => { if (e.repeat || e.target instanceof HTMLInputElement) return; if (e.code === 'KeyY') { if (ask) api().accept(); else api().rematch(); } else if (e.code === 'KeyN') { if (ask) api().decline(); else api().close(); } else if (e.code === 'KeyT' && ask) api().decline(true); else return; e.preventDefault(); e.stopPropagation(); };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, [driving, v, ask, done]);
  if (!v || !mine || v.phase === 'COUNTDOWN' || v.phase === 'RACING' || v.phase === 'READY') return null;
  const by = v.racers.find((r) => r.id === v.by)?.name ?? 'Alguien', k = (c: string): string => (touch || pad || !driving ? '' : ` (${c})`), wait = v.racers.filter((r) => (v.phase === 'PREPARING' ? !r.ready && !r.out : r.answer === 'wait')).map((r) => r.name), hold = { onMouseDown: (e: { preventDefault(): void }) => e.preventDefault() };
  return (
    <section className={cx('duel', done && 'is-done')} aria-label="Reto" aria-live="polite" {...hold}>
      {done ? <>
        <h2>{v.racers[0]?.id === me ? 'Ganaste el reto' : `Ganó ${v.racers[0]?.name ?? ''}`}</h2>{v.reason && <p>{v.reason}</p>}
        <ol>{v.racers.map((r) => <li key={r.id} className={cx(r.id === me && 'me')}><b>{r.place}</b><span>{r.name}</span><em>{r.time === null ? outText(r) : fmtTime(r.time)}</em></li>)}</ol>
        <p className="d-pay">{mine.reward ? `+${fmtCredits(mine.reward)}` : v.paid >= 3 ? 'Ya corrieron varias veces esta hora: por ahora no hay premio.' : 'Sin premio.'}</p>
        <div className="actions"><Btn kind="primary" onClick={() => api().rematch()}>{`Revancha${k('Y')}`}</Btn><Btn snd="back" onClick={() => api().close()}>{`Seguir${k('N')}`}</Btn></div>
      </> : open ? <>
        <h2>{ask ? `${by} te reta` : 'Reto enviado'}</h2><RouteThumb v={v} />
        <p><b>{fmtDistance(v.spec.length * v.spec.laps, units)}</b>. {ruleText(v.spec)}.</p>
        <p className="d-cars">{v.racers.filter((r) => r.id !== me).map((r) => `${r.name}: ${game().vehicleName(r.vehicle)}${r.pi ? `, ${r.pi}` : ''}`).join(' · ')}</p>
        {ask ? <div className="actions"><Btn kind="primary" onClick={() => api().accept()}>{`Aceptar${k('Y')}`}</Btn><Btn onClick={() => api().decline()}>{`Rechazar${k('N')}`}</Btn><Btn onClick={() => api().decline(true)}>{`Pedir otra ruta${k('T')}`}</Btn></div>
          : <div className="actions"><span>Falta {wait.join(', ')}</span><Btn onClick={() => api().cancel()}>Cancelar</Btn></div>}
        <i className="d-left" aria-label={`Quedan ${left} segundos`}>{left}</i>
      </> : <><h2>En la parrilla</h2><p>{wait.length ? `Cargando: ${wait.join(', ')}` : 'Todos listos'}</p><div className="actions"><Btn onClick={() => api().cancel()}>Retirarme</Btn></div></>}
    </section>
  );
}
