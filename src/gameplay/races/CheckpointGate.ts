import { KEEP_MASK } from '@/rendering/effects/mask';
import * as THREE from 'three';
import { G } from '@/rendering/globals';

/** Luz aditiva que respeta el alfa del destino (es una máscara, no se toca). */
const GLOW = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...KEEP_MASK, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
const VERT = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const HOT = new THREE.Color(1, 0.42, 0.07), COOL = new THREE.Color(0.42, 0.62, 0.8), GOAL = new THREE.Color(1, 0.86, 0.5);
const HEIGHT = 6.6, PANEL = 1.15;

/** Pórtico de control: dos torres con tiras de luz, travesaño con letrero y una cortina baja que se abre al cruzarla. */
export class CheckpointGate {
  readonly group = new THREE.Group(); private readonly towers: THREE.Group[] = []; private readonly beam: THREE.Mesh; private readonly sign: THREE.Mesh; readonly curtain: THREE.Mesh; private readonly strip: THREE.Mesh;
  private readonly uni = { uTime: G.uTime, uNight: G.uNight, uC: { value: HOT.clone() }, uPower: { value: 1 }, uGoal: { value: 0 }, uW: { value: 14 }, uMap: { value: null as THREE.Texture | null } };
  private readonly ctx: CanvasRenderingContext2D | null; private readonly tex: THREE.CanvasTexture | null = null; private text = '';
  constructor(readonly main: boolean) {
    const steel = new THREE.MeshStandardMaterial({ color: 0x15181b, metalness: 0.75, roughness: 0.42 }), u = this.uni, glow = (frag: string): THREE.ShaderMaterial => new THREE.ShaderMaterial({ ...GLOW, uniforms: u, vertexShader: VERT, fragmentShader: `varying vec2 vU; uniform float uTime, uNight, uPower, uGoal, uW; uniform vec3 uC; uniform sampler2D uMap;\n${frag}` });
    // Tira de las torres: segmentos que suben y un borde encendido fijo.
    const led = glow('void main(){ float x = abs(vU.x - .5) * 2., seg = step(.14, fract(vU.y * 13.)), run = smoothstep(.55, 1., fract(vU.y * 1.5 - uTime * .9)); float a = smoothstep(1., .72, x) * seg * (.45 + run * 1.5); gl_FragColor = vec4(uC * a * uPower * mix(4.2, 2.6, uNight), a * .8); }');
    for (const s of [-1, 1]) {
      const t = new THREE.Group(); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.52, HEIGHT, 4, 1), steel); body.rotation.y = Math.PI / 4; body.position.y = HEIGHT / 2; const foot = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 1.5), steel); foot.position.y = 0.27;
      const front = new THREE.Mesh(new THREE.PlaneGeometry(0.3, HEIGHT - 1.1), led); front.rotation.y = Math.PI; front.position.set(0, HEIGHT / 2 + 0.2, -0.36); front.rotation.x = 0.024; const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.22, HEIGHT - 1.1), led); inner.rotation.y = -s * Math.PI / 2; inner.position.set(-s * 0.37, HEIGHT / 2 + 0.2, 0);
      t.add(body, foot, front, inner); this.towers.push(t); this.group.add(t);
    }
    this.beam = new THREE.Mesh(new THREE.BoxGeometry(1, PANEL + 0.22, 0.42), steel); this.beam.position.y = HEIGHT - 0.35;
    // Letrero: texto al centro, flechas de avance a los lados o cuadros de meta.
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(1, PANEL), glow(`void main(){
  float x = (vU.x - .5) * uW, y = vU.y; vec3 t = texture2D(uMap, vec2(x / 7.4 + .5, y)).rgb; float mid = step(abs(x), 3.7), side = smoothstep(3.75, 4.1, abs(x));
  float ch = fract(abs(x) * .62 + abs(y - .5) * 1.1 + uTime * 1.6), arrow = smoothstep(0., .08, ch) * smoothstep(.5, .42, ch) * side;
  vec2 q = floor(vec2(x * 2.6, y * 3.)); float check = mod(q.x + q.y, 2.) * side; float a = mid * t.r + mix(arrow * .75, check, uGoal);
  float edge = smoothstep(.06, .03, min(y, 1. - y)) * .8; a = max(a, edge); gl_FragColor = vec4(uC * a * uPower * mix(5., 2.9, uNight) + vec3(.01) , max(a, .55)); }`)); this.sign.rotation.y = Math.PI; this.sign.position.set(0, HEIGHT - 0.35, -0.23);
    // Cortina: tenue y baja, para marcar el paso sin tapar la calle.
    this.curtain = new THREE.Mesh(new THREE.PlaneGeometry(1, 3.2), glow('void main(){ float x = (vU.x - .5) * uW, e = pow(1. - vU.y, 2.6), side = smoothstep(uW * .1, uW * .5, abs(x)), line = smoothstep(.9, 1., fract(vU.y * 9. - uTime * .8)); float a = e * (.16 + side * .5) + line * e * .22; gl_FragColor = vec4(uC * a * uPower * mix(1.7, 1., uNight), a * .12); }')); this.curtain.rotation.y = Math.PI; this.curtain.position.y = 1.62;
    // Línea en el asfalto, con cuadros en la meta.
    this.strip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.5), glow('void main(){ float x = (vU.x - .5) * uW, y = vU.y; vec2 q = floor(vec2(x * 1.35, y * 2.)); float line = smoothstep(.0, .1, y) * smoothstep(.34, .24, y) + smoothstep(.66, .76, y) * smoothstep(1., .9, y), dash = smoothstep(.45, .55, abs(fract(x * .5 - uTime * .6) - .5) * 2.); float a = mix(line * (.55 + dash * .45), mod(q.x + q.y, 2.), uGoal); gl_FragColor = vec4(uC * a * uPower * mix(2., 1.1, uNight), a * .45); }')); this.strip.rotation.x = -Math.PI / 2; this.strip.position.y = 0.07;
    for (const m of [this.sign, this.curtain, this.strip]) m.renderOrder = 7; this.group.add(this.beam, this.sign, this.curtain, this.strip);
    this.ctx = typeof document === 'undefined' ? null : Object.assign(document.createElement('canvas'), { width: 1024, height: 160 }).getContext('2d'); if (this.ctx) { this.tex = new THREE.CanvasTexture(this.ctx.canvas); this.tex.anisotropy = 4; this.uni.uMap.value = this.tex; }
  }
  /** Ancho útil entre torres, inclinación lateral de la calle y lo que dice el letrero. */
  set(half: number, tilt: number, text: string, goal: boolean): void {
    const w = half * 2; this.towers.forEach((t, i) => { t.position.x = i ? half : -half; }); this.beam.scale.x = w + 0.5; this.uni.uW.value = w; for (const m of [this.sign, this.curtain, this.strip]) m.scale.x = w; this.group.rotation.z = tilt; this.uni.uGoal.value = goal ? 1 : 0; this.uni.uC.value.copy(goal ? GOAL : this.main ? HOT : COOL); this.uni.uPower.value = this.main ? 1 : 0.4; this.curtain.visible = this.main;
    const c = this.ctx; if (!c || !this.tex || text === this.text) return; this.text = text; c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 160); c.fillStyle = '#fff'; c.font = "italic 800 124px 'Saira Variable', 'Arial Narrow', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 512, 86, 960); this.tex.needsUpdate = true;
  }
  dispose(): void { this.tex?.dispose(); }
}

