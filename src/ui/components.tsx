import { useEffect, useId, useRef, type KeyboardEvent as RKey, type PointerEvent as RPointer, type ReactNode } from 'react';
import { clamp, fmtCredits, fmtInt } from './format';
import { snd, useBack } from './nav';
import { useUi } from './store';
import type { VehicleClass } from '@/shared/contracts';

export const cx = (...c: (string | false | null | undefined)[]): string => c.filter(Boolean).join(' ');

export function Btn(p: { children: ReactNode; onClick: () => void; kind?: 'primary' | 'plain' | 'danger'; locked?: boolean; auto?: boolean; snd?: string; label?: string; pressed?: boolean; className?: string }) {
  return (
    <button type="button" className={cx('btn', `btn-${p.kind ?? 'plain'}`, p.className)} aria-disabled={p.locked || undefined} aria-label={p.label} aria-pressed={p.pressed}
      data-autofocus={p.auto || undefined} data-snd={p.snd} onClick={() => { if (!p.locked) p.onClick(); }}>
      <span>{p.children}</span>
    </button>
  );
}

export function Wallet() {
  const p = useUi((s) => s.profile);
  if (!p) return null;
  return (
    <dl className="wallet">
      <div><dt>Créditos</dt><dd>{fmtCredits(p.credits)}</dd></div>
      <div><dt>Reputación</dt><dd>{fmtInt(p.reputation)}</dd></div>
    </dl>
  );
}

/** Clase y desempeño del auto: la letra dice contra quién corre, el número ordena dentro de la clase. */
export const ClassBadge = ({ v }: { v: { cls: VehicleClass; performance: number } }) => <span className={`cls c-${v.cls === 'S+' ? 'SP' : v.cls}`} aria-label={`Clase ${v.cls}, desempeño ${v.performance}`}><i>{v.cls}</i><em>{v.performance}</em></span>;
export const Star = (p: { on?: boolean; h?: string }) => <svg className={cx('star', p.on && 'on')} data-h={p.h} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.6 15.2 8.5 22.7 9.4 17.2 14.6 18.6 22 12 18.3 5.4 22 6.8 14.6 1.3 9.4 8.8 8.5Z" /><path className="hi" d="M12 1.6 15.2 8.5 22.7 9.4 12 13Z" /></svg>;
/** Nivel de alerta en estrellas. */
export const Stars = ({ level, label }: { level: number; label: string }) => <span className="stars" role="img" aria-label={label}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} on={n <= level} />)}</span>;

export interface Hint { k: string; pad: string; t: string }
export const H_BACK: Hint = { k: 'Esc', pad: 'B', t: 'Volver' };
export const H_OK: Hint = { k: 'Enter', pad: 'A', t: 'Elegir' };
export const H_MOVE: Hint = { k: '↑ ↓ ← →', pad: 'Stick izq.', t: 'Mover' };
export const H_TABS: Hint = { k: 'Q / E', pad: 'LB / RB', t: 'Cambiar pestaña' };
export function Hints({ items }: { items: Hint[] }) {
  return (
    <ul className="hints" aria-label="Controles de esta pantalla">
      {items.map((h) => <li key={h.t}><kbd className="k-key">{h.k}</kbd><kbd className="k-pad">{h.pad}</kbd>{h.t}</li>)}
    </ul>
  );
}

export function Page(p: { title: string; note?: ReactNode; children: ReactNode; hints: Hint[]; onBack: () => void; wallet?: boolean; className?: string }) {
  useBack(p.onBack);
  return (
    <main className={cx('page', p.className)} data-layer aria-label={p.title}>
      <header className="page-head">
        <h1>{p.title}</h1>
        {p.note && <p>{p.note}</p>}
        {p.wallet && <Wallet />}
      </header>
      <div className="page-body">{p.children}</div>
      <footer className="page-foot"><Btn onClick={p.onBack} snd="back" className="btn-back">Volver</Btn><Hints items={p.hints} /></footer>
    </main>
  );
}

export function Tabs<T extends string>(p: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; vertical?: boolean; auto?: boolean }) {
  const i = p.items.findIndex((t) => t.id === p.value), n = p.items.length;
  return (
    <div className={cx('tabs', p.vertical && 'tabs-v')} role="tablist" aria-label={p.label} aria-orientation={p.vertical ? 'vertical' : 'horizontal'}>
      {p.items.map((t, k) => (
        <button key={t.id} type="button" role="tab" aria-selected={k === i} data-autofocus={(p.auto && k === i) || undefined}
          data-lb={k === (i - 1 + n) % n || undefined} data-rb={k === (i + 1) % n || undefined} onClick={() => p.onChange(t.id)}><span>{t.label}</span></button>
      ))}
    </div>
  );
}

export function Row(p: { label: string; hint?: string; children: ReactNode }) {
  return <div className="row"><div className="row-l"><span>{p.label}</span>{p.hint && <small>{p.hint}</small>}</div><div className="row-c">{p.children}</div></div>;
}

