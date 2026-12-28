import { clamp, driveCurve, midiToHz } from './math';
import { MOOD_BPM, MOOD_MIX, STEPS, createBar, generateBar, type LayerMix, type Mood } from './music-patterns';
import { NodeBag, SmoothParam } from './params';
import type { DrumName } from './sounds';

const LOOKAHEAD = 0.18; // s
const DRUMS: readonly DrumName[] = ['kick', 'snare', 'hat', 'open', 'tom'];

/**
 * Secuenciador adaptativo. Los sintetizadores son nodos persistentes automatizados con antelación;
 * solo la percusión crea fuentes (una por golpe). El ambiente cambia al empezar el compás siguiente.
 */
export class MusicPlayer {
  private readonly bag: NodeBag;
  private readonly bar = createBar();
  private readonly layers: Record<keyof LayerMix, SmoothParam>;
  private readonly bass; private readonly guitar; private readonly arp; private readonly pad;
  private readonly pump: AudioParam;
  private readonly drumOut: GainNode;
  private readonly delayTime: AudioParam;
  private timer: ReturnType<typeof setInterval> | null = null;
  private mood: Mood = 'menu';
  private nextMood: Mood = 'menu';
  private intensity = 0;
  private audible = true;
  private step = 0;
  private barIndex = 0;
  private nextTime: number;

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode, private readonly drums: ReadonlyMap<string, AudioBuffer>, private readonly seed: number) {
    const bag = (this.bag = new NodeBag(ctx));
    this.nextTime = ctx.currentTime + 0.1;
    const mix = bag.gain(0.62); mix.connect(out);
    const pump = bag.gain(1); pump.connect(mix); this.pump = pump.gain;
    const layer = (to: AudioNode, node: GainNode): SmoothParam => { node.connect(to); return new SmoothParam(node.gain, ctx, 0.5, 0); };
    const drumG = bag.gain(0), bassG = bag.gain(0), gtrG = bag.gain(0), arpG = bag.gain(0), padG = bag.gain(0);
    this.layers = { drums: layer(mix, drumG), bass: layer(pump, bassG), guitar: layer(mix, gtrG), arp: layer(pump, arpG), pad: layer(pump, padG) };
    this.drumOut = drumG;

    { // Bajo: sierra + sub, saturación suave y filtro con envolvente.
      const a = bag.osc('sawtooth', 41), b = bag.osc('square', 41, -6), sub = bag.gain(0.45), vca = bag.gain(0), lp = bag.filter('lowpass', 300, 5);
      a.connect(vca); bag.chain(b, sub, vca);
      bag.chain(vca, bag.shaper(driveCurve(1.8)), lp, bag.gain(0.24), bassG);
      this.bass = { a: a.frequency, b: b.frequency, vca: vca.gain, lp: lp.frequency };
    }
    { // Guitarra sintética: quintas desafinadas -> distorsión -> "caja".
      const vca = bag.gain(0), pre = bag.filter('lowpass', 2500, 0.7), f: AudioParam[] = [];
      for (let i = 0; i < 4; i++) { const o = bag.osc('sawtooth', 82, i % 2 === 0 ? -8 : 8); o.connect(vca); f.push(o.frequency); }
      bag.chain(vca, pre, bag.shaper(driveCurve(7)), bag.filter('highpass', 95), bag.filter('peaking', 900, 0.8, -4), bag.filter('peaking', 2300, 1, 4), bag.filter('lowpass', 4200, 0.8), bag.gain(0.13), gtrG);
      this.guitar = { f, vca: vca.gain, pre: pre.frequency };
    }
    { // Arpegio con eco de corchea con puntillo.
      const a = bag.osc('sawtooth', 330, -5), b = bag.osc('square', 330, 5), vca = bag.gain(0), lp = bag.filter('lowpass', 1200, 4), send = bag.gain(0.4), fb = bag.gain(0.38), post = bag.gain(0.24);
      const delay = bag.add(ctx.createDelay(1.2)); delay.delayTime.value = 0.4;
      a.connect(vca); b.connect(vca); bag.chain(vca, lp, post, arpG); bag.chain(post, send, delay, arpG);
      bag.chain(delay, bag.filter('lowpass', 2200), fb, delay);
      this.arp = { a: a.frequency, b: b.frequency, vca: vca.gain, lp: lp.frequency }; this.delayTime = delay.delayTime;
    }
    { // Colchón: tres notas por dos sierras, abierto en estéreo.
      const lp = bag.filter('lowpass', 700, 0.8), left = bag.pan(), right = bag.pan(), f: AudioParam[] = [];
      left.pan.value = -0.6; right.pan.value = 0.6;
      for (let i = 0; i < 6; i++) { const o = bag.osc('sawtooth', 165, i % 2 === 0 ? -9 : 8); o.connect(i % 2 === 0 ? left : right); f.push(o.frequency); }
      left.connect(lp); right.connect(lp); bag.chain(lp, bag.gain(0.1), padG);
      this.pad = { f, lp: lp.frequency };
    }
  }

  /** Arranca el planificador en tiempo real. En render fuera de línea se llama a `tick()` a mano. */
  run(): void { this.timer ??= setInterval(() => this.tick(), 45); }

  setState(mood: Mood, intensity: number, audible: boolean): void {
    this.nextMood = mood; this.intensity = clamp(intensity, 0, 1); this.audible = audible;
  }

  tick(): void {
    const now = this.ctx.currentTime;
    if (this.nextTime < now - 0.05) this.nextTime = now + 0.05; // pestaña dormida: no recuperar notas atrasadas
    while (this.nextTime < now + LOOKAHEAD) {
      if (this.step === 0) this.startBar(this.nextTime);
      if (this.audible) this.playStep(this.step, this.nextTime);
      this.nextTime += 60 / MOOD_BPM[this.mood] / 4;
      this.step = (this.step + 1) % STEPS;
      if (this.step === 0) this.barIndex++;
    }
  }

  private startBar(t: number): void {
    if (this.nextMood !== this.mood) { this.mood = this.nextMood; this.barIndex = 0; }
    const m = this.mood, k = this.intensity, mix = MOOD_MIX[m];
    generateBar(this.bar, m, this.barIndex, this.seed, k);
    const intro = this.barIndex === 0 && m === 'menu' ? 0.6 : 1;
    this.layers.drums.set(mix.drums * intro); this.layers.bass.set(mix.bass); this.layers.guitar.set(mix.guitar * (m === 'pursuit' ? 0.75 + 0.25 * k : 1));
    this.layers.arp.set(mix.arp); this.layers.pad.set(mix.pad);
    this.delayTime.setTargetAtTime((60 / MOOD_BPM[m]) * 0.75, t, 0.05);
    for (let i = 0; i < 6; i++) this.pad.f[i]?.setTargetAtTime(midiToHz(this.bar.chord[i >> 1] ?? 52), t, 0.03);
    this.pad.lp.setTargetAtTime(m === 'menu' ? 620 + 380 * Math.sin(this.barIndex * 0.8) : 900 + 900 * k, t, 0.8);
    if (this.bar.crash > 0) this.hit('crash', t, this.bar.crash);
  }

  private playStep(s: number, t: number): void {
    const bar = this.bar, len = 60 / MOOD_BPM[this.mood] / 4, menu = this.mood === 'menu';
    for (const name of DRUMS) {
      const level = name === 'kick' ? bar.kick[s] : name === 'snare' ? bar.snare[s] : name === 'hat' ? bar.hat[s] : name === 'open' ? bar.open[s] : bar.tom[s];
      if (level) this.hit(name, t, level, name === 'tom' ? 1.3 - s * 0.045 : 1);
    }
    if (bar.kick[s] && !menu) { this.pump.setTargetAtTime(0.5, t, 0.006); this.pump.setTargetAtTime(1, t + 0.05, 0.07); }
    const bn = bar.bass[s];
    if (bn) {
      const hz = midiToHz(bn), hold = menu ? len * 5 : len * 0.8, b = this.bass;
      b.a.setTargetAtTime(hz, t, 0.002); b.b.setTargetAtTime(hz, t, 0.002);
      b.vca.setTargetAtTime(0.8, t, 0.003);
      b.lp.setTargetAtTime(menu ? 260 : 900 + 900 * this.intensity, t, 0.004); b.lp.setTargetAtTime(menu ? 160 : 260, t + 0.03, 0.07);
      b.vca.setTargetAtTime(0, t + hold, menu ? 0.25 : 0.02);
    }
    const g = bar.guitar[s];
    if (g) {
      const hz = midiToHz(bar.root), open = g === 2, G = this.guitar;
      for (let i = 0; i < 4; i++) G.f[i]?.setTargetAtTime(hz * (i < 2 ? 1 : 1.4983), t, 0.0015);
      G.vca.setTargetAtTime(open ? 0.3 : 0.2, t, 0.002); G.pre.setTargetAtTime(open ? 3200 : 650, t, 0.003);
      G.vca.setTargetAtTime(0, t + len * (open ? 0.9 : 0.35), open ? 0.12 : 0.025);
    }
    const an = bar.arp[s];
    if (an) {
      const hz = midiToHz(an), a = this.arp;
      a.a.setTargetAtTime(hz, t, 0.001); a.b.setTargetAtTime(hz, t, 0.001);
      a.vca.setTargetAtTime(0.5, t, 0.003); a.lp.setTargetAtTime(menu ? 1500 : 1700 + 2300 * this.intensity, t, 0.003);
      a.lp.setTargetAtTime(500, t + 0.02, 0.08); a.vca.setTargetAtTime(0, t + len * 0.55, menu ? 0.12 : 0.04);
    }
  }

  private hit(name: DrumName, t: number, level: number, rate = 1): void {
    const buffer = this.drums.get(name); if (!buffer) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buffer; src.playbackRate.value = rate; g.gain.value = level * level * 0.7;
    src.connect(g).connect(this.drumOut);
    src.onended = () => { src.disconnect(); g.disconnect(); };
    src.start(Math.max(t, this.ctx.currentTime));
  }

  dispose(): void { if (this.timer !== null) clearInterval(this.timer); this.timer = null; this.bag.dispose(); }
}
