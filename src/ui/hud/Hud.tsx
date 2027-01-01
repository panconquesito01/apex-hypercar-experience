import { Star } from '../components';
import { memo, useEffect, useRef } from 'react';
import { game } from '../store';
import { ROWS, TAGS, startHud } from './loop';

/** Marcado estático: tras montar, solo el bucle de `loop.ts` escribe en él. */
export const Hud = memo(function Hud() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? startHud(ref.current) : undefined), []);
  return (
    <div className="hud" ref={ref} role="group" aria-label="Instrumentos de conducción">
      <div className="h-tags">{Array.from({ length: TAGS }, (_, i) => <div key={i} data-h="tag"><b /><small /></div>)}</div>
      <section className="h-tower" aria-label="Carrera">
        <div className="h-event"><b data-h="rname" /><span data-h="rkind" /></div>
        <div className="h-pos">
          <div data-h="posbox"><b data-h="pos" /><i data-h="racers" /></div>
          <dl data-h="lapbox"><dt>Vuelta</dt><dd data-h="lap" /></dl>
        </div>
        <ol className="h-rows">{Array.from({ length: ROWS }, (_, i) => <li key={i} data-h="row"><b /><span /><i /></li>)}</ol>
      </section>

      <section className="h-time" aria-label="Tiempo">
        <dl><dt data-h="tlabel" /><dd data-h="time" /></dl>
        <dl data-h="remainbox"><dt>Faltan</dt><dd data-h="remain" /></dl>
        <dl data-h="scorebox" className="h-score"><dt>Puntos</dt><dd><span data-h="score" /> <small data-h="target" /></dd><div className="bar"><i data-h="scorebar" /></div></dl>
      </section>

      <section className="h-pursuit" data-h="pursuit" aria-label="Persecución policial">
        <div className="p-plate">
          <div className="p-level"><small>Nivel</small><b data-h="plevel" /></div>
          <div className="p-mid"><div className="stars">{[1, 2, 3, 4, 5].map((n) => <Star key={n} h="lamp" />)}</div><div className="p-heat"><i data-h="heat" /></div><span className="p-state" data-h="pstate" /></div>
          <div className="p-bounty"><small>Botín</small><b data-h="bounty" /></div>
        </div>
        <div className="p-duel">
          <div className="m-bust" data-h="bustbox"><span>Captura</span><div className="bar"><i data-h="bust" /></div></div>
          <div className="m-evade"><span data-h="evlabel">Escape</span><div className="bar"><i data-h="evade" /></div></div>
        </div>
        <p className="p-info"><span>Patrullas <b data-h="units" /></span><span><b data-h="dur" /></span><span className="p-more">Fuera <b data-h="taken" /></span><span className="p-more">Perdidas <b data-h="evaded" /></span><span className="p-more">Faltas <b data-h="faults" /></span><span className="p-more">Costo <b data-h="cost" /></span></p>
        <p className="h-backup" data-h="backupbox"><span>Refuerzos en <b data-h="backup" /></span></p>
      </section>

      <section className="h-gps" data-h="gps" aria-label="GPS"><svg viewBox="0 0 24 24" aria-hidden="true"><path data-h="garrow" /></svg><div><b data-h="gdist" /><span data-h="gtext" /></div><small data-h="gtotal" /></section>

      <section className="h-chain" data-h="chain" aria-label="Derrape">
        <svg viewBox="0 0 120 62" aria-hidden="true"><path d="M10 58A50 50 0 0 1 110 58" /><path className="fill" data-h="arc" pathLength={100} d="M10 58A50 50 0 0 1 110 58" /></svg>
        <div className="c-main"><b data-h="cpoints" /><em data-h="cmult" /></div>
        <span data-h="clabel" /><div className="c-grace"><i data-h="cgrace" /></div>
      </section>

      <div className="h-count" data-h="count" aria-live="assertive"><div className="lamps">{[1, 2, 3].map((n) => <i key={n} data-h="clamp" />)}</div><b data-h="countn" /></div>

      <p className="h-radio" data-h="radio" aria-live="off"><b data-h="rwho" /><span data-h="rtext" /></p>

      <div className="h-prompt" data-h="prompt" role="status" onPointerDown={() => game().press('interact')}><kbd data-h="pkey" /><span data-h="ptext" /></div>

      <section className="h-map" aria-label="Minimapa">
        <div className="h-announce" data-h="announce"><small>Entras a</small><b data-h="announcetext" /></div>
        <div className="h-mini" onPointerDown={() => game().press('map')}><canvas data-h="mini" /></div>
        <div className="h-place"><span data-h="district" /><b data-h="clock" /></div>
      </section>

      <section className="h-cluster" aria-label="Velocidad, revoluciones, marcha, nitro y pulso">
        <canvas data-h="tach" />
        <div className="h-main">
          <div className="h-gear"><b data-h="gear" /></div>
          <div className="h-tell"><span data-h="hand">Freno</span><span data-h="drift">Derrape</span></div>
          <div className="h-speed"><b data-h="digit" /><b data-h="digit" /><b data-h="digit" /><small data-h="unit" /></div>
        </div>
        <div className="h-drag gone" data-h="dragbox"><b data-h="shift" /><div className="bar"><i data-h="eheat" /></div></div>
        <div className="h-boost" data-h="boostbox"><i data-h="boost" /><small data-h="boostn" /></div>
        <div className="h-nitro" data-h="nitrobox"><span>Nitro</span><div className="bar"><i data-h="nitro" /></div></div>
        <div className="h-nitro h-pulse" data-h="pulsebox"><span>Pulso</span><div className="bar"><i data-h="pulse" /></div></div>
      </section>
    </div>
  );
});
