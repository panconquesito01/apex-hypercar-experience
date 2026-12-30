import type { AudioFrame } from '@/shared/contracts';
import { clamp, distanceGain, dopplerRatio, finite, driveCurve, panFor, sirenFrequency, sirenRate, sirenTone } from './math';
import { NodeBag, SmoothParam, engineWave } from './params';
import { VoiceAllocator } from './voices';

export const ENGINE_VOICES = 6;
export const SIREN_VOICES = 3;
const RELEASE = 0.2; // s de desvanecido antes de reutilizar una voz
const ENGINE_RANGE = 170, SIREN_RANGE = 650;
const KIND = {
  traffic: { cylinders: 4, bank: '0', idle: 800, max: 5200, gain: 0.34, cutoff: 1500 },
  rival: { cylinders: 8, bank: '01101001', idle: 950, max: 8200, gain: 0.7, cutoff: 3600 },
  police: { cylinders: 8, bank: '01101001', idle: 850, max: 6800, gain: 0.55, cutoff: 2600 },
} as const;

interface EngineVoice { osc: OscillatorNode; freq: SmoothParam; gain: SmoothParam; lp: SmoothParam; pan: SmoothParam; roar: SmoothParam; timer: number; wave: PeriodicWave }
interface SirenVoice { freq: SmoothParam; freq2: SmoothParam; gain: SmoothParam; lp: SmoothParam; pan: SmoothParam; timer: number; phase: number; clock: number }

/** Reserva fija de voces para rivales, tráfico y sirenas. Nunca crea nodos durante la partida. */
export class TrafficAudio {
  private readonly bag: NodeBag;
  private readonly engines: EngineVoice[] = [];
  private readonly sirens: SirenVoice[] = [];
  private readonly engineSlots = new VoiceAllocator(ENGINE_VOICES, ENGINE_RANGE);
  private readonly sirenSlots = new VoiceAllocator(SIREN_VOICES, SIREN_RANGE, true);

  constructor(ctx: BaseAudioContext, pink: AudioBuffer, engineOut: AudioNode, sirenOut: AudioNode) {
    const bag = (this.bag = new NodeBag(ctx));
    const p = (param: AudioParam, tau: number, v: number): SmoothParam => new SmoothParam(param, ctx, tau, v);
    const wave = engineWave(ctx, 4, '0');
    const noise = bag.loop(pink, 0.95, 0.4);
    for (let i = 0; i < ENGINE_VOICES; i++) {
      const osc = bag.osc(wave, 10, i * 3), mix = bag.gain(0.6), lp = bag.filter('lowpass', 1500, 0.6), g = bag.gain(0), pan = bag.pan();
      const roarBp = bag.filter('bandpass', 650 + i * 40, 0.5), roar = bag.gain(0);
      osc.connect(mix); bag.chain(noise, roarBp, roar, lp);
      bag.chain(mix, lp, g, pan, engineOut);
      this.engines.push({ osc, freq: p(osc.frequency, 0.035, 10), gain: p(g.gain, 0.045, 0), lp: p(lp.frequency, 0.06, 1500), pan: p(pan.pan, 0.04, 0), roar: p(roar.gain, 0.08, 0), timer: 0, wave });
    }
    // Rebote en las fachadas: dos ecos cortos y apagados.
    const street = bag.gain(0.3); for (const [t, f] of [[0.09, 2200], [0.21, 1300]] as const) { const d = bag.add(ctx.createDelay(0.5)); d.delayTime.value = t; bag.chain(street, d, bag.filter('lowpass', f, 0.5), sirenOut); }
    for (let i = 0; i < SIREN_VOICES; i++) {
      // Onda cuadrada con algo de sierra por una bocina de compresión: resonancias en 1.1 y 2.7 kHz y saturación.
      const osc = bag.osc('square', 700, i * 7), saw = bag.osc('sawtooth', 700, i * 7 + 5), a = bag.gain(0.5), b = bag.gain(0.35), hp = bag.filter('highpass', 520, 0.9), horn = bag.filter('peaking', 1120, 1.5, 8), ring = bag.filter('peaking', 2700, 2.2, 7), lp = bag.filter('lowpass', 3500, 0.5), g = bag.gain(0), pan = bag.pan();
      osc.connect(a); saw.connect(b); b.connect(hp); bag.chain(a, hp, horn, ring, bag.shaper(driveCurve(1.4)), lp, g, pan, sirenOut); pan.connect(street);
      this.sirens.push({ freq: p(osc.frequency, 0.007, 700), freq2: p(saw.frequency, 0.007, 700), gain: p(g.gain, 0.06, 0), lp: p(lp.frequency, 0.08, 3500), pan: p(pan.pan, 0.05, 0), timer: 0, phase: i * 0.37, clock: 0 });
    }
  }

