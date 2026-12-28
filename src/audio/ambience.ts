import type { AudioFrame } from '@/shared/contracts';
import { clamp, driveCurve, roadTone, windGain } from './math';
import { NodeBag, SmoothParam } from './params';

export interface NoiseSet { readonly white: AudioBuffer; readonly pink: AudioBuffer; readonly drops: AudioBuffer }

/** Capas continuas del vehículo y el entorno: viento, rodadura, neumáticos, frenos, turbo, nitro, lluvia. */
export class Ambience {
  private readonly bag: NodeBag;
  private readonly wind; private readonly windHz; private readonly gust;
  private readonly road; private readonly roadHz; private readonly grit;
  private readonly squeal; private readonly squealHz; private readonly squealBand; private readonly scrub;
  private readonly brake; private readonly brakeHz;
  private readonly whistle; private readonly whistleHz; private readonly spoolHz; private readonly spool;
  private readonly nitro; private readonly nitroHz;
  private readonly rain; private readonly drops; private readonly tunnel;
  private wobble = 0;

  constructor(ctx: BaseAudioContext, noise: NoiseSet, effects: AudioNode, ambient: AudioNode) {
    const bag = (this.bag = new NodeBag(ctx));
    const white = bag.loop(noise.white), pink = bag.loop(noise.pink), pink2 = bag.loop(noise.pink, 0.83, 1.1), drops = bag.loop(noise.drops);
    const p = (param: AudioParam, tau: number, v: number): SmoothParam => new SmoothParam(param, ctx, tau, v);

    const windBp = bag.filter('bandpass', 400, 0.55), windG = bag.gain(0);
    bag.chain(pink, windBp, windG, ambient);
    this.wind = p(windG.gain, 0.12, 0); this.windHz = p(windBp.frequency, 0.12, 400);
    const gustBp = bag.filter('bandpass', 330, 1.4), gustG = bag.gain(0);
    bag.chain(pink2, gustBp, gustG, ambient);
    this.gust = p(gustG.gain, 0.4, 0);

    const roadLp = bag.filter('lowpass', 260, 0.7), roadG = bag.gain(0);
    bag.chain(pink2, bag.filter('highpass', 48), roadLp, roadG, effects);
    this.road = p(roadG.gain, 0.07, 0); this.roadHz = p(roadLp.frequency, 0.08, 260);
    const gritBp = bag.filter('bandpass', 1900, 0.7), gritG = bag.gain(0);
    bag.chain(drops, gritBp, gritG, effects);
    this.grit = p(gritG.gain, 0.07, 0);

    // Chirrido: tono inestable por FM de ruido + ruido resonante; ambos comparten envolvente.
    const sq = bag.osc('sawtooth', 780), sq2 = bag.osc('triangle', 1170, 14), fm = bag.gain(75), fmLp = bag.filter('lowpass', 55);
    bag.chain(white, fmLp, fm); fm.connect(sq.frequency); fm.connect(sq2.frequency);
    const sqMix = bag.gain(0.22), sqBand = bag.filter('bandpass', 1000, 2.2), sqG = bag.gain(0), sqNoise = bag.filter('bandpass', 1000, 9), sqNoiseG = bag.gain(1.5);
    sq.connect(sqMix); sq2.connect(sqMix); bag.chain(white, sqNoise, sqNoiseG, sqMix);
    bag.chain(sqMix, bag.shaper(driveCurve(1.4)), sqBand, sqG, effects);
    this.squeal = p(sqG.gain, 0.045, 0); this.squealHz = p(sq.frequency, 0.05, 780); this.squealBand = p(sqNoise.frequency, 0.05, 1000);
    const scrubBp = bag.filter('bandpass', 620, 0.6), scrubG = bag.gain(0);
    bag.chain(pink, scrubBp, scrubG, effects);
    this.scrub = p(scrubG.gain, 0.05, 0);

    const brakeBp = bag.filter('bandpass', 2600, 1.6), brakeG = bag.gain(0);
    bag.chain(white, brakeBp, brakeG, effects);
    this.brake = p(brakeG.gain, 0.05, 0); this.brakeHz = p(brakeBp.frequency, 0.1, 2600);

    const wh = bag.osc('sine', 3000), whG = bag.gain(0), whN = bag.filter('bandpass', 3000, 5), whNG = bag.gain(0);
    bag.chain(wh, whG, effects); bag.chain(white, whN, whNG, effects);
    this.whistle = p(whG.gain, 0.05, 0); this.whistleHz = p(wh.frequency, 0.06, 3000);
    this.spool = p(whNG.gain, 0.05, 0); this.spoolHz = p(whN.frequency, 0.06, 3000);

    const niBp = bag.filter('bandpass', 2400, 0.5), niG = bag.gain(0), niLow = bag.filter('lowpass', 190), niLowG = bag.gain(1.3);
    bag.chain(white, niBp, niG); bag.chain(pink2, bag.filter('highpass', 45), niLow, niLowG, niG); niG.connect(effects);
    this.nitro = p(niG.gain, 0.06, 0); this.nitroHz = p(niBp.frequency, 0.15, 2400);

    const rainHp = bag.filter('highpass', 900), rainLp = bag.filter('lowpass', 7500), rainG = bag.gain(0), dropG = bag.gain(0);
    bag.chain(white, rainHp, rainLp, rainG, ambient); bag.chain(drops, dropG, ambient);
    this.rain = p(rainG.gain, 0.4, 0); this.drops = p(dropG.gain, 0.4, 0);
    const tuLp = bag.filter('lowpass', 120, 1.2), tuG = bag.gain(0);
    bag.chain(pink, bag.filter('highpass', 42), tuLp, tuG, ambient);
    this.tunnel = p(tuG.gain, 0.25, 0);
  }

