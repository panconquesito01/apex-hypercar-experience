import type { AudioFrame, AudioSettings, IAudioEngine, OneShot } from '@/shared/contracts';
import { Ambience } from './ambience';
import { ceilingCurve, clamp, distanceGain, finite, panFor, volumeCurve } from './math';
import { MusicPlayer } from './music';
import { chooseMood, type Mood } from './music-patterns';
import { NodeBag, SmoothParam, toBuffer } from './params';
import { PlayerEngine, workletUrl } from './player-engine';
import { PoliceRadio, type SpeakOptions } from './radio';
import { SOUND_NAMES, renderNoiseLoop, renderSound, renderTunnelImpulse, soundRate, type SoundName } from './sounds';
import { TrafficAudio } from './traffic';

type BusName = 'engine' | 'effects' | 'ambient' | 'ui';
const BUS: Readonly<Record<OneShot, BusName>> = {
  impact: 'effects', scrape: 'effects', shift: 'engine', blowoff: 'engine', nitroStart: 'effects', horn: 'effects', rotor: 'effects', collapse: 'effects', explosion: 'effects', crumple: 'effects', creak: 'effects', squelch: 'ui', pulseIn: 'effects', pulseOut: 'effects', shutter: 'ui', thunder: 'ambient',
  checkpoint: 'ui', win: 'ui', lose: 'ui', busted: 'ui', hover: 'ui', select: 'ui', back: 'ui', error: 'ui', purchase: 'ui', countdown: 'ui', go: 'ui',
};
/** Intervalo mínimo entre repeticiones (s): evita ráfagas y dobles disparos juego + detección automática. */
const COOLDOWN: Readonly<Partial<Record<SoundName, number>>> = { impact: 0.06, scrape: 0.16, shift: 0.16, blowoff: 0.5, nitroStart: 0.5, nitroEnd: 0.3, horn: 0.4, hover: 0.04 };
const MAX_SHOTS = 24;
const DEFAULT_VOLUMES: AudioSettings = { master: 0.8, engine: 0.8, effects: 0.8, ambient: 0.7, ui: 0.7, music: 0.5 };

export interface AudioEngineOptions {
  /** Contexto externo (p. ej. OfflineAudioContext en pruebas). No se cierra al liberar. */
  context?: BaseAudioContext;
  musicSeed?: number;
}

interface Graph {
  ctx: BaseAudioContext; bag: NodeBag; bus: Record<BusName, GainNode>;
  volume: Record<keyof AudioSettings, SmoothParam>;
  duck: SmoothParam; cabin: SmoothParam; body: SmoothParam; reverb: SmoothParam;
  reverbIn: GainNode; convolver: ConvolverNode; sounds: Map<string, AudioBuffer>;
  player: PlayerEngine; ambience: Ambience; traffic: TrafficAudio; music: MusicPlayer; radio: PoliceRadio;
}

const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

export class ApexAudioEngine implements IAudioEngine {
  private g: Graph | null = null; speaker: SpeakOptions['at'] = null; private talk = false;
  private live: AudioContext | null = null;
  private starting: Promise<void> | null = null;
  private disposed = false;
  private volumes: AudioSettings = { ...DEFAULT_VOLUMES };
  private readonly lastPlayed = new Map<SoundName, number>();
  private shots = 0;
  private mood: Mood = 'menu';
  private idleTime = 0;
  private reverbTime = 0;
  private reverbOn = false;
  private gear = 0;
  private boostPeak = 0;
  private nitro = false;
  private readonly ear = { x: 0, y: 0, z: 0, fx: 0, fz: 1 };

  constructor(private readonly options: AudioEngineOptions = {}) {}

  get running(): boolean {
    return this.g !== null && (this.options.context !== undefined || this.g.ctx.state === 'running');
  }

  async start(): Promise<void> {
    if (this.disposed) return;
    if (this.live && this.live.state !== 'running') this.resume(); // reintento dentro del gesto actual
    this.starting ??= this.build();
    await this.starting;
  }

