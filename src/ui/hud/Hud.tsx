import { memo, useEffect, useRef } from 'react';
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
        <div className="h-alert"><span data-h="pstate" /><div className="lamps">{[1, 2, 3, 4, 5].map((n) => <i key={n} data-h="lamp" />)}</div></div>
        <div className="h-meters">
          <div className="m-evade"><span>Escape</span><div className="bar"><i data-h="evade" /></div></div>
          <div className="m-bust" data-h="bustbox"><span>Captura</span><div className="bar"><i data-h="bust" /></div></div>
        </div>
        <p><span>Patrullas <b data-h="units" /></span><span><b data-h="dur" /></span><span>Botín <b data-h="bounty" /></span></p>
      </section>

      <div className="h-count" data-h="count" aria-live="assertive"><div className="lamps">{[1, 2, 3].map((n) => <i key={n} data-h="clamp" />)}</div><b data-h="countn" /></div>

      <div className="h-prompt" data-h="prompt" role="status"><kbd data-h="pkey" /><span data-h="ptext" /></div>

      <section className="h-map" aria-label="Minimapa">
        <div className="h-announce" data-h="announce"><small>Entras a</small><b data-h="announcetext" /></div>
        <div className="h-mini"><canvas data-h="mini" /></div>
        <div className="h-place"><span data-h="district" /><b data-h="clock" /></div>
      </section>

      <section className="h-cluster" aria-label="Velocidad, revoluciones, marcha y nitro">
        <canvas data-h="tach" />
        <div className="h-main">
          <div className="h-gear"><b data-h="gear" /></div>
          <div className="h-tell"><span data-h="hand">Freno</span><span data-h="drift">Derrape</span></div>
          <div className="h-speed"><b data-h="digit" /><b data-h="digit" /><b data-h="digit" /><small data-h="unit" /></div>
        </div>
        <div className="h-boost"><i data-h="boost" /></div>
        <div className="h-nitro" data-h="nitrobox"><span>Nitro</span><div className="bar"><i data-h="nitro" /></div></div>
      </section>
    </div>
  );
});
