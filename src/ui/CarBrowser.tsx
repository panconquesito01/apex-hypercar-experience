/** Lista de autos con búsqueda, clase, marca y orden. La usan el garaje y el selector de las salas. */
import { useMemo, useState } from 'react';
import { impounded } from '@/gameplay/progression/league';
import type { Profile, VehicleClass, VehicleInfo } from '@/shared/contracts';
import { Btn, ClassBadge, Field, Lock, Stepper, cx } from './components';
import { fmtCredits, fmtInt } from './format';
import { game } from './store';

type Sort = 'pi' | 'pi-' | 'price' | 'name';
const SORTS: { v: Sort; t: string }[] = [{ v: 'pi', t: 'De lento a rápido' }, { v: 'pi-', t: 'De rápido a lento' }, { v: 'price', t: 'Precio' }, { v: 'name', t: 'Nombre' }];
const CLS: VehicleClass[] = ['D', 'C', 'B', 'A', 'S'];
/** Los filtros sobreviven al cambiar de pestaña o volver a entrar. */
const memory: { text: string; cls: VehicleClass | ''; brand: string; sort: Sort; own: boolean } = { text: '', cls: '', brand: '', sort: 'pi', own: false };
const plain = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface CarFilter { text: string; cls: VehicleClass | ''; brand: string; sort: Sort; own: boolean }
export function filterCars(all: VehicleInfo[], f: CarFilter, owned: readonly string[]): VehicleInfo[] {
  const words = plain(f.text).split(/\s+/).filter(Boolean), by: Record<Sort, (a: VehicleInfo, b: VehicleInfo) => number> = { pi: (a, b) => a.performance - b.performance, 'pi-': (a, b) => b.performance - a.performance, price: (a, b) => a.price - b.price, name: (a, b) => a.name.localeCompare(b.name, 'es') };
  return all.filter((v) => { const s = plain(`${v.name} ${v.brand} ${v.year}`); return (!f.cls || v.cls === f.cls) && (!f.brand || v.brand === f.brand) && (!f.own || owned.includes(v.id)) && words.every((w) => s.includes(w)); }).sort(by[f.sort]);
}

export function CarBrowser(p: { vehicles: VehicleInfo[]; profile: Profile; value: string; onPick: (id: string) => void; auto?: boolean; /** En salas no se compra: solo se muestra qué autos son propios. */ picking?: boolean }) {
  const [f, setF] = useState<CarFilter>(memory), set = (patch: Partial<CarFilter>): void => { Object.assign(memory, patch); setF({ ...memory }); };
  const brands = useMemo(() => [...new Set(p.vehicles.map((v) => v.brand))].sort(), [p.vehicles]), list = useMemo(() => filterCars(p.vehicles, f, p.profile.owned), [p.vehicles, f, p.profile.owned]);
  const brand = brands.includes(f.brand) ? f.brand : '', shown = list.some((v) => v.id === p.value), some = !!(f.text || f.cls || f.brand || f.own);
  return (
    <>
      <div className="cb-tools">
        <Field label="Buscar auto, marca o año" value={f.text} max={40} onChange={(text) => set({ text })} />
        <div className="cb-cls" role="radiogroup" aria-label="Clase">
          {(['', ...CLS] as const).map((c) => <button key={c} type="button" role="radio" aria-checked={f.cls === c} className={c && `c-${c}`} onClick={() => set({ cls: c })}>{c || 'Todas'}</button>)}
          <button type="button" className="cb-own" aria-pressed={f.own} onClick={() => set({ own: !f.own })}>Míos</button>
        </div>
        <Stepper label="Marca" value={brand} options={[{ v: '', t: 'Todas las marcas' }, ...brands.map((b) => ({ v: b, t: b }))]} onChange={(b) => set({ brand: b })} />
        <Stepper label="Orden" value={f.sort} options={SORTS} onChange={(sort) => set({ sort })} />
        <p className="cb-count" role="status">{list.length} de {p.vehicles.length} autos{some && <button type="button" onClick={() => set({ text: '', cls: '', brand: '', own: false })}>Quitar filtros</button>}</p>
      </div>
      <ul className="car-list">
        {list.map((v, i) => <li key={v.id}><CarRow v={v} p={p.profile} active={v.id === p.value} auto={!!p.auto && (shown ? v.id === p.value : i === 0)} picking={p.picking} onPick={p.onPick} /></li>)}
        {list.length === 0 && <li className="empty">Ningún auto coincide. <Btn onClick={() => set({ text: '', cls: '', brand: '', own: false })}>Ver todos</Btn></li>}
      </ul>
    </>
  );
}

function CarRow({ v, p, active, auto, picking, onPick }: { v: VehicleInfo; p: Profile; active: boolean; auto: boolean; picking?: boolean; onPick: (id: string) => void }) {
  const owned = p.owned.includes(v.id), locked = !owned && p.reputation < v.requiredReputation, poor = !owned && !locked && p.credits < v.price;
  return (
    <button type="button" className={cx('car-row', active && 'is-active')} aria-current={active || undefined} data-autofocus={auto || undefined} onPointerEnter={() => game().peekVehicle(v.id)} onFocus={() => game().peekVehicle(v.id)} onClick={() => onPick(v.id)}>
      <ClassBadge v={v} /><b>{v.name}</b><small>{v.year}</small>
      <span className={cx('car-state', owned && 'own', poor && 'poor')}>{impounded(p, v.id) ? 'Incautado' : !picking && p.vehicle === v.id ? 'En uso' : owned ? 'Tuyo' : picking ? '' : locked ? <><Lock /> {fmtInt(v.requiredReputation)} REP</> : fmtCredits(v.price)}</span>
    </button>
  );
}
