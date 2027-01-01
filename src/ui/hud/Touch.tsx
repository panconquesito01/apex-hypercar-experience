import { useEffect, useRef } from 'react';
import type { ActionId, TouchSettings } from '@/shared/contracts';
import { PHONE } from '@/shared/device';
import { releaseTouch, slideSteer, tiltSteer, touchInput as T } from '@/engine/input/touch';
import { cx } from '../components';
import { tiltFailed } from '../phone';
import { game, hudFrame, useUi, type UiState } from '../store';

/** ¿Se muestran los controles en pantalla? En automático, solo en teléfonos y tabletas sin mando conectado. */
export const touching = (s: UiState): boolean => { const v = s.settings?.touch.show ?? 'auto'; return v === 'on' || (v === 'auto' && PHONE && !s.padConnected); };

type Hold = 'throttle' | 'brake' | 'handbrake' | 'nitro' | 'left' | 'right';
const icon = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" /></svg>;
/** Anillo de carga: el nitro y el pulso se leen en el mismo botón que los gasta. */
const ring = <svg className="t-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46.5" /><circle className="fill" cx="50" cy="50" r="46.5" pathLength={100} /></svg>;
const PEDAL = 'M8 3h8l1 18H7zM9 8h6M8.8 12h6.4M8.5 16h7';
const HOLD: { id: Hold; t: string; b: string; d: string }[] = [
  { id: 'throttle', t: 'Gas', b: 'Gas', d: PEDAL }, { id: 'brake', t: 'Freno', b: 'Freno', d: 'M4 7h16v10H4zM8 7v10M12 7v10M16 7v10' },
  { id: 'handbrake', t: 'Freno de mano', b: 'Freno mano', d: 'M12 5.4a6.6 6.6 0 1 0 0 13.2 6.6 6.6 0 0 0 0-13.2M10.4 15.4V8.6h2a2 2 0 0 1 0 4.1h-2M4 5.6a9.6 9.6 0 0 0 0 12.8M20 5.6a9.6 9.6 0 0 1 0 12.8' }, { id: 'nitro', t: 'Nitro', b: 'Nitro', d: 'M13.5 2.5 5 13.5h6L9.5 21.5 19 10h-6.2z' },
];

export function Touch() {
  const s = useUi((u) => u.settings?.touch), auto = useUi((u) => u.settings?.gameplay.autoShift ?? true), mapOpen = useUi((u) => u.mapOpen), ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current && s ? control(ref.current, s) : undefined), [s]);
  useEffect(() => { if (mapOpen) dispatchEvent(new Event('apex-soltar')); }, [mapOpen]);
  if (!s) return null;
  const tap = (id: ActionId, label: string, body: React.ReactNode, cls = '') => <button type="button" tabIndex={-1} data-tap={id} data-snd="none" aria-label={label} className={cx('t-key', `t-${id}`, cls)}>{body}</button>;
  return (
    <div ref={ref} className={cx('touchpad', s.swap && 'swap', auto && 'autoshift', s.autoThrottle && 'autogas')} style={{ '--ts': s.size, '--ti': s.inset, '--tl': s.lift } as React.CSSProperties} role="group" aria-label="Controles en pantalla">
      {s.steering === 'slide' && <div className="t-slide" data-steer><span>{icon('M14 6l-6 6 6 6')}{icon('M10 6l6 6-6 6')}</span><i>{icon('M12 2.6a9.4 9.4 0 1 0 0 18.8 9.4 9.4 0 0 0 0-18.8M12 9.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8M2.8 11.2l6.8.4M21.2 11.2l-6.8.4M12 14.4v6.8')}</i></div>}
      {s.steering === 'buttons' && <><div className="t-key t-left" data-hold="left" aria-label="Izquierda">{icon('M15 4 7 12l8 8')}</div><div className="t-key t-right" data-hold="right" aria-label="Derecha">{icon('M9 4l8 8-8 8')}</div></>}
      {s.steering === 'tilt' && <div className="t-tilt" aria-hidden="true"><i /></div>}
      {HOLD.map((h) => (h.id === 'throttle' && s.autoThrottle ? null : <div key={h.id} className={`t-key t-${h.id}`} data-hold={h.id} aria-label={h.t}>{h.id === 'nitro' && ring}{icon(h.d)}<b>{h.b}</b></div>))}
      {tap('pulse', 'Pulso: cámara lenta', <>{ring}{icon('M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9v4l3 2M9.5 2h5')}<b>Pulso</b></>)}
      {tap('shiftUp', 'Subir marcha', <b>+</b>, 't-shift')}{tap('shiftDown', 'Bajar marcha', <b>−</b>, 't-shift')}
      {tap('reset', 'Volver a la pista', icon('M5 5v5h5M5.5 10a7.5 7.5 0 1 1-1 5'))}{tap('camera', 'Cambiar cámara', icon('M3 7h11v10H3zM14 11l7-4v10l-7-4'))}{tap('pause', 'Pausa', icon('M8 5v14M16 5v14'))}
    </div>
  );
}

