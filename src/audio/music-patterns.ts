import { createRandom } from './math';

export type Mood = 'menu' | 'cruise' | 'race' | 'pursuit';
export const STEPS = 16;

/** Un compás de 4/4 en semicorcheas. Notas MIDI, 0 = silencio; percusión como intensidad 0..1. */
export interface Bar {
  kick: Float32Array; snare: Float32Array; hat: Float32Array; open: Float32Array; tom: Float32Array; crash: number;
  bass: Uint8Array; arp: Uint8Array;
  /** 0 silencio, 1 apagado con la palma, 2 abierto. */
  guitar: Uint8Array; root: number;
  chord: Uint8Array; // tres notas del colchón
}
export function createBar(): Bar {
  return {
    kick: new Float32Array(STEPS), snare: new Float32Array(STEPS), hat: new Float32Array(STEPS), open: new Float32Array(STEPS), tom: new Float32Array(STEPS),
    crash: 0, bass: new Uint8Array(STEPS), arp: new Uint8Array(STEPS), guitar: new Uint8Array(STEPS), root: 40, chord: new Uint8Array(3),
  };
}

export const MOOD_BPM: Readonly<Record<Mood, number>> = { menu: 88, cruise: 106, race: 132, pursuit: 144 };

/** Niveles por capa. */
export interface LayerMix { readonly drums: number; readonly bass: number; readonly guitar: number; readonly arp: number; readonly pad: number }
export const MOOD_MIX: Readonly<Record<Mood, LayerMix>> = {
  menu: { drums: 0.25, bass: 0.42, guitar: 0, arp: 0.5, pad: 1 },
  cruise: { drums: 0.62, bass: 0.75, guitar: 0.12, arp: 0.5, pad: 0.7 },
  race: { drums: 0.95, bass: 0.9, guitar: 0.7, arp: 0.55, pad: 0.4 },
  pursuit: { drums: 1, bass: 1, guitar: 0.85, arp: 0.75, pad: 0.35 },
};

// Semitonos sobre Mi. El modo se oscurece con la tensión: eólico -> frigio.
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10] as const;
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10] as const;
const PROGRESSIONS: Readonly<Record<Mood, readonly number[]>> = {
  menu: [0, 0, 5, 5, 3, 3, 6, 4],
  cruise: [0, 0, 5, 6, 0, 0, 3, 4],
  race: [0, 0, 5, 6, 0, 2, 5, 6],
  pursuit: [0, 0, 1, 0, 0, 5, 1, 6],
};
const RIFFS: Readonly<Record<Mood, readonly string[]>> = { // guitarra: x apagado, O abierto
  menu: ['................'],
  cruise: ['O.......O.......', 'O...........O...'],
  race: ['O.xxO.xxO.xxO.O.', 'Oxx.OxxOxx.xO.xx', 'O..xO..xO.xxOxxx'],
  pursuit: ['OxxxOxxxOxxxOxOx', 'OxxOxxOxxOxxOxxx', 'OxOxxxOxOxxxOxOO'],
};
const BASS: Readonly<Record<Mood, readonly string[]>> = {
  menu: ['o.........o.....', 'o...............'],
  cruise: ['o..o..o.o..o..o.', 'o.o...o.o.o...oO'],
  race: ['o.oOo.oOo.oOo.oO', 'oooOooooOoooOooO'],
  pursuit: ['oooooooOoooooOoO', 'ooOoooOoooOoooOO'],
};
const TONIC = 40; // Mi2

export function scaleFor(mood: Mood): readonly number[] { return mood === 'pursuit' ? PHRYGIAN : AEOLIAN; }
export function degreeToMidi(scale: readonly number[], degree: number, base: number): number {
  const n = scale.length, oct = Math.floor(degree / n);
  return base + oct * 12 + (scale[degree - oct * n] ?? 0);
}
function pick(list: readonly string[], r: number): string { return list[Math.floor(r * list.length) % list.length] ?? ''; }

/**
 * Rellena `bar` con el compás `index`. Determinista para (mood, index, seed): riffs y arpegio se fijan
 * por frase de 8 compases, con remates en los compases 4 y 8, para que suene compuesto y no aleatorio.
 */
