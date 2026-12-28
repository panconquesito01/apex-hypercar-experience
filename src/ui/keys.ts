import type { ActionId, KeyBindings } from '@/shared/contracts';

const NAMES: Record<string, string> = {
  Space: 'Espacio', Escape: 'Esc', Enter: 'Enter', NumpadEnter: 'Enter núm.', Tab: 'Tab', Backspace: 'Retroceso', Delete: 'Supr', Insert: 'Insert', Home: 'Inicio', End: 'Fin', PageUp: 'Re Pág', PageDown: 'Av Pág', CapsLock: 'Bloq Mayús',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift izq.', ShiftRight: 'Shift der.', ControlLeft: 'Ctrl izq.', ControlRight: 'Ctrl der.', AltLeft: 'Alt izq.', AltRight: 'Alt der.',
  Comma: ',', Period: '.', Slash: '/', Semicolon: 'Ñ / ;', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', IntlBackslash: '<',
};
export function keyLabel(code: string): string {
  return NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Núm. ');
}

/** Teclas que el navegador o el sistema operativo no ceden de forma fiable. */
const RESERVED = new Set(['MetaLeft', 'MetaRight', 'ContextMenu', 'F5', 'F11', 'F12', 'PrintScreen', '']);
export const isReserved = (code: string): boolean => RESERVED.has(code);

/** Acción distinta de `action` que ya usa `code`, o null. */
export function findConflict(keys: KeyBindings, action: ActionId, code: string): ActionId | null {
  for (const id of Object.keys(keys) as ActionId[]) if (id !== action && keys[id].includes(code)) return id;
  return null;
}
/** Todas las teclas asignadas a más de una acción. */
export function allConflicts(keys: KeyBindings): Set<string> {
  const seen = new Set<string>(), dup = new Set<string>();
  for (const id of Object.keys(keys) as ActionId[]) for (const c of new Set(keys[id])) (seen.has(c) ? dup : seen).add(c);
  return dup;
}
/** Parche que asigna `code` a la ranura y, si otra acción la usaba, se la quita. */
export function rebind(keys: KeyBindings, action: ActionId, slot: number, code: string): Partial<KeyBindings> {
  const patch: Partial<KeyBindings> = {};
  for (const id of Object.keys(keys) as ActionId[]) if (id !== action && keys[id].includes(code)) patch[id] = keys[id].filter((c) => c !== code);
  const next = keys[action].slice();
  next[Math.min(slot, next.length)] = code;
  patch[action] = next.filter((c, i) => next.indexOf(c) === i);
  return patch;
}
export const unbind = (keys: KeyBindings, action: ActionId, slot: number): Partial<KeyBindings> => ({ [action]: keys[action].filter((_, i) => i !== slot) });
