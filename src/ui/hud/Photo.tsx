/** Foto de llegada y de radar: el destello, el papel y lo que se anota al pie. */
import { useUi, type Shot } from '../store';
import { cx } from '../components';
import { fmtTime, speedUnit, toSpeed } from '../format';

export function Print({ s, className }: { s: Shot; className?: string }) {
  const units = useUi((q) => q.settings?.gameplay.units ?? 'kmh'), name = useUi((q) => q.vehicles.find((v) => v.id === s.vehicle)?.name ?? s.vehicle), kmh = `${Math.round(toSpeed(s.speed, units))} ${speedUnit(units)}`;
  return (
    <figure className={cx('print', className)}>
      <img src={s.src} alt={`${name}, ${s.kind === 'trap' ? 'foto de radar' : 'foto de llegada'}`} />
      <figcaption><b>{s.kind === 'trap' ? kmh : s.place ? `${s.place}.º lugar` : s.won ? 'Superado' : 'Terminado'}</b><span>{name}<small>{s.event}</small></span>{s.kind === 'finish' && <em>{fmtTime(s.time)}<small>{kmh}</small></em>}</figcaption>
    </figure>
  );
}

export function PhotoFinish() {
  const s = useUi((q) => q.shot);
  if (!s) return null;
  return (
    <div key={s.id} className={cx('shot', s.full && 'shot-full', s.won && 'won')} role="status" aria-label={s.kind === 'trap' ? 'Foto de radar' : 'Foto de llegada'}>
      <div className="shot-flash" aria-hidden="true" /><Print s={s} />
    </div>
  );
}
