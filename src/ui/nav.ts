/** Navegación espacial de menús con teclado y mando. Inactiva mientras el juego es dueño de la entrada. */
import { useEffect, useRef } from 'react';
import { PHONE } from '@/shared/device';
import { game, useUi } from './store';

export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Box { left: number; top: number; right: number; bottom: number }

const gap = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, b0 - a1, a0 - b1);

/**
 * Índice del mejor candidato en la dirección dada, o -1.
 * Vertical: solo elementos de la misma columna; quien llama recurre al orden del documento si no hay.
 */
export function pickNext(boxes: Box[], cur: number, dir: Dir): number {
  const c = boxes[cur];
  if (!c) return -1;
  const vertical = dir === 'up' || dir === 'down';
  const cx = (c.left + c.right) / 2, cy = (c.top + c.bottom) / 2;
  let best = -1, bestScore = Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (i === cur || !b) continue;
    const dx = (b.left + b.right) / 2 - cx, dy = (b.top + b.bottom) / 2 - cy;
    const ahead = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
    if (ahead <= 1) continue;
    const cross = vertical ? gap(c.left, c.right, b.left, b.right) : gap(c.top, c.bottom, b.top, b.bottom);
    const along = vertical ? gap(c.top, c.bottom, b.top, b.bottom) : gap(c.left, c.right, b.left, b.right);
    if (vertical && (cross > 0 || (along === 0 && gap(c.top + 2, c.bottom - 2, b.top + 2, b.bottom - 2) === 0))) continue;
    const score = along + cross * 3 + Math.abs(vertical ? dx : dy) * 0.08;
    if (score < bestScore) { bestScore = score; best = i; }
  }
  return best;
}

export type InputKind = 'mouse' | 'keys' | 'pad';
type Snd = Parameters<ReturnType<typeof game>['uiSound']>[0];
export function snd(name: Snd): void {
  try { game().uiSound(name); } catch { return; /* La pantalla de carga existe antes que GameApi. */ }
}

const backs: { current: () => void }[] = [];
/** Registra la acción de Esc / botón B; la última montada gana. */
export function useBack(fn: () => void): void {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => {
    backs.push(ref);
    return () => { backs.splice(backs.indexOf(ref), 1); };
  }, []);
}
/** Mientras exista, recibe cada tecla antes que la navegación (reasignación de controles). */
export const keyCapture: { current: ((e: KeyboardEvent) => void) | null } = { current: null };

const FOCUSABLE = 'input:not([disabled]), button:not([disabled]):not([tabindex="-1"]), a[href], [tabindex="0"]';
const uiOwnsInput = (): boolean => useUi.getState().screen !== 'driving';

export function focusFirst(root: HTMLElement): void {
  const layers = root.querySelectorAll<HTMLElement>('[data-layer]');
  const layer = layers[layers.length - 1];
  if (!layer) return;
  const el = layer.querySelector<HTMLElement>('[data-autofocus]') ?? layer.querySelector<HTMLElement>(FOCUSABLE);
  if (!(PHONE && el instanceof HTMLInputElement)) el?.focus(); // en un teléfono abriría el teclado sin pedirlo
}

