import type { AudioFrame, EngineAudioProfile } from '@/shared/contracts';
import { clamp, driveCurve, finite, rpmRatio } from './math';
import { NodeBag, SmoothParam, engineWave } from './params';

const WORKLET_PATH = 'assets/audio/engine-worklet.js';
export function workletUrl(): string {
  return new URL(`${import.meta.env.BASE_URL}${WORKLET_PATH}`, document.baseURI).href;
}

const PARAMS = ['rpm', 'idleRpm', 'maxRpm', 'load', 'throttle', 'brightness', 'limiter', 'cut', 'on'] as const;
type ParamName = (typeof PARAMS)[number];
type ParamMap = Record<ParamName, AudioParam>;

/** Motor del jugador. Usa el AudioWorklet y, si no está disponible, dos osciladores con onda de ciclo. */
export class PlayerEngine {
  private readonly bag: NodeBag;
  private readonly params: ParamMap | null = null;
  private readonly node: AudioWorkletNode | null = null;
  private readonly fallback: { osc: OscillatorNode[]; freq: SmoothParam; freq2: SmoothParam; gain: SmoothParam; lp: SmoothParam } | null = null;
  private profile: EngineAudioProfile | null = null;
  private load = 0;
  private cut = 0;
  private lastGear = 0;

  constructor(ctx: BaseAudioContext, out: AudioNode, hasWorklet: boolean) {
    this.bag = new NodeBag(ctx);
    if (hasWorklet) {
      const node = this.bag.add(new AudioWorkletNode(ctx, 'apex-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] }));
      const map: Partial<ParamMap> = {};
      for (const name of PARAMS) { const p = node.parameters.get(name); if (p) map[name] = p; }
      this.params = map as ParamMap;
      this.node = node;
      node.connect(out);
    } else {
      const wave = engineWave(ctx, 8, '01101001'), a = this.bag.osc(wave, 8), b = this.bag.osc(wave, 8, 9);
      const pre = this.bag.gain(0), lp = this.bag.filter('lowpass', 900, 0.8);
      a.connect(pre); b.connect(pre);
      this.bag.chain(pre, this.bag.shaper(driveCurve(2.2)), lp, this.bag.gain(0.55), out);
      this.fallback = { osc: [a, b], freq: new SmoothParam(a.frequency, ctx, 0.02, 8), freq2: new SmoothParam(b.frequency, ctx, 0.02, 8), gain: new SmoothParam(pre.gain, ctx, 0.03, 0), lp: new SmoothParam(lp.frequency, ctx, 0.04, 900) };
    }
  }

  update(dt: number, frame: AudioFrame, on: boolean): void {
    const t = frame.player, pr = frame.playerProfile;
    const idle = clamp(t.idleRpm > 0 ? t.idleRpm : pr.idleRpm, 300, 4000, 900);
    const max = clamp(t.maxRpm > 0 ? t.maxRpm : pr.maxRpm, idle + 500, 20000, 8500);
    const rpm = clamp(t.rpm, idle * 0.5, max * 1.03, idle), throttle = clamp(t.throttle, 0, 1);
    const cylinders = clamp(Math.round(pr.cylinders), 2, 16, 8), bright = clamp(pr.brightness, 0, 1.5, 0.6);
    // Corte de par al cambiar de marcha hacia arriba.
    if (t.gear > this.lastGear && this.lastGear >= 1) this.cut = 0.085;
    this.lastGear = finite(t.gear);
    this.cut = Math.max(0, this.cut - dt);
    const target = Math.min(1.25, throttle * (t.gear === 0 ? 0.55 : 1) + (t.nitroActive ? 0.22 : 0));
    this.load += (target - this.load) * (1 - Math.exp(-dt / 0.045));

    if (pr !== this.profile) {
      this.profile = pr;
      this.node?.port.postMessage({
        cylinders, bank: pr.bank, pipe: clamp(pr.pipe, 0.5, 2, 1), growl: clamp(pr.growl, 0, 2, 1), rasp: clamp(pr.rasp, 0, 2, 1), pops: clamp(pr.pops, 0, 3, 1), whine: clamp(pr.whine, 0, 1, 0), whineRatio: clamp(pr.whineRatio, 1, 30, 8),
        turbo: clamp(pr.turbo, 0, 1), merge: clamp(pr.merge, 0, 1), spread: clamp(pr.spread, 0, 1), intake: clamp(pr.intake, 0, 2), lope: clamp(pr.lope, 0, 3), formant: clamp(pr.formant, 300, 3000, 1000), level: clamp(pr.level, 0.2, 3, 1),
      });
      if (this.fallback) { const w = engineWave(this.bag.ctx, cylinders, pr.bank); for (const o of this.fallback.osc) o.setPeriodicWave(w); }
    }
    if (this.params) {
      const p = this.params;
      p.rpm.value = rpm; p.idleRpm.value = idle; p.maxRpm.value = max;
      p.load.value = this.load; p.throttle.value = throttle;
      p.brightness.value = bright;
      p.limiter.value = rpm > max * 0.985 && throttle > 0.3 ? 1 : 0;
      p.cut.value = this.cut > 0 ? 1 : 0;
      p.on.value = on ? 1 : 0;
    } else if (this.fallback) {
      const f = this.fallback, hz = rpm / 120, rn = rpmRatio(rpm, idle, max);
      f.freq.set(hz); f.freq2.set(hz * 0.5);
      f.gain.set(on ? (this.cut > 0 ? 0.15 : 0.3 + 0.7 * this.load) : 0);
      f.lp.set(500 + 1800 * rn + 3500 * this.load * bright);
    }
  }

  dispose(): void { this.node?.port.postMessage('dispose'); this.node?.port.close(); this.bag.dispose(); }
}
