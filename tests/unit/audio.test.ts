import { describe, expect, it } from 'vitest';
import type { AudioSource3D } from '@/shared/contracts';
import { ceilingCurve, clamp, distanceGain, dopplerRatio, driveCurve, firingFrequency, panFor, roadTone, sirenFrequency, sirenRate, sirenTone, volumeCurve, windGain } from '@/audio/math';
import { MOOD_BPM, STEPS, chooseMood, createBar, generateBar, scaleFor, type Mood } from '@/audio/music-patterns';
import { SOUND_NAMES, renderNoiseLoop, renderSound, renderTunnelImpulse } from '@/audio/sounds';
import { VoiceAllocator } from '@/audio/voices';

const MOODS: Mood[] = ['menu', 'cruise', 'race', 'pursuit'];
const src = (id: number, x: number, kind: AudioSource3D['kind'] = 'traffic', siren = false): AudioSource3D => ({ id, kind, x, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rpmRatio: 0.5, siren });

describe('curvas', () => {
  it('son seguras ante NaN e infinitos', () => {
    expect(clamp(NaN, 0, 1, 0.3)).toBe(0.3);
    expect(volumeCurve(NaN)).toBe(0);
    expect(distanceGain(NaN, 5, 100)).toBe(0);
    expect(dopplerRatio(NaN, 0, 0, 1, 0, 0, 0, 0, 0)).toBe(1);
    expect(dopplerRatio(1, 0, 0, NaN, 0, 0, NaN, 0, 0)).toBe(1);
    expect(panFor(NaN, 1, 0, 1)).toBe(0);
    expect(windGain(Infinity)).toBe(0);
    expect(firingFrequency(NaN, 8)).toBe(0);
  });
  it('volumen: 0 mudo, 1 unidad, monótono', () => {
    expect(volumeCurve(0)).toBe(0); expect(volumeCurve(1)).toBe(1); expect(volumeCurve(5)).toBe(1);
    expect(volumeCurve(0.5)).toBeCloseTo(0.25);
  });
  it('distancia: decrece de forma continua hasta 0', () => {
    let prev = 1;
    for (let d = 0; d <= 200; d += 1) { const g = distanceGain(d, 7, 170); expect(g).toBeLessThanOrEqual(prev); expect(prev - g).toBeLessThan(0.15); prev = g; }
    expect(prev).toBe(0);
  });
  it('un V8 a 6000 rpm enciende a 400 Hz', () => expect(firingFrequency(6000, 8)).toBe(400));
  it('doppler: sube al acercarse, baja al alejarse, neutro si viajan juntos, y es moderado', () => {
    expect(dopplerRatio(50, 0, 0, -40, 0, 0, 0, 0, 0)).toBeGreaterThan(1.04);
    expect(dopplerRatio(50, 0, 0, 40, 0, 0, 0, 0, 0)).toBeLessThan(0.96);
    expect(dopplerRatio(50, 0, 0, 40, 0, 0, 40, 0, 0)).toBeCloseTo(1);
    expect(dopplerRatio(50, 0, 0, -140, 0, 0, 140, 0, 0)).toBeLessThanOrEqual(1.4);
  });
  it('panorama: con frente +Z la derecha es -X; con frente -Z es +X', () => {
    expect(panFor(-10, 0, 0, 1)).toBeGreaterThan(0.5);
    expect(panFor(10, 0, 0, -1)).toBeGreaterThan(0.5);
    expect(panFor(0, 10, 0, 1)).toBeCloseTo(0);
  });
  it('la sirena es continua en el cierre de ciclo y rápida solo en yelp', () => {
    for (const t of ['wail', 'yelp', 'phaser'] as const) { expect(Math.abs(sirenFrequency(0.9999, t) - sirenFrequency(0, t))).toBeLessThan(1); for (let i = 0; i < 100; i++) { const f = sirenFrequency(i / 100, t); expect(f).toBeGreaterThan(500); expect(f).toBeLessThan(1600); } }
    expect(sirenRate('yelp')).toBeGreaterThan(sirenRate('wail') * 8); expect(sirenTone(200, 3)).toBe('wail'); expect(sirenTone(20, 3)).toBe('yelp'); expect(sirenTone(20, 7)).toBe('phaser');
  });
  it('techo maestro: impar, monótono y siempre < 1; saturación pasa por 0', () => {
    const c = ceilingCurve(4);
    for (let i = 1; i < c.length; i++) expect(c[i]!).toBeGreaterThanOrEqual(c[i - 1]!);
    expect(c[c.length - 1]!).toBeLessThan(1); expect(c[0]!).toBeGreaterThan(-1);
    const d = driveCurve(3); expect(d[(d.length - 1) / 2]).toBe(0);
  });
  it('la tierra ruge más y chirría menos que el asfalto', () => {
    expect(roadTone('dirt').gain).toBeGreaterThan(roadTone('asphalt').gain);
    expect(roadTone('dirt').squeal).toBeLessThan(roadTone('asphalt').squeal);
  });
});

