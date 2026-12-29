import { describe, expect, it } from 'vitest';
import { slideSteer, tiltSteer } from '@/engine/input/touch';
import { PHONE_GRAPHICS, defaultSettings, expandGraphics, sanitizeSettings } from '@/gameplay/progression/profile';
describe('controles táctiles', () => {
  it('deslizar: centro muerto, simétrico, creciente y completo antes del borde', () => {
    expect(slideSteer(0.02, 1)).toBe(0); expect(slideSteer(1, 1)).toBe(1); expect(slideSteer(0.9, 1)).toBeGreaterThan(0.95); expect(slideSteer(-0.5, 1)).toBeCloseTo(-slideSteer(0.5, 1)); expect(slideSteer(0.4, 1)).toBeLessThan(0.4);
    let last = 0; for (let x = 0.05; x <= 1; x += 0.05) { const v = slideSteer(x, 1); expect(v).toBeGreaterThanOrEqual(last); last = v; } expect(slideSteer(0.4, 1.5)).toBeGreaterThan(slideSteer(0.4, 0.6));
  });
  /** Teléfono horizontal frente a la cara, reclinado `lean` y girado `roll` grados a la derecha como un volante. */
  const hold = (screen: 90 | 270, roll: number, lean: number): [number, number] => {
    const r = Math.PI / 180, k = Math.cos(lean * r), sx = -Math.sin(roll * r) * k, sy = Math.cos(roll * r) * k, sz = Math.sin(lean * r), s = Math.sin(screen * r); // «arriba» en ejes de pantalla
    const x = sy * s, y = -sx * s; return [Math.asin(y) / r, Math.atan2(-x, sz) / r];
  };
  it('inclinar: recto da cero y gira hacia el mismo lado en las dos posiciones horizontales', () => {
    for (const screen of [90, 270] as const) for (const lean of [10, 40, 60]) { expect(tiltSteer(...hold(screen, 0, lean), screen, 1)).toBeCloseTo(0, 5); expect(tiltSteer(...hold(screen, 15, lean), screen, 1)).toBeGreaterThan(0.3); expect(tiltSteer(...hold(screen, -15, lean), screen, 1)).toBeLessThan(-0.3); expect(tiltSteer(...hold(screen, 35, lean), screen, 1)).toBe(1); }
  });
  it('una partida anterior gana ajustes táctiles y los valores raros se corrigen', () => {
    expect(sanitizeSettings({}).touch).toEqual(defaultSettings().touch); expect(sanitizeSettings({ touch: { steering: 'volante', sensitivity: 99, show: 3 } }).touch).toMatchObject({ steering: 'slide', sensitivity: 1.6, show: 'auto' });
  });
  it('en una computadora, automático sigue siendo medio o bajo, no el perfil de teléfono', () => { const g = defaultSettings().graphics; expect(g.preset).toBe('medium'); expect(expandGraphics(g, { preset: 'auto' }, true).drawDistance).toBe(1600); expect(PHONE_GRAPHICS.vehicleDetail).toBe(0); });
});