  update(dt: number, f: AudioFrame): void {
    const t = f.player, v = clamp(t.speed, 0, 160), ground = t.airborne ? 0 : 1, moving = clamp(v / 6, 0, 1);
    const tone = roadTone(t.surface), slip = clamp(t.slip, 0, 1), tunnel = clamp(f.tunnel, 0, 1);
    this.wobble = (this.wobble + dt) % 1000;
    const w = 1 + 0.035 * Math.sin(this.wobble * 13.1) + 0.025 * Math.sin(this.wobble * 31.7);

    this.wind.set(windGain(v) * (t.airborne ? 1.25 : 1)); this.windHz.set(260 + 9.5 * v);
    this.gust.set(clamp(f.wind, 0, 1) * (0.2 + 0.07 * Math.sin(this.wobble * 0.7) + 0.05 * Math.sin(this.wobble * 1.9)) * (1 - 0.8 * tunnel));
    const roll = Math.sqrt(clamp(v / 80, 0, 1)) * moving;
    this.road.set(roll * tone.gain * ground); this.roadHz.set(tone.freq * (0.6 + v / 55));
    this.grit.set(tone.grit * roll * ground * 0.8);

    const s = slip * slip * (3 - 2 * slip) * moving * ground;
    this.squeal.set(s * tone.squeal * 0.36);
    const hz = (690 + 260 * slip + 1.6 * v) * w;
    this.squealHz.set(hz); this.squealBand.set(hz * 1.27);
    this.scrub.set(s * (0.22 + 0.7 * (1 - tone.squeal)));

    this.brake.set(clamp(t.brake, 0, 1) * clamp(v / 45, 0, 1) * ground * 0.07); this.brakeHz.set(1700 + 22 * v);

    const turbo = clamp(f.playerProfile.turbo, 0, 1), boost = clamp(t.boost, 0, 1.2) * turbo;
    const wh = (2000 + 4300 * clamp(t.boost, 0, 1.2)) * clamp(f.playerProfile.spool, 0.4, 2, 1);
    this.whistle.set(boost * boost * 0.03); this.whistleHz.set(wh);
    this.spool.set(boost * 0.16); this.spoolHz.set(wh * 0.93);
    this.nitro.set(t.nitroActive ? 0.34 : 0); this.nitroHz.set(t.nitroActive ? 3300 : 1500);

    const rain = clamp(f.rain, 0, 1) * (1 - 0.92 * tunnel);
    this.rain.set(rain * 0.2); this.drops.set(rain * (f.interior ? 0.5 : 0.3));
    this.tunnel.set(tunnel * (0.12 + 0.3 * clamp(v / 70, 0, 1)));
  }

  dispose(): void { this.bag.dispose(); }
}