export function generateBar(bar: Bar, mood: Mood, index: number, seed: number, intensity = 0.5): Bar {
  const phrase = Math.floor(index / 8), pos = index % 8;
  const rnd = createRandom((seed ^ Math.imul(phrase + 1, 0x9e3779b1) ^ (mood.length * 7919)) >>> 0);
  const scale = scaleFor(mood), degree = PROGRESSIONS[mood][pos] ?? 0;
  const riff = pick(RIFFS[mood], rnd()), line = pick(BASS[mood], rnd());
  const contour = Math.floor(rnd() * 4), sync = rnd() > 0.5;
  const fill = mood !== 'menu' && pos === 7, half = mood !== 'menu' && pos === 3;
  bar.root = degreeToMidi(scale, degree, TONIC);
  if (bar.root > TONIC + 7) bar.root -= 12;
  for (let v = 0; v < 3; v++) {
    let m = degreeToMidi(scale, degree + v * 2 + (v === 2 && mood === 'menu' ? 2 : 0), TONIC + 12);
    while (m > TONIC + 26) m -= 12;
    bar.chord[v] = m;
  }
  bar.crash = mood !== 'menu' && mood !== 'cruise' && pos === 0 ? 0.8 : 0;
  for (let s = 0; s < STEPS; s++) {
    const beat = s % 4 === 0, back = s === 4 || s === 12;
    let kick: number, hat: number, snare = 0, open = 0, tom = 0;
    if (mood === 'menu') {
      kick = s === 0 ? 0.7 : s === 10 && pos % 2 === 1 ? 0.4 : 0;
      hat = s % 4 === 2 ? 0.35 : 0;
    } else if (mood === 'cruise') {
      kick = s === 0 || s === 8 ? 0.9 : s === (sync ? 6 : 10) ? 0.6 : 0;
      snare = back ? 0.75 : 0;
      hat = s % 2 === 0 ? (beat ? 0.4 : 0.6) : 0.15;
      open = s === 14 && half ? 0.5 : 0;
    } else if (mood === 'race') {
      kick = beat ? 1 : s === (sync ? 7 : 11) || s === 14 ? 0.7 : 0;
      snare = back ? 1 : 0;
      hat = s % 2 === 0 ? 0.55 : 0.3;
      open = s % 4 === 2 ? 0.5 : 0;
    } else {
      kick = beat || s % 8 === 3 || s % 8 === 6 ? 1 : 0;
      snare = back ? 1 : intensity > 0.6 && (s === 7 || s === 15) ? 0.4 : 0;
      hat = 0.3 + 0.35 * (s % 2 === 0 ? 1 : intensity);
      open = s % 4 === 2 ? 0.55 : 0;
    }
    if (fill && s >= 8) { hat = 0; open = 0; snare = s >= 12 ? 0.5 + (s - 12) * 0.15 : 0; tom = s < 12 || s % 2 === 0 ? 0.8 : 0; }
    else if (half && s >= 14) snare = Math.max(snare, 0.5);
    bar.kick[s] = kick; bar.snare[s] = snare; bar.hat[s] = hat; bar.open[s] = open; bar.tom[s] = tom;

    const g = riff[s];
    bar.guitar[s] = g === 'O' ? 2 : g === 'x' ? 1 : 0;
    const b = line[s];
    const low = bar.root - 12 < 28 ? bar.root : bar.root - 12; // por debajo de Mi1 no se oye en altavoces
    bar.bass[s] = b === 'O' ? low + 12 : b === 'o' ? low : 0;

    // Arpegio: notas del acorde en contorno fijo por frase; la densidad sube con la tensión.
    const every = mood === 'menu' ? 2 : mood === 'cruise' ? 2 : 1;
    if (s % every === 0) {
      const i = s / every, walk = contour === 0 ? i % 4 : contour === 1 ? 3 - (i % 4) : contour === 2 ? [0, 2, 1, 3][i % 4] ?? 0 : [0, 3, 1, 2][i % 4] ?? 0;
      bar.arp[s] = degreeToMidi(scale, degree + walk * 2, TONIC + (mood === 'pursuit' ? 24 : 12)) + (s >= 8 && mood === 'menu' ? 12 : 0);
      if (mood === 'cruise' && (s === 6 || s === 14)) bar.arp[s] = 0;
    } else bar.arp[s] = 0;
  }
  return bar;
}

/** Decide el ambiente musical, con histéresis para que la persecución no parpadee. */
export function chooseMood(active: boolean, racing: boolean, pursuit: number, previous: Mood): Mood {
  if (!active) return 'menu';
  if (pursuit > (previous === 'pursuit' ? 0.02 : 0.08)) return 'pursuit';
  return racing ? 'race' : 'cruise';
}