  update(dt: number, f: AudioFrame): void {
    const L = f.listener, sources = f.sources, speed = clamp(f.player.speed, 0, 160) * (f.player.gear < 0 ? -1 : 1);
    const lx = finite(L.x), ly = finite(L.y), lz = finite(L.z), heading = finite(f.player.heading);
    const lvx = Math.sin(heading) * speed, lvz = Math.cos(heading) * speed;

    this.engineSlots.select(sources, lx, ly, lz);
    for (let i = 0; i < this.engines.length; i++) {
      const v = this.engines[i]; if (!v) continue;
      const at = this.engineSlots.index[i] ?? -1, s = at >= 0 ? sources[at] : undefined;
      if (!s) { v.gain.set(0); v.timer += dt; if (v.timer > RELEASE) this.engineSlots.free(i); continue; }
      const k = KIND[s.kind], dx = s.x - lx, dy = s.y - ly, dz = s.z - lz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const a = s.voice, wave = engineWave(this.bag.ctx, a?.cylinders ?? k.cylinders, a?.bank ?? k.bank); if (v.wave !== wave) { v.osc.setPeriodicWave(wave); v.wave = wave; }
      const max = a?.maxRpm ?? k.max, tone = a ? 0.6 + 0.5 * a.brightness : 1;
      v.timer = 0;
      const r = clamp(s.rpmRatio, 0, 1.05), sv = Math.sqrt(s.vx * s.vx + s.vz * s.vz);
      const dop = dopplerRatio(dx, dy, dz, s.vx, s.vy, s.vz, lvx, 0, lvz);
      v.freq.set(((k.idle + (max - k.idle) * r) / 120) * dop);
      v.gain.set(distanceGain(d, 7, ENGINE_RANGE) * k.gain * (0.45 + 0.55 * r));
      v.lp.set((k.cutoff * tone * (0.45 + 0.75 * r)) / (1 + d / 70));
      v.roar.set(clamp(sv / 45, 0, 1) * 0.9);
      v.pan.set(panFor(dx, dz, L.fx, L.fz));
    }

    this.sirenSlots.select(sources, lx, ly, lz);
    for (let i = 0; i < this.sirens.length; i++) {
      const v = this.sirens[i]; if (!v) continue;
      const at = this.sirenSlots.index[i] ?? -1, s = at >= 0 ? sources[at] : undefined;
      if (!s) { v.gain.set(0); v.timer += dt; if (v.timer > RELEASE + 0.1) this.sirenSlots.free(i); continue; }
      const dx = s.x - lx, dy = s.y - ly, dz = s.z - lz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      v.timer = 0;
      v.clock += dt; const tone = sirenTone(d, v.clock + s.id * 4.7);
      v.phase = (v.phase + dt * sirenRate(tone) * (1 + 0.04 * i)) % 1;
      const hz = sirenFrequency(v.phase, tone) * dopplerRatio(dx, dy, dz, s.vx, s.vy, s.vz, lvx, 0, lvz); v.freq.set(hz); v.freq2.set(hz);
      v.gain.set(distanceGain(d, 16, SIREN_RANGE) * 0.19);
      v.lp.set(700 + 4200 / (1 + d / 90));
      v.pan.set(panFor(dx, dz, L.fx, L.fz));
    }
  }

  dispose(): void { this.bag.dispose(); }
}