  private resume(): void {
    // Sin gesto válido el navegador deja la promesa pendiente o la rechaza: el próximo start() reintenta.
    this.live?.resume().catch((e: unknown) => console.warn('[audio] contexto en espera de interacción', e));
  }

  private async build(): Promise<void> {
    let ctx = this.options.context;
    if (!ctx) {
      if (typeof AudioContext === 'undefined') { console.warn('[audio] Web Audio no disponible'); return; }
      this.live = new AudioContext({ latencyHint: 'interactive' });
      ctx = this.live;
      this.resume();
      document.addEventListener('visibilitychange', this.onVisibility);
    }
    let worklet = false;
    try {
      await ctx.audioWorklet.addModule(workletUrl());
      worklet = true;
    } catch (e) { console.warn('[audio] AudioWorklet no disponible; se usa el motor de osciladores', e); }

    const sounds = new Map<string, AudioBuffer>(), sr = ctx.sampleRate;
    let slice = performance.now();
    for (const name of SOUND_NAMES) { // repartido en tareas cortas para no congelar la interfaz
      if (this.disposed) return;
      const rate = soundRate(name, sr);
      sounds.set(name, toBuffer(ctx, rate, renderSound(name, rate)));
      if (performance.now() - slice > 8) { await pause(); slice = performance.now(); }
    }
    const noise = { white: toBuffer(ctx, sr, renderNoiseLoop('white', 2.3, sr, 3)), pink: toBuffer(ctx, sr, renderNoiseLoop('pink', 3.1, sr, 5)), drops: toBuffer(ctx, sr, renderNoiseLoop('drops', 2.7, sr, 9)) };
    await pause();
    const impulse = toBuffer(ctx, sr, renderTunnelImpulse(1.7, sr, 0), renderTunnelImpulse(1.7, sr, 1));
    if (this.disposed) return;

    const bag = new NodeBag(ctx), at = (p: AudioParam, tau: number, v: number): SmoothParam => new SmoothParam(p, ctx, tau, v);
    // Maestro: compresor de cohesión -> limitador -> volumen -> techo por saturación (pico < 1 garantizado).
    const sum = bag.gain(1), glue = bag.add(ctx.createDynamicsCompressor()), glueTrim = bag.gain(0.62), limit = bag.add(ctx.createDynamicsCompressor()), master = bag.gain(0);
    glue.threshold.value = -16; glue.knee.value = 12; glue.ratio.value = 3; glue.attack.value = 0.008; glue.release.value = 0.22;
    limit.threshold.value = -4; limit.knee.value = 2; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.09;
    bag.chain(sum, bag.filter('highpass', 26), glue, glueTrim, limit, master, bag.gain(0.25), bag.shaper(ceilingCurve(4)), ctx.destination);

    // Mundo: motor + efectos + ambiente -> filtro de cabina -> atenuador de pausa.
    const bus = { engine: bag.gain(0), effects: bag.gain(0), ambient: bag.gain(0), ui: bag.gain(0) }, music = bag.gain(0);
    const world = bag.gain(1), cabin = bag.filter('lowpass', 19000, 0.5), body = bag.filter('lowshelf', 170, 0.7, 0), duck = bag.gain(0);
    const reverbIn = bag.gain(0.8), convolver = bag.add(ctx.createConvolver()), wet = bag.gain(0);
    convolver.buffer = impulse;
    bus.engine.connect(world); bus.effects.connect(world); bus.ambient.connect(world);
    bus.engine.connect(reverbIn); bus.effects.connect(reverbIn); bag.chain(convolver, wet, world);
    bag.chain(world, cabin, body, duck, sum); bus.ui.connect(sum); music.connect(sum);

    const V = 0.04;
    const volume = { master: at(master.gain, V, 0), engine: at(bus.engine.gain, V, 0), effects: at(bus.effects.gain, V, 0), ambient: at(bus.ambient.gain, V, 0), ui: at(bus.ui.gain, V, 0), music: at(music.gain, 0.1, 0) };

    const playerGain = bag.gain(0.5); // deja margen a las demás capas
    playerGain.connect(bus.engine);
    this.g = {
      ctx, bag, bus, volume, duck: at(duck.gain, 0.14, 0), cabin: at(cabin.frequency, 0.08, 19000), body: at(body.gain, 0.08, 0), reverb: at(wet.gain, 0.2, 0),
      reverbIn, convolver, sounds,
      player: new PlayerEngine(ctx, playerGain, worklet), ambience: new Ambience(ctx, noise, bus.effects, bus.ambient),
      traffic: new TrafficAudio(ctx, noise.pink, bus.engine, bus.effects), music: new MusicPlayer(ctx, music, sounds, this.options.musicSeed ?? 0x4150),
      radio: new PoliceRadio(ctx, noise.pink, bus.ui, bus.effects, (n, gain) => this.fire(n, 'ui', gain, 0, 1)),
    };
    this.applyVolumes();
    if (this.live) this.g.music.run();
  }

