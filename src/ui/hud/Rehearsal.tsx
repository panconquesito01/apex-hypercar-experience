/** Ensayo del HUD de persecución. Chrome compila un sombreador la primera vez que pinta cada tipo de dibujo (degradado recortado, brillo interior…) y mientras tanto no presenta cuadros: unos 300 ms que caían en plena persecución. Aquí se pinta una vez, casi transparente, recién abierto el menú. */
import { useEffect, useState } from 'react';
import { useUi } from '../store';
import { Star } from '../components';
const FILL = [0.12, 0.5, 0.97];
export function Rehearsal() {
  const menu = useUi((s) => s.screen !== 'loading'), driving = useUi((s) => s.screen === 'driving'), [over, setOver] = useState(false);
  useEffect(() => { if (!menu) return; const t = window.setTimeout(() => setOver(true), 2500); return () => clearTimeout(t); }, [menu]);
  useEffect(() => { if (driving) setOver(true); }, [driving]);
  if (over) return null;
  return (
    <div className="hud rehearsal" aria-hidden="true">
      {FILL.map((k, i) => (
        <section key={k} className={`h-pursuit show${i === 1 ? ' hunt' : i === 2 ? ' calm' : ''}`}>
          <div className="p-plate"><div className="p-level"><small>Nivel</small><b>{i + 2}</b></div><div className="p-mid"><div className="stars">{[1, 2, 3, 4, 5].map((n) => <Star key={n} h="ensayo" on={n < 4} />)}</div><div className="p-heat"><i style={{ transform: `scaleX(${k})` }} /></div><span className="p-state">Persecución</span></div><div className="p-bounty"><small>Botín</small><b>12,340</b></div></div>
          <div className="p-duel"><div className={`m-bust${i === 1 ? ' hot' : ''}`}><span>Captura</span><div className="bar"><i style={{ transform: `scaleX(${k})` }} /></div></div><div className="m-evade"><span>Escape</span><div className="bar"><i style={{ transform: `scaleX(${k})` }} /></div></div></div>
          <p className="p-info"><span>Patrullas <b>3</b></span><span><b>0:12</b></span></p><p className="h-backup"><span>Refuerzos en <b>0:30</b></span></p>
        </section>
      ))}
      <section className="h-gps show"><svg viewBox="0 0 24 24"><path d="M12 3v18M6 9l6-6 6 6" /></svg><div><b>300 m</b><span>A la derecha</span></div><small>1,2 km</small></section>
    </div>
  );
}
