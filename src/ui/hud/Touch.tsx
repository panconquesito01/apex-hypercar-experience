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
const HOLD: { id: Hold; t: string }[] = [{ id: 'throttle', t: 'Gas' }, { id: 'brake', t: 'Freno' }, { id: 'handbrake', t: 'Freno de mano' }, { id: 'nitro', t: 'Nitro' }];

export function Touch() {
  const s = useUi((u) => u.settings?.touch), auto = useUi((u) => u.settings?.gameplay.autoShift ?? true), mapOpen = useUi((u) => u.mapOpen), ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current && s ? control(ref.current, s) : undefined), [s]);
  useEffect(() => { if (mapOpen) dispatchEvent(new Event('apex-soltar')); }, [mapOpen]);
  if (!s) return null;
  const tap = (id: ActionId, label: string, body: React.ReactNode, cls = '') => <button type="button" tabIndex={-1} data-tap={id} data-snd="none" aria-label={label} className={cx('t-key', `t-${id}`, cls)}>{body}</button>;
  return (
    <div ref={ref} className={cx('touchpad', s.swap && 'swap', auto && 'autoshift')} role="group" aria-label="Controles en pantalla">
      {s.steering === 'slide' && <div className="t-slide" data-steer><span>{icon('M9 5 3 12l6 7')}{icon('M15 5l6 7-6 7')}</span><i /></div>}
      {s.steering === 'buttons' && <><div className="t-key t-left" data-hold="left" aria-label="Izquierda">{icon('M15 4 7 12l8 8')}</div><div className="t-key t-right" data-hold="right" aria-label="Derecha">{icon('M9 4l8 8-8 8')}</div></>}
      {s.steering === 'tilt' && <div className="t-tilt" aria-hidden="true"><i /></div>}
      {HOLD.map((h) => (h.id === 'throttle' && s.autoThrottle ? null : <div key={h.id} className={`t-key t-${h.id}`} data-hold={h.id} aria-label={h.t}><b>{h.id === 'handbrake' ? 'Mano' : h.t}</b></div>))}
      {tap('pulse', 'Pulso: cámara lenta', <b>Pulso</b>)}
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
  const slide = (e: PointerEvent): void => { const r = pad!.clientWidth * 0.3, d = Math.max(-1, Math.min(1, (e.clientX - x0) / r)); T.steer = slideSteer(d, s.sensitivity); knob!.style.transform = `translateX(${(d * r).toFixed(1)}px)`; };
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
  // En los arrancones el cambio es siempre manual.
  const drag = window.setInterval(() => root.classList.toggle('drag', hudFrame.race?.kind === 'drag'), 250);
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('touchstart', stop, { passive: false }); addEventListener('apex-soltar', drop); addEventListener('blur', drop);
  T.active = true; apply();
  return () => { clearTimeout(wait); clearInterval(drag); removeEventListener('deviceorientation', tilt); removeEventListener('apex-soltar', drop); removeEventListener('blur', drop); root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up); root.removeEventListener('touchstart', stop); releaseTouch(); T.active = false; };
}