export function installNav(root: HTMLElement): () => void {
  const setInput = (k: InputKind): void => { if (root.dataset.input !== k) root.dataset.input = k; };
  setInput(PHONE ? 'mouse' : 'keys');
  let screenAt = performance.now();
  const topLayer = (): HTMLElement | null => { const l = root.querySelectorAll<HTMLElement>('[data-layer]'); return l[l.length - 1] ?? null; };

  const move = (dir: Dir): void => {
    const layer = topLayer();
    if (!layer) return;
    const els = [...layer.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.getClientRects().length > 0); // offsetParent descarta también lo fijo
    const cur = els.indexOf(document.activeElement as HTMLElement);
    if (cur < 0) { focusFirst(root); return; }
    let next = pickNext(els.map((e) => e.getBoundingClientRect()), cur, dir);
    if (next < 0 && (dir === 'up' || dir === 'down')) next = cur + (dir === 'down' ? 1 : -1);
    const el = els[next];
    if (!el) return;
    el.focus();
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    snd('hover');
  };
  const back = (): void => {
    if (performance.now() - screenAt < 120) return;
    const top = backs[backs.length - 1];
    if (top) { snd('back'); top.current(); }
  };
  const shoulder = (side: 'lb' | 'rb'): void => { topLayer()?.querySelector<HTMLElement>(`[data-${side}]`)?.click(); };

  const onCapture = (e: KeyboardEvent): void => {
    if (keyCapture.current) { e.preventDefault(); e.stopImmediatePropagation(); keyCapture.current(e); return; }
    if (e.code !== 'Escape') return;
    const s = useUi.getState();
    if (!uiOwnsInput()) {
      // Con el mapa superpuesto, Esc lo cierra en lugar de pausar.
      if (s.mapOpen) { e.preventDefault(); e.stopImmediatePropagation(); snd('back'); useUi.setState({ mapOpen: false }); }
      return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.target instanceof HTMLInputElement) { e.target.blur(); return; }
    if (!e.repeat) { setInput('keys'); back(); }
  };
  const onKey = (e: KeyboardEvent): void => {
    if (!uiOwnsInput() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Enter') setInput('keys');
    if ((e.key === 'Enter' || e.key === ' ') && e.repeat && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); return; }
    if (e.defaultPrevented) return;
    // En un campo de texto solo arriba, abajo y Tab navegan; lo demás es escritura.
    if (e.target instanceof HTMLInputElement && !['ArrowUp', 'ArrowDown', 'Tab'].includes(e.key)) return;
    if (e.key.startsWith('Arrow')) { e.preventDefault(); move(e.key.slice(5).toLowerCase() as Dir); }
    else if (e.code === 'KeyQ' && !e.repeat) shoulder('lb');
    else if (e.code === 'KeyE' && !e.repeat) shoulder('rb');
    else if (e.key === 'Tab') {
      const layer = topLayer();
      if (!layer || layer.getAttribute('role') !== 'alertdialog') return;
      const els = [...layer.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const i = els.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      els[(i + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
    }
  };
  const onPointer = (): void => setInput('mouse');
  let hovered: Element | null = null;
  const onOver = (e: PointerEvent): void => {
    const b = (e.target as Element).closest('button, a[href]');
    if (b && b !== hovered && e.pointerType === 'mouse' && uiOwnsInput()) snd('hover');
    hovered = b;
  };
  const onClick = (e: MouseEvent): void => {
    const b = (e.target as Element).closest<HTMLElement>('button, a[href]');
    if (!b) return;
    const s = b.getAttribute('aria-disabled') === 'true' ? 'error' : (b.dataset.snd ?? 'select');
    if (s !== 'none') snd(s as Snd);
  };

  // Mando: sondeo propio solo cuando la interfaz es dueña de la entrada.
  let raf = 0, dirHeld: Dir | null = null, repeatAt = 0, primed = false;
  const prev = new Uint8Array(20);
  const poll = (now: number): void => {
    raf = requestAnimationFrame(poll);
    const pads = navigator.getGamepads?.() ?? []; // no existe fuera de un origen seguro (http por la red local)
    let pad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) if (pads[i]?.connected) { pad = pads[i] ?? null; break; }
    if (!pad) { primed = false; return; }
    const hit = (i: number): boolean => { const on = pad.buttons[i]?.pressed ? 1 : 0, was = prev[i]; prev[i] = on; return primed && on === 1 && was === 0; };
    const a = hit(0), b = hit(1), y = hit(3), lb = hit(4), rb = hit(5);
    primed = true;
    if (keyCapture.current) { if (b) keyCapture.current(new KeyboardEvent('keydown', { code: 'Escape' })); return; }
    const x = pad.axes[0] ?? 0, v = pad.axes[1] ?? 0, btn = pad.buttons;
    const dir: Dir | null = btn[12]?.pressed || v < -0.6 ? 'up' : btn[13]?.pressed || v > 0.6 ? 'down' : btn[14]?.pressed || x < -0.6 ? 'left' : btn[15]?.pressed || x > 0.6 ? 'right' : null;
    if (a || b || y || lb || rb || dir) setInput('pad');
    if (dir !== dirHeld) { dirHeld = dir; repeatAt = now + 360; if (dir) sendArrow(dir); }
    else if (dir && now >= repeatAt) { repeatAt = now + 90; sendArrow(dir); }
    if (lb) shoulder('lb');
    if (rb) shoulder('rb');
    if (y) topLayer()?.querySelector<HTMLElement>('[data-y]')?.focus();
    if (b) back();
    else if (a) {
      const el = document.activeElement;
      if (el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement) el.click();
      else el?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    }
  };
  // Las flechas del mando recorren el mismo camino que el teclado: controles primero, navegación después.
  const sendArrow = (dir: Dir): void => {
    const key = `Arrow${dir[0]!.toUpperCase()}${dir.slice(1)}`;
    const el = document.activeElement && root.contains(document.activeElement) ? document.activeElement : root;
    el.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }));
    setInput('pad');
  };
  const sync = (): void => {
    const own = uiOwnsInput();
    if (own && !raf) { primed = false; raf = requestAnimationFrame(poll); }
    else if (!own && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  const unsub = useUi.subscribe((s, p) => { if (s.screen !== p.screen) { screenAt = performance.now(); sync(); } });
  sync();

  window.addEventListener('keydown', onCapture, true);
  window.addEventListener('keydown', onKey);
  root.addEventListener('pointerdown', onPointer);
  root.addEventListener('pointerover', onOver);
  root.addEventListener('click', onClick, true);
  return () => {
    unsub(); cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onCapture, true);
    window.removeEventListener('keydown', onKey);
    root.removeEventListener('pointerdown', onPointer);
    root.removeEventListener('pointerover', onOver);
    root.removeEventListener('click', onClick, true);
  };
}
