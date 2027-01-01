/** Ajustes de manejo: gratis y reversibles. */
import type { CarSetup, VehicleBuild } from '@/shared/contracts';
import { DRIVE, STOCK_SETUP, tuned, type DriveSpec } from '@/vehicles/config/specs';
import { Btn, Slider, Stepper } from '../components';
import { game, useUi } from '../store';

type Reading = [string, (d: DriveSpec) => number];
const PUNTA: Reading = ['Punta', (d) => d.topSpeed];
/** `fx`: qué cambia de verdad en el auto, comparado con el valor de fábrica. */
const SETUP: { id: keyof CarSetup; t: string; lo: string; hi: string; hint: string; fx: Reading[] }[] = [
  { id: 'steering', t: 'Dirección', lo: 'Abierta', hi: 'Cerrada', hint: 'Cuánto gira el auto. Cerrada toma curvas más cortas, pero pierde más velocidad en ellas', fx: [['Giro', (d) => d.turn]] },
  { id: 'response', t: 'Reacción', lo: 'Suave', hi: 'Rápida', hint: 'Qué tan pronto obedece el volante. Suave es más estable a fondo', fx: [['Rapidez', (d) => d.response]] },
  { id: 'brakes', t: 'Freno', lo: 'Atrás', hi: 'Adelante', hint: 'Reparto: atrás gira más al frenar, pero necesita más metros', fx: [['Freno adelante', (d) => d.brakeFront]] },
  { id: 'drift', t: 'Derrape', lo: 'Corto', hi: 'Amplio', hint: 'Amplio abre más el ángulo y pierde más velocidad', fx: [['Ángulo', (d) => d.driftAngle]] },
  { id: 'suspension', t: 'Suspensión', lo: 'Blanda', hi: 'Firme', hint: 'Firme reacciona antes y se inclina menos; blanda agarra mejor con lluvia y fuera del asfalto', fx: [['Firmeza', (d) => d.spring], ['Pérdida con lluvia y tierra', (d) => d.rough]] },
  { id: 'gearing', t: 'Marchas', lo: 'Cortas', hi: 'Largas', hint: 'Cortas empujan más a media velocidad; largas corren más', fx: [['Empuje', (d) => d.power], PUNTA] },
  { id: 'aero', t: 'Aerodinámica', lo: 'Baja carga', hi: 'Alta carga', hint: 'Alta carga pega más el auto en curva rápida y resta punta', fx: [['Carga', (d) => d.downforce], PUNTA] },
  { id: 'nitro', t: 'Nitro', lo: 'Largo', hi: 'Fuerte', hint: 'Fuerte empuja más y se acaba antes', fx: [['Empuje', (d) => d.nitroPush ?? 1], ['Duración', (d) => d.nitro]] },
  { id: 'turbo', t: 'Soplado', lo: 'Abajo', hi: 'Arriba', hint: 'Abajo sale mejor de las curvas; arriba rinde más cerca de la zona roja', fx: [['Régimen de mayor fuerza', (d) => d.torquePeak]] },
];
const HANDLING: { v: VehicleBuild['handling']; t: string }[] = [{ v: 'grip', t: 'Agarre' }, { v: 'drift', t: 'Drift' }];
export function Setup({ id, build }: { id: string; build: VehicleBuild }) {
  const s = build.setup, set = (patch: Partial<CarSetup>): void => game().setBuild(id, { setup: { ...s, ...patch } }), stock = SETUP.every((q) => s[q.id] === 0), owned = useUi((u) => u.profile?.owned.length ?? 0), base = DRIVE.get(id)!, clean = { ...build, setup: STOCK_SETUP }, was = tuned(base, clean);
  const effect = (q: (typeof SETUP)[number]): string => { if (!s[q.id]) return ''; const now = tuned(base, { ...clean, setup: { ...STOCK_SETUP, [q.id]: s[q.id] } }); return q.fx.map(([t, f]) => { const d = Math.round((f(now) / f(was) - 1) * 100); return `${t} ${d < 0 ? '−' : '+'}${Math.abs(d)} %`; }).join(', '); };
  return (
    <>
      <Stepper label="Preparación" value={build.handling} options={HANDLING} onChange={(handling) => game().setBuild(id, { handling })} />
      <p className="fine">{build.handling === 'drift' ? 'Drift: tracción atrás y más giro de ruedas. La cola se va con gas a fondo y volante, o tocando el freno al entrar; cambia de lado sin soltar el gas para enlazar. Agarra menos y corre 6 % menos.' : 'Agarre: para correr. Se derrapa con el freno de mano y el auto se endereza solo al soltar el volante.'}</p>
      <p className="fine">Se guardan solo para este auto. En salas con rendimiento igualado solo cuenta la preparación.</p>
      {SETUP.filter((q) => (q.id !== 'nitro' || was.nitro > 0) && (q.id !== 'turbo' || was.induction.gain > 0)).map((q) => <div className="tune" key={q.id}><Slider label={q.t} value={s[q.id]} min={-1} max={1} step={0.1} format={(v) => (v === 0 ? 'De fábrica' : `${v > 0 ? q.hi : q.lo} ${Math.round(Math.abs(v) * 100)} %`)} onChange={(v) => set({ [q.id]: v })} />{s[q.id] !== 0 && <p className="tune-fx">{effect(q)}</p>}<p className="fine">{q.hint}.</p></div>)}
      <Btn locked={stock} onClick={() => set(STOCK_SETUP)}>Volver a los de fábrica</Btn>
      {owned > 1 && <Btn onClick={() => game().setupAll(id)}>Usar en todos mis autos</Btn>}
    </>
  );
}
