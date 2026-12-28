import { describe, expect, it } from 'vitest';
import type { EventInfo, KeyBindings, RivalInfo } from '@/shared/contracts';
import { fmtClock, fmtDistance, fmtTime, hexToHsl, hslToHex, toSpeed } from '@/ui/format';
import { allConflicts, findConflict, isReserved, keyLabel, rebind, unbind } from '@/ui/keys';
import { PAINTS, eventGate } from '@/ui/labels';
import { pickNext, type Box } from '@/ui/nav';

const keys = (): KeyBindings => ({ throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS'], left: ['KeyA'], right: ['KeyD'], handbrake: ['Space'], nitro: ['ShiftLeft'], pulse: ['KeyV'], camera: ['KeyC'], lookBack: ['KeyB'], reset: ['KeyR'], lights: ['KeyL'], map: ['KeyM'], pause: ['Escape'], diagnostics: ['F3'], interact: ['Enter'], shiftUp: ['KeyE'], shiftDown: ['KeyQ'], horn: ['KeyH'] });

describe('formato', () => {
  it('trunca el tiempo y acarrea los minutos', () => { expect(fmtTime(59.999)).toBe('0:59.99'); expect(fmtTime(60)).toBe('1:00.00'); expect(fmtTime(83.45, 1)).toBe('1:23.4'); expect(fmtTime(-3, 0)).toBe('0:00'); });
  it('reloj de 24 horas envuelve', () => { expect(fmtClock(24.5)).toBe('00:30'); expect(fmtClock(23.999)).toBe('23:59'); });
  it('distancia y velocidad por unidad', () => { expect(fmtDistance(999, 'kmh')).toBe('999\u00a0m'); expect(fmtDistance(1840, 'kmh')).toBe('1.8\u00a0km'); expect(fmtDistance(1609.344, 'mph')).toBe('1.0\u00a0mi'); expect(Math.round(toSpeed(100, 'mph'))).toBe(224); });
  it('hex -> hsl -> hex conserva el color salvo redondeo', () => {
    for (const { hex } of PAINTS) { const back = hslToHex(hexToHsl(hex)); for (let i = 1; i < 7; i += 2) expect(Math.abs(parseInt(back.slice(i, i + 2), 16) - parseInt(hex.slice(i, i + 2), 16))).toBeLessThanOrEqual(4); }
  });
});

describe('teclas', () => {
  it('detecta el conflicto con otra acción pero no consigo misma', () => { expect(findConflict(keys(), 'nitro', 'Space')).toBe('handbrake'); expect(findConflict(keys(), 'throttle', 'KeyW')).toBeNull(); });
  it('reasignar quita la tecla a la otra acción', () => { const p = rebind(keys(), 'nitro', 0, 'Space'); expect(p).toEqual({ nitro: ['Space'], handbrake: [] }); expect(allConflicts({ ...keys(), ...p }).size).toBe(0); });
  it('usa la segunda ranura y no duplica', () => { expect(rebind(keys(), 'brake', 1, 'KeyX').brake).toEqual(['KeyS', 'KeyX']); expect(rebind(keys(), 'throttle', 1, 'KeyW').throttle).toEqual(['KeyW']); });
  it('señala duplicados ya guardados', () => { expect([...allConflicts({ ...keys(), horn: ['KeyC'] })]).toEqual(['KeyC']); });
  it('borra una ranura y nombra teclas', () => { expect(unbind(keys(), 'throttle', 0)).toEqual({ throttle: ['ArrowUp'] }); expect(keyLabel('Space')).toBe('Espacio'); expect(keyLabel('KeyW')).toBe('W'); expect(isReserved('F5')).toBe(true); });
});

describe('navegación espacial', () => {
  const b = (left: number, top: number, w = 100, h = 40): Box => ({ left, top, right: left + w, bottom: top + h });
  // 0,1,2: columna izquierda; 3,4: columna derecha
  const grid = [b(0, 0), b(0, 50), b(0, 100), b(300, 10), b(300, 90)];
  it('recorre la columna y no salta a la otra', () => { expect(pickNext(grid, 0, 'down')).toBe(1); expect(pickNext(grid, 2, 'down')).toBe(-1); expect(pickNext(grid, 4, 'up')).toBe(3); });
  it('cruza a la fila más cercana', () => { expect(pickNext(grid, 2, 'right')).toBe(4); expect(pickNext(grid, 3, 'left')).toBe(0); expect(pickNext(grid, 0, 'left')).toBe(-1); });
});

it('un duelo exige la reputación del rival si es mayor', () => {
  const r = { id: 'r', requiredReputation: 900 } as RivalInfo, e = { rivalId: 'r', requiredReputation: 400 } as EventInfo;
  expect(eventGate(e, [r])).toBe(900); expect(eventGate({ ...e, rivalId: null }, [r])).toBe(400);
});
