/** Cifras de un auto preparado, tal como rinde en el juego. */
import type { EffectiveVehicleStats as Stats } from '@/shared/contracts';
import { fmtDec, fmtInt } from '../format';
import { useUi } from '../store';
export interface StatRow { id: keyof Stats; t: string; f: (v: number) => string; u: string; /** Extremos de la barra. */ lo: number; hi: number; /** Menos es mejor. */ less?: boolean }
const fixed = (v: number): string => v.toFixed(2);
export function useStatRows(): StatRow[] {
  const mph = useUi((s) => s.settings?.gameplay.units === 'mph');
  return [
    { id: 'power', t: 'Potencia', f: fmtInt, u: 'hp', lo: 0, hi: 1700 },
    { id: 'acceleration', t: '0 a 100', f: fmtDec, u: 's', lo: 2, hi: 12, less: true },
    { id: 'topSpeed', t: 'Punta', f: (v) => fmtInt(mph ? v / 1.609344 : v), u: mph ? 'mph' : 'km/h', lo: 120, hi: 480 },
    { id: 'braking', t: 'Freno de 100 a 0', f: fmtInt, u: 'm', lo: 22, hi: 52, less: true },
    { id: 'handling', t: 'Agarre en curva', f: fixed, u: 'g', lo: 0.8, hi: 2.1 },
  ];
}
export const MORE: StatRow[] = [
  { id: 'torque', t: 'Par motor', f: fmtInt, u: 'Nm', lo: 0, hi: 1900 }, { id: 'weight', t: 'Peso', f: fmtInt, u: 'kg', lo: 600, hi: 2400, less: true },
  { id: 'traction', t: 'Tracción', f: (v) => `${Math.round(v * 100)} %`, u: '', lo: 0.9, hi: 1.25 }, { id: 'boostPressure', t: 'Presión de turbo', f: (v) => (v ? fixed(v) : 'No lleva'), u: '', lo: 0, hi: 2.5 },
];
export const share = (r: StatRow, v: number): number => { const k = Math.max(0.03, Math.min(1, (v - r.lo) / (r.hi - r.lo))); return r.less ? Math.max(0.03, 1 - k) : k; };
/** `next`: cómo quedaría; la barra marca en verde lo que se gana y en rojo lo que se pierde. */
export function StatBars({ now, next, rows }: { now: Stats; next?: Stats | null; rows: StatRow[] }) {
  return (
    <dl className="bars">{rows.map((r) => {
      const a = now[r.id] as number, b = next ? (next[r.id] as number) : a, x = share(r, a), y = share(r, b), moved = r.f(a) !== r.f(b), good = y >= x;
      return <div key={r.id}><dt>{r.t}</dt><dd><b>{r.f(a)}</b>{moved && <b className={good ? 'up' : 'down'}>{r.f(b)}</b>}{r.u && <small>{r.u}</small>}</dd><div className="sbar" aria-hidden="true"><i style={{ width: `${Math.min(x, y) * 100}%` }} />{moved && <i className={good ? 'up' : 'down'} style={{ width: `${Math.abs(y - x) * 100}%` }} />}</div></div>;
    })}</dl>
  );
}