describe('asignación de voces', () => {
  it('elige las N más cercanas e ignora posiciones NaN y fuera de alcance', () => {
    const a = new VoiceAllocator(2, 100);
    a.select([src(1, 90), src(2, 10), src(3, NaN), src(4, 20), src(5, 500)], 0, 0, 0);
    expect([...a.ids].sort()).toEqual([2, 4]);
  });
  it('mantiene la ranura de una fuente aunque cambie el orden del arreglo', () => {
    const a = new VoiceAllocator(3, 100);
    a.select([src(1, 10), src(2, 20)], 0, 0, 0);
    const slot = a.slotOf(2);
    a.select([src(2, 21), src(7, 5), src(1, 11)], 0, 0, 0);
    expect(a.slotOf(2)).toBe(slot); expect(a.index[slot]).toBe(0); expect(a.slotOf(7)).toBeGreaterThanOrEqual(0);
  });
  it('histéresis: no roba la voz por diferencias pequeñas; sí tras liberar cuando es claramente mejor', () => {
    const a = new VoiceAllocator(1, 100);
    a.select([src(1, 20)], 0, 0, 0);
    a.select([src(1, 20), src(2, 18)], 0, 0, 0);
    expect(a.ids[0]).toBe(1); expect(a.index[0]).toBe(0);
    a.select([src(1, 20), src(2, 5)], 0, 0, 0);
    expect(a.ids[0]).toBe(1); expect(a.index[0]).toBe(-1); // en liberación
    a.free(0); a.select([src(1, 20), src(2, 5)], 0, 0, 0);
    expect(a.ids[0]).toBe(2);
  });
  it('el modo sirena solo admite fuentes con sirena', () => {
    const a = new VoiceAllocator(2, 600, true);
    a.select([src(1, 5, 'police'), src(2, 300, 'police', true)], 0, 0, 0);
    expect([...a.ids]).toEqual([2, -1]);
  });
});

describe('música', () => {
  it('es determinista y todas las notas pertenecen a la escala y a un registro útil', () => {
    for (const mood of MOODS) for (let i = 0; i < 24; i++) {
      const a = generateBar(createBar(), mood, i, 77), b = generateBar(createBar(), mood, i, 77);
      expect(a).toEqual(b);
      const scale = new Set(scaleFor(mood));
      for (const n of [...a.bass, ...a.arp, ...a.chord, a.root]) if (n > 0) { expect(scale.has((((n - 40) % 12) + 12) % 12)).toBe(true); expect(n).toBeGreaterThanOrEqual(28); expect(n).toBeLessThanOrEqual(100); }
    }
  });
  it('la densidad y el tempo crecen con la tensión', () => {
    const density = MOODS.map((m) => { let n = 0; for (let i = 0; i < 8; i++) { const b = generateBar(createBar(), m, i, 5); for (let s = 0; s < STEPS; s++) n += +(b.kick[s]! > 0) + +(b.snare[s]! > 0) + +(b.hat[s]! > 0) + +(b.bass[s]! > 0) + +(b.guitar[s]! > 0); } return n; });
    for (let i = 1; i < MOODS.length; i++) { expect(density[i]!).toBeGreaterThan(density[i - 1]!); expect(MOOD_BPM[MOODS[i]!]).toBeGreaterThan(MOOD_BPM[MOODS[i - 1]!]); }
  });
  it('elige ambiente con histéresis', () => {
    expect(chooseMood(false, true, 1, 'race')).toBe('menu');
    expect(chooseMood(true, true, 0.05, 'race')).toBe('race');
    expect(chooseMood(true, true, 0.05, 'pursuit')).toBe('pursuit');
    expect(chooseMood(true, false, 0, 'pursuit')).toBe('cruise');
  });
});

describe('síntesis de efectos', () => {
  it.each(SOUND_NAMES)('%s: finito, audible, pico < 1 y extremos en silencio', (name) => {
    const s = renderSound(name, 24000);
    let peak = 0, sum = 0;
    for (const v of s) { if (!Number.isFinite(v)) throw new Error('NaN'); peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    expect(peak).toBeLessThan(1); expect(Math.sqrt(sum / s.length)).toBeGreaterThan(0.004);
    expect(Math.abs(s[0]!)).toBeLessThan(0.001); expect(Math.abs(s[s.length - 1]!)).toBeLessThan(0.001);
  });
  it('los bucles de ruido empalman y el impulso decae', () => {
    const p = renderNoiseLoop('pink', 1, 24000);
    let step = 0; for (let i = 1; i < p.length; i++) step = Math.max(step, Math.abs(p[i]! - p[i - 1]!));
    expect(Math.abs(p[0]! - p[p.length - 1]!)).toBeLessThanOrEqual(step);
    const ir = renderTunnelImpulse(1.5, 24000, 0), e = (a: number, b: number) => ir.slice(a, b).reduce((x, v) => x + v * v, 0);
    expect(e(0, 6000)).toBeGreaterThan(20 * e(24000, 30000));
  });
});