export function Slider(p: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string; hint?: string; track?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const text = p.format ? p.format(p.value) : `${Math.round(p.value * 100)} %`;
  const set = (v: number): void => { const q = clamp(p.min + Math.round((v - p.min) / p.step) * p.step, p.min, p.max), r = Math.round(q * 1e4) / 1e4; if (r !== p.value) p.onChange(r); };
  const key = (e: RKey): void => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (d) { e.preventDefault(); set(p.value + d * p.step * (e.shiftKey ? 5 : 1)); }
    else if (e.key === 'Home') { e.preventDefault(); set(p.min); }
    else if (e.key === 'End') { e.preventDefault(); set(p.max); }
  };
  const drag = (e: RPointer): void => {
    if (e.type === 'pointerdown') el.current?.setPointerCapture(e.pointerId);
    else if (!el.current?.hasPointerCapture(e.pointerId)) return;
    const r = el.current!.getBoundingClientRect();
    set(p.min + clamp((e.clientX - r.left) / r.width, 0, 1) * (p.max - p.min));
  };
  const f = (clamp(p.value, p.min, p.max) - p.min) / (p.max - p.min);
  return (
    <Row label={p.label} hint={p.hint}>
      <div className="slider" ref={el} role="slider" tabIndex={0} aria-label={p.label} aria-valuemin={p.min} aria-valuemax={p.max} aria-valuenow={p.value} aria-valuetext={text} onKeyDown={key} onPointerDown={drag} onPointerMove={drag}>
        <div className="slider-t" style={p.track ? { background: p.track } : undefined}>{!p.track && <i style={{ width: `${f * 100}%` }} />}</div>
        <b style={{ left: `${f * 100}%` }} />
      </div>
      <output>{text}</output>
    </Row>
  );
}

export function Stepper<T extends string | number>(p: { label: string; value: T; options: { v: T; t: string }[]; onChange: (v: T) => void; hint?: string }) {
  const i = Math.max(0, p.options.findIndex((o) => o.v === p.value)), n = p.options.length;
  const go = (d: number): void => { const o = p.options[(i + d + n) % n]; if (o) { snd('select'); p.onChange(o.v); } };
  const key = (e: RKey): void => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' || e.key === 'Enter' ? 1 : 0;
    if (d) { e.preventDefault(); go(d); }
  };
  return (
    <Row label={p.label} hint={p.hint}>
      <div className="stepper" role="spinbutton" tabIndex={0} aria-label={p.label} aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={i} aria-valuetext={p.options[i]?.t} onKeyDown={key}>
        <button type="button" tabIndex={-1} data-snd="none" aria-label="Anterior" onClick={() => go(-1)}><Chev left /></button>
        <span>{p.options[i]?.t}</span>
        <button type="button" tabIndex={-1} data-snd="none" aria-label="Siguiente" onClick={() => go(1)}><Chev /></button>
      </div>
    </Row>
  );
}

export function Toggle(p: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <Row label={p.label} hint={p.hint}>
      <button type="button" className="toggle" role="switch" aria-checked={p.value} aria-label={p.label} onClick={() => p.onChange(!p.value)}><span>No</span><span>Sí</span></button>
    </Row>
  );
}

/** Campo de texto: mientras se escribe, la navegación por teclado no interviene. */
export function Field(p: { label: string; value: string; max: number; onChange: (v: string) => void; onEnter?: () => void; auto?: boolean; className?: string }) {
  return <input className={cx('field', p.className)} type="text" aria-label={p.label} placeholder={p.label} value={p.value} maxLength={p.max} autoComplete="off" spellCheck={false} data-autofocus={p.auto || undefined} onChange={(e) => p.onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); p.onEnter?.(); } }} />;
}

export const Chev = ({ left }: { left?: boolean }) => <svg className="ico" viewBox="0 0 16 16" aria-hidden="true"><path d={left ? 'M11 2 5 8l6 6' : 'M5 2l6 6-6 6'} fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>;
export const Lock = () => <svg className="ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 7h10v7H3zM5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>;

export function Swatches(p: { label: string; value: string; items: { hex: string; name: string }[]; onChange: (hex: string) => void }) {
  const cur = p.items.find((c) => c.hex === p.value.toLowerCase());
  return (
    <fieldset className="swatches"><legend>{p.label}<b>{cur?.name ?? `Color propio ${p.value.toUpperCase()}`}</b></legend>
      <div role="radiogroup" aria-label={p.label}>
        {p.items.map((c) => <button key={c.hex} type="button" role="radio" aria-checked={c === cur} aria-label={c.name} title={c.name} style={{ background: c.hex }} onClick={() => p.onChange(c.hex)} />)}
      </div>
    </fieldset>
  );
}

export function Confirm(p: { title: string; body: string; ok: string; danger?: boolean; onOk: () => void; onCancel: () => void }) {
  const id = useId();
  useBack(p.onCancel);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement;
    box.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => { if (prev instanceof HTMLElement && prev.isConnected) prev.focus(); };
  }, []);
  return (
    <div className="modal">
      <div className="dialog" ref={box} data-layer role="alertdialog" aria-modal="true" aria-labelledby={`${id}t`} aria-describedby={`${id}b`}>
        <h2 id={`${id}t`}>{p.title}</h2>
        <p id={`${id}b`}>{p.body}</p>
        <div className="actions"><Btn auto onClick={p.onCancel} snd="back">Cancelar</Btn><Btn kind={p.danger ? 'danger' : 'primary'} onClick={p.onOk}>{p.ok}</Btn></div>
      </div>
    </div>
  );
}
