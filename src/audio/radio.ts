import { clamp, distanceGain, driveCurve, finite, panFor } from './math';
import { NodeBag, SmoothParam } from './params';

export interface SpeakOptions { /** Altavoz de una patrulla en ese punto; null = radio dentro del auto. */ at: { x: number; y: number; z: number } | null; /** 0 con estática, 1 limpio. */ clear: number; /** Megáfono de mano: más estrecho y nasal que el altavoz del auto. */ hand?: boolean }
/** Voces grabadas de la policía: por radio (banda estrecha, estática y clic) o por altavoz (bocina con eco de calle). Una a la vez. */
export class PoliceRadio {
  private readonly bag: NodeBag; private readonly clips = new Map<string, AudioBuffer | null>(); private src: AudioBufferSourceNode | null = null; private readonly radio: GainNode; private readonly horn: GainNode; private readonly cut: BiquadFilterNode; private readonly nose: BiquadFilterNode;
  private readonly wide: SmoothParam; private readonly hiss: SmoothParam; private readonly loud: SmoothParam; private readonly far: SmoothParam; private readonly pan: SmoothParam; private readonly tone: SmoothParam; private left = 0; private spot: SpeakOptions['at'] = null; private clear = 1;
  constructor(private readonly ctx: BaseAudioContext, pink: AudioBuffer, inside: AudioNode, street: AudioNode, private readonly click: (name: 'squelch', gain: number) => void) {
    const b = (this.bag = new NodeBag(ctx)), p = (a: AudioParam, tau: number, v: number): SmoothParam => new SmoothParam(a, ctx, tau, v);
    this.radio = b.gain(1.5); const lp = b.filter('lowpass', 3000, 0.7), out = b.gain(1); b.chain(this.radio, b.filter('highpass', 380, 0.8), b.filter('peaking', 1500, 0.9, 5), b.shaper(driveCurve(2.6)), lp, out, inside);
    const noise = b.gain(0); b.chain(b.loop(pink, 1.35, 0.7), b.filter('bandpass', 2300, 0.6), noise, out);
    this.horn = b.gain(1.7); const tone = b.filter('lowpass', 3600, 0.6), dist = b.gain(0), pan = b.pan(), echo = b.add(ctx.createDelay(0.5)), wet = b.gain(0.32); echo.delayTime.value = 0.17;
    this.cut = b.filter('highpass', 520, 0.8); this.nose = b.filter('peaking', 1750, 1.3, 9); b.chain(this.horn, this.cut, this.nose, b.shaper(driveCurve(3.4)), tone, dist, pan, street); b.chain(dist, echo, b.filter('lowpass', 1700, 0.5), wet, pan);
    this.wide = p(lp.frequency, 0.05, 3000); this.hiss = p(noise.gain, 0.03, 0); this.loud = p(out.gain, 0.03, 1); this.far = p(dist.gain, 0.08, 0); this.pan = p(pan.pan, 0.05, 0); this.tone = p(tone.frequency, 0.08, 3600);
  }
  get speaking(): boolean { return this.left > 0; }
  async load(base: string, files: readonly string[]): Promise<void> {
    await Promise.all(files.filter((f) => !this.clips.has(f)).map(async (f) => { this.clips.set(f, null); try { const r = await fetch(base + f); if (!r.ok) throw new Error(`HTTP ${r.status}`); this.clips.set(f, await this.ctx.decodeAudioData(await r.arrayBuffer())); } catch (e) { this.clips.delete(f); console.warn('[radio] no se pudo cargar', f, e); } }));
  }
  say(file: string, o: SpeakOptions): number {
    const buf = this.clips.get(file); if (!buf || this.left > 0) return 0; const s = this.ctx.createBufferSource(), lead = o.at ? 0 : 0.16; s.buffer = buf; s.connect(o.at ? this.horn : this.radio); if (o.at) { this.cut.frequency.value = o.hand ? 780 : 420; this.nose.frequency.value = o.hand ? 2150 : 1600; this.nose.gain.value = o.hand ? 12 : 7; } this.spot = o.at; this.clear = clamp(o.clear, 0, 1); this.src = s;
    s.onended = () => { s.disconnect(); if (this.src === s) { this.src = null; this.left = 0; if (!this.spot) this.click('squelch', 0.5); } }; s.start(this.ctx.currentTime + lead); this.left = buf.duration + lead; if (!o.at) this.click('squelch', 0.6);
    this.wide.set(2500 + 2300 * this.clear); this.loud.set(o.at ? 0 : 0.62 + 0.38 * this.clear); return buf.duration + lead;
  }
  /** El altavoz sigue a su patrulla mientras habla. */
  update(dt: number, ear: { x: number; y: number; z: number; fx: number; fz: number }, spot: SpeakOptions['at']): void {
    this.left = Math.max(0, this.left - dt); const on = this.left > 0; this.hiss.set(on && !this.spot ? 0.03 + 0.2 * (1 - this.clear) : 0); if (on && this.spot && spot) this.spot = spot;
    const at = this.spot; if (!on || !at) { this.far.set(0); return; } const dx = finite(at.x) - ear.x, dy = finite(at.y) - ear.y, dz = finite(at.z) - ear.z, d = Math.hypot(dx, dy, dz); this.far.set(distanceGain(d, 16, 170)); this.tone.set(1300 + 2700 / (1 + d / 45)); this.pan.set(panFor(dx, dz, ear.fx, ear.fz));
  }
  stop(): void { const s = this.src; this.src = null; this.left = 0; if (s) { s.onended = null; s.stop(); s.disconnect(); } }
  dispose(): void { this.stop(); this.clips.clear(); this.bag.dispose(); }
}