  setVolumes(v: AudioSettings): void {
    const o = this.volumes;
    o.master = clamp(v.master, 0, 1, o.master); o.engine = clamp(v.engine, 0, 1, o.engine); o.effects = clamp(v.effects, 0, 1, o.effects);
    o.ambient = clamp(v.ambient, 0, 1, o.ambient); o.ui = clamp(v.ui, 0, 1, o.ui); o.music = clamp(v.music, 0, 1, o.music);
    this.applyVolumes();
  }
  private applyVolumes(): void {
    const g = this.g, v = this.volumes; if (!g) return;
    g.volume.master.set(volumeCurve(v.master)); g.volume.engine.set(volumeCurve(v.engine)); g.volume.effects.set(volumeCurve(v.effects));
    g.volume.ambient.set(volumeCurve(v.ambient)); g.volume.ui.set(volumeCurve(v.ui)); g.volume.music.set(volumeCurve(v.music));
  }

  update(dt: number, frame: AudioFrame): void {
    const g = this.g; if (!g || !this.running) return;
    const step = clamp(dt, 0, 0.1), t = frame.player, L = frame.listener;
    this.mood = chooseMood(frame.active, frame.racing, clamp(frame.pursuit, 0, 1), this.mood);
    g.music.setState(this.mood, this.mood === 'pursuit' ? 0.35 + 0.65 * clamp(frame.pursuit, 0, 1) : this.mood === 'race' ? 0.6 : 0.3, this.volumes.music > 0);
    g.duck.set(frame.active ? 1 : 0);
    this.idleTime = frame.active ? 0 : this.idleTime + step;
    if (this.idleTime > 1.2) { g.player.update(step, frame, false); this.syncEvents(t.gear, t.nitroActive); return; } // mundo en silencio: no gastar CPU

    this.ear.x = finite(L.x); this.ear.y = finite(L.y); this.ear.z = finite(L.z); this.ear.fx = finite(L.fx); this.ear.fz = finite(L.fz, 1);
    const slow = clamp(frame.slow, 0, 1); g.cabin.set((frame.interior ? 1500 : 19000) * (1 - 0.92 * slow) + 200 * slow); g.body.set(frame.interior ? 3.5 : 0);
    const tunnel = clamp(frame.tunnel, 0, 1);
    g.reverb.set(tunnel * 1.6);
    // La convolución solo se conecta cuando hay túnel; la entrada se corta con la salida ya en silencio.
    if (tunnel > 0.01) { this.reverbTime = 0; if (!this.reverbOn) { g.reverbIn.connect(g.convolver); this.reverbOn = true; } }
    else if (this.reverbOn && (this.reverbTime += step) > 2.5) { g.reverbIn.disconnect(); this.reverbOn = false; }

    g.player.update(step, frame, true);
    g.ambience.update(step, frame);
    g.traffic.update(step, frame);
    g.radio.update(step, this.ear, this.speaker); if (g.radio.speaking !== this.talk) { this.talk = g.radio.speaking; g.volume.music.set(volumeCurve(this.volumes.music) * (this.talk ? 0.45 : 1)); } // la música deja oír a la policía

    // Eventos derivados de la telemetría; comparten enfriamiento con play().
    if (frame.active) {
      const gear = finite(t.gear), turbo = clamp(frame.playerProfile.turbo, 0, 1), boost = clamp(t.boost, 0, 1) * turbo;
      if (gear !== this.gear && gear !== 0) this.fire('shift', 'engine', 0.55 + 0.35 * clamp(t.throttle, 0, 1), 0, (gear > this.gear ? 1.04 : 0.94) / Math.sqrt(clamp(frame.playerProfile.pipe, 0.5, 2, 1)));
      this.boostPeak = Math.max(boost, this.boostPeak - step * 1.5);
      if (this.boostPeak > 0.35 && t.throttle < 0.2) { this.fire('blowoff', 'engine', 0.35 + 0.5 * this.boostPeak, 0, (1.12 - 0.2 * this.boostPeak) * (0.6 + 0.4 * clamp(frame.playerProfile.spool, 0.4, 2, 1))); this.boostPeak = 0; }
      if (t.nitroActive !== this.nitro) { if (t.nitroActive) this.fire('nitroStart', 'effects', 0.8, 0, 1); else this.fire('nitroEnd', 'effects', 0.8, 0, 1); }
    }
    this.syncEvents(t.gear, t.nitroActive);
  }
  private syncEvents(gear: number, nitro: boolean): void { this.gear = finite(gear); this.nitro = nitro; }

