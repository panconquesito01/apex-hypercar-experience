/**
 * APEX — sintetizador de motor (AudioWorklet). Original, sin muestras.
 *
 * Cada cilindro emite un pulso de escape en su ángulo de encendido (ciclo de 720°). Los cilindros
 * pares e impares alimentan dos bancadas: con encendido uniforme eso equivale a un V8 de cigüeñal
 * plano (dos cuatro cilindros en contrafase). Cada bancada resuena en su propio tubo (línea de
 * retardo con reflexión negativa) y la suma pasa por formantes, saturación y filtro según la carga.
 * Los parámetros llegan a k-rate y se suavizan aquí muestra a muestra.
 */
const TAU = Math.PI * 2;
const MAX_CYL = 16;
const PIPE = 4096;

const k = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' });

/** Paso banda TPT de variable de estado: estable aunque se modulen sus coeficientes. */
class Band {
  constructor() { this.a = 0; this.b = 0; this.g = 0; this.r = 1; this.h = 1; }
  tune(freq, q) {
    this.g = Math.tan(Math.PI * Math.min(freq / sampleRate, 0.45));
    this.r = 1 / q;
    this.h = 1 / (1 + this.g * (this.g + this.r));
  }
  run(x) {
    const v1 = this.h * (this.a + this.g * (x - this.b));
    const v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    return v1 * this.r;
  }
  reset() { this.a = 0; this.b = 0; }
}

class ApexEngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      k('rpm', 900, 0, 20000), k('idleRpm', 900, 100, 5000), k('maxRpm', 8500, 1000, 20000),
      k('load', 0, 0, 1.5), k('throttle', 0, 0, 1),
      k('brightness', 0.6, 0, 1.5), k('pitch', 1, 0.25, 4), k('limiter', 0, 0, 1), k('cut', 0, 0, 1), k('on', 1, 0, 1),
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.voice = { cylinders: 8, layout: 0, pipe: 1, growl: 1, rasp: 1, pops: 1, whine: 0, whineRatio: 8 }; this.next = null;
    // El timbre completo cambia con el auto: se aplica con la salida en silencio.
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; else if (e.data && e.data.cylinders) this.next = e.data; };
    this.seed = 0x1f3a77c5;
    this.cyl = 0;
    this.offset = new Float64Array(MAX_CYL);
    this.base = new Float64Array(MAX_CYL);
    this.amp = new Float64Array(MAX_CYL);
    this.prev = new Float64Array(MAX_CYL);
    this.pipeA = new Float32Array(PIPE);
    this.pipeB = new Float32Array(PIPE);
    this.collector = new Float32Array(PIPE);
    this.w = 0;
    this.bodyL = new Band(); this.bodyR = new Band();
    this.screamL = new Band(); this.screamR = new Band();
    this.edgeL = new Band(); this.edgeR = new Band();
    this.intake = new Band(); this.airBand = new Band();
    this.reset();
    this.bank = new Uint8Array(MAX_CYL);
    this.setVoice(this.voice);
  }

  setVoice(v) {
    this.voice = v; this.next = null;
    const n = Math.max(1, Math.min(MAX_CYL, Math.round(v.cylinders)));
    this.setCylinders(n);
    // Reparto de encendidos por bancada: alterno, cruzado (I D D I D I I D) o todo a un colector.
    const cross = [0, 1, 1, 0, 1, 0, 0, 1];
    for (let c = 0; c < n; c++) this.bank[c] = v.layout === 2 ? 0 : v.layout === 1 ? cross[c % 8] : c & 1;
    this.pipeA.fill(0); this.pipeB.fill(0); this.collector.fill(0);
  }

  reset() {
    this.phase = 0;
    this.rpm1 = 0; this.rpm2 = 0; this.primed = false;
    this.load = 0; this.throttle = 0; this.bright = 0.6; this.pitch = 1; this.lim = 0; this.cut = 0;
    this.gate = 0; this.heat = 0; this.limPhase = 0; this.fire = 1;
    this.fbA = 0; this.fbB = 0; this.fbC = 0;
    this.dcXL = 0; this.dcYL = 0; this.dcXR = 0; this.dcYR = 0;
    this.dc2XL = 0; this.dc2YL = 0; this.dc2XR = 0; this.dc2YR = 0;
    this.l1 = 0; this.l2 = 0; this.r1 = 0; this.r2 = 0;
    this.whinePh = 0; this.pop = 0; this.popS = 0; this.popDecay = 0.999; this.popPan = 0.5;
    this.pipeA.fill(0); this.pipeB.fill(0); this.collector.fill(0);
    this.bodyL.reset(); this.bodyR.reset(); this.screamL.reset(); this.screamR.reset(); this.edgeL.reset(); this.edgeR.reset(); this.intake.reset(); this.airBand.reset();
  }

  rand() { // 0..1, LCG
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
    return (this.seed >>> 0) / 4294967296;
  }

  setCylinders(n) {
    this.cyl = n;
    for (let c = 0; c < n; c++) {
      // Desviaciones fijas y pequeñas por cilindro: colectores que nunca miden exactamente igual.
      const a = Math.sin((c + 1) * 12.9898) * 43758.5453, b = Math.sin((c + 1) * 78.233) * 12543.137;
      this.base[c] = 0.9 + 0.2 * (a - Math.floor(a));
      this.offset[c] = c / n + ((b - Math.floor(b)) - 0.5) * 0.028 / n;
      if (this.offset[c] < 0) this.offset[c] += 1;
      this.amp[c] = this.base[c]; this.prev[c] = 0;
    }
  }

  process(_inputs, outputs, p) {
    if (!this.alive) return false;
    const out = outputs[0], L = out[0], R = out[1] || out[0];
    if (p.on[0] < 0.5 && this.gate < 1e-4) { if (this.next) this.setVoice(this.next); return true; }

    const sr = sampleRate, frames = L.length;
    const rpmT = p.rpm[0], idle = p.idleRpm[0], maxRpm = Math.max(p.maxRpm[0], idle + 500);
    const loadT = p.load[0], thrT = p.throttle[0], brightT = p.brightness[0], pitchT = p.pitch[0], limT = p.limiter[0], cutT = p.cut[0];
    if (!this.primed) { this.rpm1 = this.rpm2 = rpmT; this.pitch = pitchT; this.bright = brightT; this.primed = true; }
    if (this.next && this.gate < 1e-3) this.setVoice(this.next);
    const gateT = p.on[0] < 0.5 || this.next ? 0 : 1, V = this.voice, size = 1 / Math.sqrt(V.pipe);
    // Los escapes más ásperos no deben sonar más fuerte, solo distintos.
    const trim = Math.max(0.6, Math.min(1.3, Math.pow(0.89 / Math.max(0.05, V.rasp * (0.35 + 0.9 * this.bright)), 0.5)));

    const kRpm = 1 - Math.exp(-1 / (0.012 * sr)), kLoad = 1 - Math.exp(-1 / (0.03 * sr)), kFast = 1 - Math.exp(-1 / (0.004 * sr));
    const kGate = 1 - Math.exp(-1 / (0.015 * sr)), kPop = 1 - Math.exp(-1 / (0.00035 * sr));
    const kHeatUp = 1 / (0.5 * sr), kHeatDown = 1 / (0.9 * sr);

    // Coeficientes por bloque: el estado de los filtros TPT los absorbe sin saltos.
    const rn0 = Math.max(0, Math.min(1.05, (this.rpm2 - idle) / (maxRpm - idle)));
    const br0 = this.bright, ld0 = this.load;
    const body = (170 + 120 * rn0) * size, scream = (900 + 1500 * rn0 + 350 * br0) * size;
    this.bodyL.tune(body, 1.1); this.bodyR.tune(body * 1.07, 1.1);
    this.screamL.tune(scream, 1.8); this.screamR.tune(scream * 1.06, 1.8);
    this.edgeL.tune(2500 + 900 * rn0, 0.9); this.edgeR.tune(2700 + 900 * rn0, 0.9);
    this.intake.tune(420 + 780 * rn0, 1.6);
    this.airBand.tune(1700 + 2600 * rn0, 0.8);
    const fc = Math.min(sr * 0.42, 1500 + 1800 * br0 + (2600 + 6500 * br0) * ld0 + 3200 * rn0);
    const kLp = 1 - Math.exp(-TAU * fc / sr);
    const dA = Math.round(0.0046 * sr * V.pipe), dB = Math.round((V.layout === 1 ? 0.0061 : 0.0053) * sr * V.pipe), dC = Math.round(0.0017 * sr * V.pipe);
    const mask = PIPE - 1, n = this.cyl, dcR = 1 - TAU * 22 / sr;

    for (let i = 0; i < frames; i++) {
      this.rpm1 += (rpmT - this.rpm1) * kRpm; this.rpm2 += (this.rpm1 - this.rpm2) * kRpm;
      this.load += (loadT - this.load) * kLoad; this.throttle += (thrT - this.throttle) * kLoad;
      this.bright += (brightT - this.bright) * kLoad; this.pitch += (pitchT - this.pitch) * kLoad;
      this.lim += (limT - this.lim) * kFast; this.cut += (cutT - this.cut) * kFast;
      this.gate += (gateT - this.gate) * kGate;
      const rpm = this.rpm2, load = this.load, bright = this.bright;
      const rn = Math.max(0, Math.min(1.05, (rpm - idle) / (maxRpm - idle)));

      // Limitador: corte de encendido a ~14 Hz con flancos de 4 ms.
      let fireT = 1 - 0.8 * this.cut;
      if (this.lim > 0.4) {
        this.limPhase += 14 / sr;
        if (this.limPhase >= 1) { this.limPhase -= 1; this.trigger(0.55); }
        if (this.limPhase > 0.52) fireT *= 0.1;
      } else this.limPhase = 0;
      this.fire += (fireT - this.fire) * kFast;

      // Petardeo en retención: el escape "caliente" descarga tras soltar el acelerador.
      if (this.throttle > 0.4) this.heat += (1 - this.heat) * kHeatUp; else this.heat -= this.heat * kHeatDown;
      if (this.throttle < 0.12 && rn > 0.3 && this.heat > 0.05 && this.rand() < (V.pops * this.heat * (6 + 26 * rn)) / sr) this.trigger(0.35 + 0.65 * this.heat);

      const hz = rpm / 120 * this.pitch;
      this.phase += hz / sr; if (this.phase >= 1) this.phase -= 1;
      const ph = this.phase;

      // Pulsos: x·e^(1-x), continuos en el instante de encendido.
      const width = (0.021 - 0.010 * Math.min(1, load) * (0.5 + 0.5 * bright)) * (0.5 + 0.5 * rn) * (8 / Math.max(6, n));
      const inv = 1 / width, wander = 0.1 + 0.22 * (1 - rn) * (1 - 0.6 * Math.min(1, load));
      let a = 0, b = 0;
      for (let c = 0; c < n; c++) {
        let u = ph - this.offset[c]; if (u < 0) u += 1;
        if (u < this.prev[c]) this.amp[c] = this.base[c] * (1 + (this.rand() - 0.5) * 2 * wander);
        this.prev[c] = u;
        const x = u * inv;
        if (x < 16) { const v = x * Math.exp(1 - x) * this.amp[c]; if (this.bank[c]) b += v * 0.7; else a += v; }
      }
      const comb = this.fire * (0.5 + 0.5 * Math.min(1.2, load));
      const noise = this.rand() * 2 - 1;
      const turb = 1 + noise * (0.1 + 0.16 * load); // turbulencia proporcional a la presión del pulso
      a *= comb * turb; b *= comb * turb;

      this.pop *= this.popDecay; this.popS += (this.pop - this.popS) * kPop;
      const crack = this.popS * (noise * 1.5 + 0.5);

      // Tubos primarios por bancada y colector común.
      const w = this.w;
      const rA = this.pipeA[(w - dA) & mask], rB = this.pipeB[(w - dB) & mask];
      this.fbA += (rA - this.fbA) * 0.42; this.fbB += (rB - this.fbB) * 0.42;
      const sA = a + crack * this.popPan - 0.46 * this.fbA, sB = b + crack * (1 - this.popPan) - 0.46 * this.fbB;
      this.pipeA[w] = sA; this.pipeB[w] = sB;
      const rC = this.collector[(w - dC) & mask];
      this.fbC += (rC - this.fbC) * 0.5;
      const sC = 0.5 * (sA + sB) + 0.3 * this.fbC;
      this.collector[w] = sC;
      this.w = (w + 1) & mask;

      let l = 0.62 * sA + 0.3 * sB + 0.45 * sC, r = 0.62 * sB + 0.3 * sA + 0.45 * sC;
      const lx = l, rx = r;
      l = lx - this.dcXL + dcR * this.dcYL; this.dcXL = lx; this.dcYL = l;
      r = rx - this.dcXR + dcR * this.dcYR; this.dcXR = rx; this.dcYR = r;

      const screamAmt = (0.6 + 2.2 * rn * load) * (0.4 + 0.8 * bright);
      l += 0.8 * V.growl * this.bodyL.run(l) + screamAmt * this.screamL.run(l);
      r += 0.8 * V.growl * this.bodyR.run(r) + screamAmt * this.screamR.run(r);

      // Fundamental de encendido y su octava: ancla tonal aunque el tubo cancele el orden principal.
      const firing = ph * n * TAU;
      const tone = comb * (0.15 * Math.sin(firing) + 0.09 * Math.sin(2 * firing + 0.7));
      l += tone; r += tone;

      // Admisión: aire pulsante + bramido.
      const breath = 0.5 - 0.5 * Math.cos(firing + 1.9);
      const air = this.throttle * this.fire * (0.25 + 0.75 * rn);
      const suck = this.intake.run(air * breath * (0.9 * noise + 0.55 * Math.sin(firing + 0.4)));
      const hiss = this.airBand.run(noise * breath * (0.02 + 0.13 * air));
      const mech = 0.012 * rn * Math.sin(ph * TAU * 37) + 0.008 * rn * Math.sin(ph * TAU * 58);

      const drive = 0.95 + 1.85 * load;
      l = Math.tanh(l * drive) * 0.78; r = Math.tanh(r * drive) * 0.78;
      // Rugosidad de 2-4 kHz sobre la señal ya saturada: el "filo" del escape a plena carga.
      const edge = (0.5 + 1.3 * load) * (0.35 + 0.9 * bright) * V.rasp;
      // Compresor o motor eléctrico: silbido atado al giro del cigüeñal.
      this.whinePh += (rpm / 60) * V.whineRatio / sr; if (this.whinePh >= 1) this.whinePh -= 1;
      const whine = V.whine * (0.012 + 0.06 * Math.min(1, load)) * (0.25 + 0.75 * rn) * (Math.sin(this.whinePh * TAU) + 0.35 * Math.sin(this.whinePh * 2 * TAU));
      l += edge * this.edgeL.run(l) + suck * 0.8 + hiss + mech + whine;
      r += edge * this.edgeR.run(r) + suck * 0.72 - hiss * 0.6 + mech + whine;
      const ly = l - this.dc2XL + dcR * this.dc2YL; this.dc2XL = l; this.dc2YL = ly; l = ly;
      const ry = r - this.dc2XR + dcR * this.dc2YR; this.dc2XR = r; this.dc2YR = ry; r = ry;

      this.l1 += (l - this.l1) * kLp; this.l2 += (this.l1 - this.l2) * kLp;
      this.r1 += (r - this.r1) * kLp; this.r2 += (this.r1 - this.r2) * kLp;
      const level = trim * this.gate * (0.34 + 0.36 * Math.min(1.2, load) + 0.2 * rn);
      L[i] = this.l2 * level;
      R[i] = this.r2 * level;
    }
    if (!(Math.abs(this.l2) + Math.abs(this.r2) + this.phase + this.rpm2 < 1e6)) { this.reset(); L.fill(0); R.fill(0); }
    return true;
  }

  trigger(strength) {
    this.pop += strength * (0.8 + 1.3 * this.rand());
    if (this.pop > 2.6) this.pop = 2.6;
    this.popDecay = Math.exp(-1 / ((0.003 + 0.011 * this.rand()) * sampleRate));
    this.popPan = 0.25 + 0.5 * this.rand();
  }
}

registerProcessor('apex-engine', ApexEngineProcessor);
