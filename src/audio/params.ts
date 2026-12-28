/** AudioParam suavizado: ignora valores no finitos y no reprograma si el objetivo apenas cambia. */
export class SmoothParam {
  private last: number;
  constructor(private readonly param: AudioParam, private readonly ctx: BaseAudioContext, private readonly tau: number, initial: number) {
    param.value = initial;
    this.last = initial;
  }
  set(v: number, tau = this.tau): void {
    if (!Number.isFinite(v) || v === this.last) return;
    if (v !== 0 && Math.abs(v - this.last) < 0.003 * Math.max(Math.abs(this.last), 1e-3)) return;
    this.last = v;
    this.param.setTargetAtTime(v, this.ctx.currentTime, tau);
  }
  get target(): number { return this.last; }
}

/** Registro de nodos para liberar todo de una vez. */
export class NodeBag {
  private readonly nodes: AudioNode[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  constructor(readonly ctx: BaseAudioContext) {}

  add<T extends AudioNode>(node: T): T { this.nodes.push(node); return node; }
  gain(value: number): GainNode { const n = this.add(this.ctx.createGain()); n.gain.value = value; return n; }
  filter(type: BiquadFilterType, freq: number, q = 0.707, gain = 0): BiquadFilterNode {
    const n = this.add(this.ctx.createBiquadFilter());
    // k-rate: automatizar a-rate obliga a recalcular los coeficientes en cada muestra.
    n.frequency.automationRate = 'k-rate'; n.Q.automationRate = 'k-rate'; n.gain.automationRate = 'k-rate'; n.detune.automationRate = 'k-rate';
    n.type = type; n.frequency.value = freq; n.Q.value = q; n.gain.value = gain;
    return n;
  }
  shaper(curve: Float32Array<ArrayBuffer>): WaveShaperNode { const n = this.add(this.ctx.createWaveShaper()); n.curve = curve; return n; }
  pan(): StereoPannerNode { return this.add(this.ctx.createStereoPanner()); }
  osc(type: Exclude<OscillatorType, 'custom'> | PeriodicWave, freq: number, detune = 0): OscillatorNode {
    const n = this.add(this.ctx.createOscillator());
    if (type instanceof PeriodicWave) n.setPeriodicWave(type); else n.type = type;
    n.frequency.value = freq; n.detune.value = detune;
    n.start(); this.sources.push(n);
    return n;
  }
  loop(buffer: AudioBuffer, rate = 1, offset = 0): AudioBufferSourceNode {
    const n = this.add(this.ctx.createBufferSource());
    n.buffer = buffer; n.loop = true; n.playbackRate.value = rate;
    n.start(0, offset); this.sources.push(n);
    return n;
  }
  /** Conecta en serie y devuelve el último nodo. */
  chain<T extends AudioNode>(first: AudioNode, ...rest: [...AudioNode[], T]): T {
    let prev = first;
    for (const n of rest) { prev.connect(n); prev = n; }
    return prev as T;
  }
  dispose(): void {
    for (const s of this.sources) s.stop();
    for (const n of this.nodes) n.disconnect();
    this.sources.length = 0; this.nodes.length = 0;
  }
}

/** Onda de un ciclo de motor completo (720°): suma los encendidos de cada colector, así cada motor trae sus propios órdenes. */
export function createEngineWave(ctx: BaseAudioContext, cylinders: number, bank = '0'): PeriodicWave {
  const size = 65, real = new Float32Array(size), imag = new Float32Array(size);
  for (let h = 1; h < size; h++) {
    let c = 0, s = 0;
    for (let k = 0; k < cylinders; k++) { const a = (h * k * Math.PI * 2) / cylinders, g = (Number(bank[k % bank.length]) & 1 ? 0.62 : 1) * (0.94 + 0.12 * Math.abs(Math.sin(k * 7.3 + 1))); c += g * Math.cos(a); s += g * Math.sin(a); }
    const e = Math.exp(-h / (cylinders * 2.6)) / cylinders, ph = (h * h * 0.61) % (Math.PI * 2), x = Math.cos(ph), y = Math.sin(ph);
    real[h] = e * (c * x - s * y); imag[h] = e * (c * y + s * x);
  }
  return ctx.createPeriodicWave(real, imag);
}

const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();
/** La misma onda se comparte entre todos los autos con igual motor. */
export function engineWave(ctx: BaseAudioContext, cylinders: number, bank: string): PeriodicWave {
  let m = waves.get(ctx); if (!m) waves.set(ctx, (m = new Map())); const key = `${cylinders}:${bank}`; let w = m.get(key); if (!w) m.set(key, (w = createEngineWave(ctx, cylinders, bank))); return w;
}

export function toBuffer(ctx: BaseAudioContext, sampleRate: number, ...channels: Float32Array<ArrayBuffer>[]): AudioBuffer {
  const b = ctx.createBuffer(channels.length, channels[0]?.length ?? 1, sampleRate);
  channels.forEach((c, i) => b.copyToChannel(c, i));
  return b;
}