  play(name: OneShot, opts?: { gain?: number; x?: number; y?: number; z?: number; rate?: number }): void {
    if (!this.running) return;
    let gain = clamp(opts?.gain ?? 1, 0, 2, 1), pan = 0;
    if (opts?.x !== undefined && opts.z !== undefined) {
      const e = this.ear, dx = finite(opts.x) - e.x, dy = finite(opts.y ?? e.y) - e.y, dz = finite(opts.z) - e.z;
      gain *= distanceGain(Math.sqrt(dx * dx + dy * dy + dz * dz), 12, 320);
      pan = panFor(dx, dz, e.fx, e.fz);
    }
    this.fire(name, BUS[name], gain, pan, clamp(opts?.rate ?? 1, 0.25, 4, 1));
  }

  async loadVoices(base: string, files: readonly string[]): Promise<void> { await this.g?.radio.load(base, files); }
  speak(file: string, o: SpeakOptions): number { return this.running ? (this.g?.radio.say(file, o) ?? 0) : 0; }

  private fire(name: SoundName, bus: BusName, gain: number, pan: number, rate: number): void {
    const g = this.g, buffer = g?.sounds.get(name);
    if (!g || !buffer || gain < 0.002 || this.shots >= MAX_SHOTS) return;
    const now = g.ctx.currentTime, wait = COOLDOWN[name];
    if (wait !== undefined && now - (this.lastPlayed.get(name) ?? -1e9) < wait) return;
    this.lastPlayed.set(name, now);
    const src = g.ctx.createBufferSource(), amp = g.ctx.createGain(), side = g.ctx.createStereoPanner();
    src.buffer = buffer; src.playbackRate.value = rate; amp.gain.value = gain; side.pan.value = pan;
    src.connect(amp).connect(side).connect(g.bus[bus]);
    this.shots++;
    src.onended = () => { this.shots--; src.disconnect(); amp.disconnect(); side.disconnect(); };
    src.start();
  }

  /** Solo para render fuera de línea: avanza el secuenciador sin temporizador. */
  tickMusic(): void { this.g?.music.tick(); }

  private readonly onVisibility = (): void => {
    if (!this.live || this.disposed) return;
    if (document.hidden) this.live.suspend().catch((e: unknown) => console.warn('[audio] no se pudo suspender', e)); else this.resume();
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    const g = this.g; this.g = null;
    if (g) { g.music.dispose(); g.player.dispose(); g.ambience.dispose(); g.traffic.dispose(); g.radio.dispose(); g.bag.dispose(); g.sounds.clear(); }
    this.lastPlayed.clear();
    this.live?.close().catch((e: unknown) => console.warn('[audio] no se pudo cerrar', e));
    this.live = null;
  }
}

export function createAudioEngine(): IAudioEngine { return new ApexAudioEngine(); }