/** Destello al cruzar: la cortina se abre hacia los lados y se apaga en medio segundo. */
export class GateBurst {
  readonly mesh: THREE.Mesh; private t = 1; private readonly uni = { uT: { value: 1 }, uW: { value: 14 }, uC: { value: HOT.clone() } };
  constructor() { this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 6), new THREE.ShaderMaterial({ ...GLOW, uniforms: this.uni, vertexShader: VERT, fragmentShader: 'varying vec2 vU; uniform float uT, uW; uniform vec3 uC; void main(){ float x = abs(vU.x - .5) * 2., f = pow(1. - uT, 1.7), front = exp(-abs(x - uT * 1.05) * 9.), a = (front * 1.6 + (1. - x) * .25 * (1. - uT)) * f * pow(1. - vU.y, .8); gl_FragColor = vec4(uC * a * 3.4, a * .2); }' })); this.mesh.visible = false; this.mesh.renderOrder = 8; }
  fire(g: CheckpointGate, half: number, goal: boolean): void { this.mesh.position.copy(g.group.position); this.mesh.position.y += 3; this.mesh.rotation.y = g.group.rotation.y; this.mesh.scale.x = half * 2; this.uni.uW.value = half * 2; this.uni.uC.value.copy(goal ? GOAL : HOT); this.t = 0; this.mesh.visible = true; }
  update(dt: number): void { if (!this.mesh.visible) return; this.t += dt / 0.55; this.uni.uT.value = Math.min(1, this.t); if (this.t >= 1) this.mesh.visible = false; }
}