/** Varios dedos a la vez; el pulgar puede rodar de un pedal a otro sin levantarse. */
function control(root: HTMLElement, s: TouchSettings): () => void {
  const held = new Map<number, Hold | null>(), keys = [...root.querySelectorAll<HTMLElement>('[data-hold]')], pad = root.querySelector<HTMLElement>('[data-steer]'), knob = root.querySelector<HTMLElement>('.t-slide i'), level = root.querySelector<HTMLElement>('.t-tilt i');
  let steerId = -1, x0 = 0, gasAt = -1e9, pressed = false, keepGas = false;
  const apply = (): void => {
    const on = new Set(held.values()), hand = on.has('handbrake'), now = performance.now(), gas = on.has('throttle') || on.has('nitro');
    if (gas || pressed) gasAt = now; pressed = gas; if (!hand) keepGas = false; else if (!T.handbrake) keepGas = now - gasAt < 350; // tirar del freno de mano sin perder el gas: así empieza un derrape
    T.brake = on.has('brake'); T.handbrake = hand; T.nitro = on.has('nitro'); T.left = on.has('left'); T.right = on.has('right'); T.throttle = !T.brake && (gas || keepGas || s.autoThrottle);
    for (const k of keys) k.classList.toggle('on', on.has(k.dataset.hold as Hold));
  };
  const at = (e: PointerEvent): Hold | null => (document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-hold]')?.dataset.hold as Hold | undefined) ?? null;
  const slide = (e: PointerEvent): void => { const r = pad!.clientWidth * 0.28, d = Math.max(-1, Math.min(1, (e.clientX - x0) / r)); T.steer = slideSteer(d, s.sensitivity); knob!.style.transform = `translateX(${(d * r).toFixed(1)}px) rotate(${(T.steer * 110).toFixed(0)}deg)`; };
  const down = (e: PointerEvent): void => {
    const el = e.target as HTMLElement, tap = el.closest<HTMLElement>('[data-tap]');
    if (tap) { tap.classList.add('on'); setTimeout(() => tap.classList.remove('on'), 140); game().press(tap.dataset.tap as ActionId); return; }
    if (pad && steerId < 0 && el.closest('[data-steer]')) { steerId = e.pointerId; pad.setPointerCapture(e.pointerId); const b = pad.getBoundingClientRect(); x0 = e.clientX; knob!.style.left = `${e.clientX - b.left}px`; pad.classList.add('on'); slide(e); return; }
    const k = el.closest<HTMLElement>('[data-hold]'); if (k) { k.setPointerCapture(e.pointerId); held.set(e.pointerId, k.dataset.hold as Hold); apply(); }
  };
  const move = (e: PointerEvent): void => { if (e.pointerId === steerId) { slide(e); return; } if (!held.has(e.pointerId)) return; const k = at(e); if (k && k !== held.get(e.pointerId)) { held.set(e.pointerId, k); apply(); } };
  const centre = (): void => { steerId = -1; T.steer = 0; if (knob) { knob.style.transform = ''; knob.style.left = ''; } pad?.classList.remove('on'); };
  const up = (e: PointerEvent): void => { if (e.pointerId === steerId) centre(); else if (held.delete(e.pointerId)) apply(); };
  const drop = (): void => { held.clear(); centre(); apply(); };
  const stop = (e: TouchEvent): void => { if (e.cancelable) e.preventDefault(); }; // sin lupa, zoom ni clics fantasma
  let heard = false;
  const tilt = (e: DeviceOrientationEvent): void => { if (e.beta === null || e.gamma === null) return; heard = true; T.steer = tiltSteer(e.beta, e.gamma, screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0, s.sensitivity); if (level) level.style.transform = `translateX(${(T.steer * 100).toFixed(0)}%)`; };
  let wait = 0; if (s.steering === 'tilt') { addEventListener('deviceorientation', tilt); wait = window.setTimeout(() => { if (!heard) tiltFailed(); }, 2500); }
  // En los arrancones el cambio es siempre manual. La carga se escribe solo cuando cambia un 1 %.
  const charge = (['nitro', 'pulse'] as const).map((id) => ({ id, el: root.querySelector<HTMLElement>(`.t-${id}`)!, last: -1 }));
  const beat = (): void => {
    root.classList.toggle('drag', hudFrame.race?.kind === 'drag'); root.classList.toggle('no-nitro', !hudFrame.telemetry.nitroKit);
    for (const c of charge) { const v = Math.round(hudFrame.telemetry[c.id] * 100); if (v === c.last) continue; c.last = v; c.el.style.setProperty('--c', String(v)); c.el.classList.toggle('empty', v < 3); }
  };
  beat(); const drag = window.setInterval(beat, 100);
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('touchstart', stop, { passive: false }); addEventListener('apex-soltar', drop); addEventListener('blur', drop);
  T.active = true; apply();
  return () => { clearTimeout(wait); clearInterval(drag); removeEventListener('deviceorientation', tilt); removeEventListener('apex-soltar', drop); removeEventListener('blur', drop); root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up); root.removeEventListener('touchstart', stop); releaseTouch(); T.active = false; };
}
