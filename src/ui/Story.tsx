/** Escenas de la campaña: una conversación corta sobre lo que haya en pantalla. Siempre se puede saltar. */
import { useEffect, useRef, useState } from 'react';
import { RIVALS } from '@/gameplay/career/rivals';
import { effective } from '@/gameplay/progression/economy';
import { defaultBuild } from '@/vehicles/config/specs';
import { Btn, ClassBadge, cx } from './components';
import { StatBars, useStatRows } from './garage/stats';
import { snd, useBack } from './nav';
import { game, useUi } from './store';

export function Story() {
  const scene = useUi((s) => s.scene), screen = useUi((s) => s.screen), started = useUi((s) => s.profile?.career.started ?? true);
  if (screen === 'loading' || screen === 'driving' || screen === 'online' || screen === 'paused' || screen === 'party') return null;
  if (scene) return <Talk key={scene.id} />;
  return started || screen !== 'menu' ? null : <Starter />;
}

function Talk() {
  const s = useUi((u) => u.scene)!, [i, setI] = useState(0), line = s.lines[i]!, last = i >= s.lines.length - 1, box = useRef<HTMLDivElement>(null), rank = RIVALS.find((r) => r.alias === line.who)?.rank;
  const next = (): void => { if (last) game().sceneDone(); else setI(i + 1); };
  useBack(() => game().sceneDone());
  useEffect(() => { box.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(); }, [i]);
  return (
    <div className="modal talk" onClick={(e) => { if (e.target === e.currentTarget) next(); }}>
      <div className="t-box" ref={box} data-layer role="dialog" aria-modal="true" aria-label={s.title}>
        <p className="t-title">{s.title}</p>
        <div className="t-line" key={i} aria-live="polite"><b className={cx(rank !== undefined && 'rival')}>{rank !== undefined && <i>{rank}</i>}{line.who}</b><p>{line.text}</p></div>
        <div className="actions"><Btn kind="primary" auto onClick={next}>{last ? 'Listo' : 'Seguir'}</Btn>{!last && <Btn snd="back" onClick={() => game().sceneDone()}>Saltar</Btn>}<span className="t-step">{i + 1} de {s.lines.length}</span></div>
      </div>
    </div>
  );
}

const PICKS = [{ id: 'vw-golf-mk1', why: 'Ligero y noble. Tracción delantera: perdona los errores.' }, { id: 'mazda-mx5-na', why: 'El que mejor dobla. Tracción trasera: se desliza si lo provocas.' }, { id: 'vw-beetle', why: 'El más lento de los tres y el más barato de preparar. Para quien quiere contarlo después.' }];
function Starter() {
  const vehicles = useUi((s) => s.vehicles), [id, setId] = useState(PICKS[0]!.id), rows = useStatRows(), v = vehicles.find((x) => x.id === id);
  useEffect(() => { game().selectVehicle(id); }, [id]);
  useBack(() => undefined);
  useEffect(() => { document.querySelector<HTMLElement>('.starter [data-autofocus]')?.focus(); }, []);
  if (!v) return null;
  return (
    <div className="starter panel" data-layer role="dialog" aria-modal="true" aria-label="Elige tu primer auto">
      <p className="t-title">Road to the Crown</p><h1>Tu primer auto</h1>
      <div className="st-picks" role="radiogroup" aria-label="Autos para empezar">{PICKS.map((q) => { const c = vehicles.find((x) => x.id === q.id); return c && <button key={q.id} type="button" role="radio" aria-checked={id === q.id} data-autofocus={q.id === id || undefined} onClick={() => setId(q.id)}><ClassBadge v={c} /><b>{c.name}</b><small>{q.why}</small></button>; })}</div>
      <StatBars now={effective(id, defaultBuild(id))} rows={rows} />
      <div className="actions"><Btn kind="primary" snd="none" onClick={() => { snd(game().chooseStarter(id) ? 'purchase' : 'error'); }}>Quedarme con este</Btn></div>
    </div>
  );
}
