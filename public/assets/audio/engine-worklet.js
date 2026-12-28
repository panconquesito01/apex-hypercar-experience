/**
 * APEX — sintetizador de motor (AudioWorklet). Original, sin muestras.
 *
 * Cada cilindro emite un pulso de escape en su ángulo de encendido (ciclo de 720°) y llega al
 * colector que le toca según el orden de encendido (`bank`), con un retraso propio si los tubos
 * primarios son desiguales (`spread`). Cada colector resuena en su línea de retardo con reflexión
 * negativa; `merge` dice cuánto se juntan antes de salir. De ahí salen solos los órdenes reales:
 * un V12 canta en el orden 6, un V8 cruzado suma medios órdenes (borboteo) y uno plano no.
 * Los parámetros llegan a k-rate y se suavizan aquí muestra a muestra.
 */
const TAU = Math.PI * 2;
const MAX_CYL = 16;
const PIPE = 4096;
const GROUPS = 4;
const DEFAULT = { cylinders: 8, bank: '01101001', pipe: 1, growl: 1, rasp: 1, pops: 1, whine: 0, whineRatio: 8, turbo: 0, merge: 0.3, spread: 0.2, intake: 0.5, lope: 1, formant: 1000, level: 1 };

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
      k('brightness', 0.6, 0, 1.5), k('limiter', 0, 0, 1), k('cut', 0, 0, 1), k('on', 1, 0, 1),
    ];
  }

  constructor() {
    super();
    this.alive = true;
    this.voice = DEFAULT; this.next = null;
    // El timbre completo cambia con el auto: se aplica con la salida en silencio.
    this.port.onmessage = (e) => { if (e.data === 'dispose') this.alive = false; else if (e.data && e.data.cylinders) this.next = e.data; };
    this.seed = 0x1f3a77c5;
    this.cyl = 0;
    this.offset = new Float64Array(MAX_CYL);
    this.base = new Float64Array(MAX_CYL);
    this.amp = new Float64Array(MAX_CYL);
    this.prev = new Float64Array(MAX_CYL);
    this.late = new Float64Array(MAX_CYL);
    this.pipes = Array.from({ length: GROUPS }, () => new Float32Array(PIPE));
    this.fb = new Float64Array(GROUPS); this.g = new Float64Array(GROUPS); this.dly = new Int32Array(GROUPS);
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
    this.voice = { ...DEFAULT, ...v }; this.next = null; v = this.voice;
    const n = Math.max(1, Math.min(MAX_CYL, Math.round(v.cylinders)));
    this.setCylinders(n);
    this.groups = 1;
    for (let c = 0; c < n; c++) {
      this.bank[c] = Math.min(GROUPS - 1, Number(v.bank[c % v.bank.length]) || 0);
      this.groups = Math.max(this.groups, this.bank[c] + 1);
      // Primarios desiguales: el pulso viaja más (gas a unos 500 m/s) y llega tarde, en tiempo y no en ángulo.
      const q = Math.sin((c + 1) * 41.17) * 9631.7; this.late[c] = v.spread * 0.0168 / n * (q - Math.floor(q));
    }
    for (const p of this.pipes) p.fill(0); this.collector.fill(0); this.fb.fill(0);
  }

  reset() {
    this.phase = 0;
    this.rpm1 = 0; this.rpm2 = 0; this.primed = false;
    this.load = 0; this.throttle = 0; this.bright = 0.6; this.lim = 0; this.cut = 0;
    this.gate = 0; this.heat = 0; this.limPhase = 0; this.fire = 1;
    this.fb.fill(0); this.fbC = 0; this.tl = 0; this.tr = 0; this.wasCut = false;
    this.dcXL = 0; this.dcYL = 0; this.dcXR = 0; this.dcYR = 0;
    this.dc2XL = 0; this.dc2YL = 0; this.dc2XR = 0; this.dc2YR = 0;
    this.l1 = 0; this.l2 = 0; this.r1 = 0; this.r2 = 0;
    this.whinePh = 0; this.pop = 0; this.popS = 0; this.popDecay = 0.999; this.popPan = 0.5;
    for (const p of this.pipes) p.fill(0); this.collector.fill(0);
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
      this.base[c] = 0.92 + 0.16 * (a - Math.floor(a));
      this.offset[c] = c / n + ((b - Math.floor(b)) - 0.5) * 0.012 / n;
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
    const loadT = p.load[0], thrT = p.throttle[0], brightT = p.brightness[0], limT = p.limiter[0], cutT = p.cut[0];
    if (!this.primed) { this.rpm1 = this.rpm2 = rpmT; this.bright = brightT; this.primed = true; }
    if (this.next && this.gate < 1e-3) this.setVoice(this.next);
    const gateT = p.on[0] < 0.5 || this.next ? 0 : 1, V = this.voice, size = 1 / Math.sqrt(V.pipe);
    const kRpm = 1 - Math.exp(-1 / (0.012 * sr)), kLoad = 1 - Math.exp(-1 / (0.03 * sr)), kFast = 1 - Math.exp(-1 / (0.004 * sr));
    const kGate = 1 - Math.exp(-1 / (0.015 * sr)), kPop = 1 - Math.exp(-1 / (0.00035 * sr));
    const kHeatUp = 1 / (0.5 * sr), kHeatDown = 1 / (0.9 * sr);

    // Coeficientes por bloque: el estado de los filtros TPT los absorbe sin saltos.
    const rn0 = Math.max(0, Math.min(1.05, (this.rpm2 - idle) / (maxRpm - idle)));
    const br0 = this.bright, ld0 = this.load;
    const body = (170 + 120 * rn0) * size, scream = V.formant * (0.92 + 0.16 * rn0); // la resonancia es del escape: casi no sigue al régimen
    this.bodyL.tune(body, 1.1); this.bodyR.tune(body * 1.07, 1.1);
    this.screamL.tune(scream, 1.8); this.screamR.tune(scream * 1.06, 1.8);
    this.edgeL.tune(1500 + V.formant * 1.25, 0.9); this.edgeR.tune(1600 + V.formant * 1.3, 0.9);
    this.intake.tune(420 + 780 * rn0, 1.6);
    this.airBand.tune(1700 + 2600 * rn0, 0.8);
    const fc = Math.min(sr * 0.42, 1500 + 1800 * br0 + (2600 + 6500 * br0) * ld0 + 3200 * rn0);
    const kLp = 1 - Math.exp(-TAU * fc / sr);
    for (let j = 0; j < GROUPS; j++) this.dly[j] = Math.min(PIPE - 1, Math.round(0.005 * sr * V.pipe * (1 + 0.075 * j)));
    const dC = Math.round(0.0017 * sr * V.pipe), G = this.groups, side = 1 - 0.34 * (1 - V.merge), gain = 1.25 / Math.sqrt(G);
    // La turbina se come el filo de los pulsos y solo lo devuelve en parte a plena carga.
    const kTurb = 1 - Math.exp(-TAU * (700 + 2600 * ld0) / sr), damp = 0.6 * V.turbo;
    const mask = PIPE - 1, n = this.cyl, dcR = 1 - TAU * 22 / sr;

    for (let i = 0; i < frames; i++) {
      this.rpm1 += (rpmT - this.rpm1) * kRpm; this.rpm2 += (this.rpm1 - this.rpm2) * kRpm;
      this.load += (loadT - this.load) * kLoad; this.throttle += (thrT - this.throttle) * kLoad;
      this.bright += (brightT - this.bright) * kLoad;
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

      if (this.cut > 0.5 && !this.wasCut && load > 0.5) this.trigger(0.28 * V.pops); this.wasCut = this.cut > 0.5; // chasquido del cambio

      // Petardeo en retención: el escape "caliente" descarga tras soltar el acelerador.
      if (this.throttle > 0.4) this.heat += (1 - this.heat) * kHeatUp; else this.heat -= this.heat * kHeatDown;
      const hot = this.throttle < 0.12 && rn > 0.3 && this.heat > 0.05 ? V.pops * this.heat * (6 + 26 * rn) : 0;

      const hz = rpm / 120;
      this.phase += hz / sr; if (this.phase >= 1) this.phase -= 1;
      const ph = this.phase;

      // Pulsos: x·e^(1-x), continuos en el instante de encendido.
      const width = (0.021 - 0.010 * Math.min(1, load) * (0.5 + 0.5 * bright)) * (0.5 + 0.5 * rn) * (8 / Math.max(6, n));
      const inv = 1 / width, wander = 0.05 + 0.26 * V.lope * (1 - rn) * (1 - rn) * (1 - 0.6 * Math.min(1, load)), back = 0.0034 * V.pipe * hz, g = this.g;
      g[0] = 0; g[1] = 0; g[2] = 0; g[3] = 0;
      for (let c = 0; c < n; c++) {
        let u = ph - this.offset[c] - this.late[c] * hz; if (u < 0) u += 1; if (u < 0) u += 1;
        if (this.prev[c] - u > 0.5) { // enciende este cilindro
          this.amp[c] = this.base[c] * (1 + (this.rand() - 0.5) * 2 * wander);
          if (hot > 0 && this.rand() < hot / (hz * n)) this.trigger(0.35 + 0.65 * this.heat);
        }
        this.prev[c] = u;
        const x = u * inv; let v = 0;
        if (x < 16) v = x * Math.exp(1 - x);
        const y = (u - back) * inv; // eco del primario contra la válvula ya cerrada
        if (y > 0 && y < 16) v -= 0.3 * y * Math.exp(1 - y);
        g[this.bank[c]] += v * this.amp[c];
      }
      const comb = this.fire * (0.5 + 0.5 * Math.min(1.2, load));
      const noise = this.rand() * 2 - 1;
      const turb = 1 + noise * (0.1 + 0.16 * load); // turbulencia proporcional a la presión del pulso

      this.pop *= this.popDecay; this.popS += (this.pop - this.popS) * kPop;
      const crack = this.popS * (noise * 1.5 + 0.5);

      // Tubos primarios por bancada y colector común.
      const w = this.w;
      let sA = 0, sB = 0;
      for (let j = 0; j < G; j++) {
        const line = this.pipes[j], back1 = line[(w - this.dly[j]) & mask];
        this.fb[j] += (back1 - this.fb[j]) * 0.42;
        const x = g[j] * comb * turb * gain + crack * (j & 1 ? 1 - this.popPan : this.popPan) - 0.46 * this.fb[j];
        line[w] = x; if (j & 1) sB += x; else sA += x;
      }
      if (G === 1) sB = sA; else { const mid = 0.5 * (sA + sB); sA += (mid - sA) * V.merge; sB += (mid - sB) * V.merge; sB *= side; }
      this.tl += (sA - this.tl) * kTurb; this.tr += (sB - this.tr) * kTurb; sA += (this.tl - sA) * damp; sB += (this.tr - sB) * damp;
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
      const tone = comb * (0.1 * Math.sin(firing) + 0.05 * Math.sin(2 * firing + 0.7));
      l += tone; r += tone;

      // Admisión: aire pulsante + bramido.
      const breath = 0.5 - 0.5 * Math.cos(firing + 1.9);
      const air = this.throttle * this.fire * (0.25 + 0.75 * rn) * 2 * V.intake;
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
      const level = V.level * this.gate * (0.48 + 0.26 * Math.min(1.2, load) + 0.16 * rn);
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
