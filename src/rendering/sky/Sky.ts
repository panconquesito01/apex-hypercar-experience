import * as THREE from 'three';
import { G } from '../globals';
import { clamp, lerp, smoothstep } from '@/shared/random';

const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const ATMO = /* glsl */ `
#define PI 3.14159265
const vec3 bR = vec3(5.8e-6, 13.5e-6, 33.1e-6); const vec3 bO = vec3(.65e-6, 1.88e-6, .085e-6);
vec2 rsi(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; if (h < 0.) return vec2(1e9, -1e9); h = sqrt(h); return vec2(-b - h, -b + h); }
vec3 dens(float h){ return vec3(exp(-h / 8000.), exp(-h / 1200.), max(0., 1. - abs(h - 25000.) / 15000.)); }
vec3 dirOf(vec2 uv){ float az = (uv.x - .5) * 2. * PI, v = uv.y * 2. - 1., el = sign(v) * v * v * PI * .5; return vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)); }
vec2 uvOf(vec3 d){ float el = asin(clamp(d.y, -1., 1.)) / (PI * .5); return vec2(atan(d.x, d.z) / (2. * PI) + .5, sign(el) * sqrt(abs(el)) * .5 + .5); }
`;
export const SKY_LOOKUP = ATMO;

/** Atmósfera: dispersión Rayleigh + Mie + ozono integrada en una LUT de vista; nubes, luna y estrellas en la cúpula. */
export class Sky {
  readonly dome: THREE.Mesh; readonly lut: THREE.WebGLRenderTarget; readonly sunColor = new THREE.Color(); readonly sunDir = new THREE.Vector3(); readonly lightDir = new THREE.Vector3();
  sunIntensity = 1; exposure = 1; ambient = 1; environment: THREE.Texture | null = null;
  private readonly lutMat: THREE.ShaderMaterial; private readonly domeMat: THREE.ShaderMaterial; private readonly quad: THREE.Mesh; private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly lutScene = new THREE.Scene();
  private readonly envScene = new THREE.Scene(); private envTarget: THREE.WebGLRenderTarget | null = null; private readonly pmrem: THREE.PMREMGenerator; private lastEnv = { t: -99, h: -99, c: -1, w: -1 };
  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.lut = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
    this.lutMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, depthTest: false, depthWrite: false, uniforms: { uSun: { value: this.sunDir }, uNight: { value: 0 }, uCloud: { value: 0 }, uMie: { value: 1 } }, fragmentShader: `${ATMO}
varying vec2 vUv; uniform vec3 uSun; uniform float uNight, uCloud, uMie;
void main(){
  vec3 d = dirOf(vUv); d.y = max(d.y, -.06); d = normalize(d); vec3 o = vec3(0., 6360200., 0.); float tmax = rsi(o, d, 6420000.).y; vec2 g = rsi(o, d, 6360000.); if (g.x > 0.) tmax = min(tmax, g.x);
  float mu = dot(d, uSun), pr = 3. / (16. * PI) * (1. + mu * mu), gg = .78, pm = 3. / (8. * PI) * ((1. - gg * gg) * (1. + mu * mu)) / ((2. + gg * gg) * pow(1. + gg * gg - 2. * gg * mu, 1.5)); float bM = 7e-6 * uMie;
  vec3 sum = vec3(0.), sumM = vec3(0.), od = vec3(0.), ms = vec3(0.); const int N = 20; float prev = 0.;
  for (int i = 0; i < N; i++) { float t = tmax * pow((float(i) + .5) / float(N), 2.2), t1 = tmax * pow(float(i + 1) / float(N), 2.2), dt = t1 - prev; prev = t1; vec3 p = o + d * t; float h = max(length(p) - 6360000., 0.); vec3 q = dens(h) * dt; od += q; float ground = rsi(p, uSun, 6359000.).x; vec3 ol = vec3(0.); float tl = rsi(p, uSun, 6420000.).y; for (int j = 0; j < 5; j++) { float hl = length(p + uSun * tl * (float(j) + .5) / 5.) - 6360000.; ol += dens(max(hl, 0.)) * tl / 5.; } float vis = ground > 0. && ground < 1e8 ? 0. : 1.;
    vec3 tr = exp(-(bR * (od.x + ol.x) + bM * 1.1 * (od.y + ol.y) + bO * (od.z + ol.z))); sum += tr * q.x * vis; sumM += tr * q.y * vis; ms += exp(-(bR * od.x + bM * od.y)) * q.x; }
  vec3 col = 20. * (sum * bR * pr + sumM * bM * pm); col += ms * bR * .11 * smoothstep(-.12, .25, uSun.y) * 3.;
  float hz = exp(-max(d.y, 0.) * 5.); col += mix(vec3(.0055, .0105, .027), vec3(.03, .025, .031), hz) * uNight;
  float lum = dot(col, vec3(.25, .6, .15)); col = mix(col, vec3(lum) * vec3(.93, .97, 1.03) * .72, uCloud * .88); gl_FragColor = vec4(max(col, 0.), 1.);
}` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lutMat); this.quad.frustumCulled = false; this.lutScene.add(this.quad);
    this.domeMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { uLut: { value: this.lut.texture }, uNoise: G.uNoise, uTime: G.uTime, uNight: this.lutMat.uniforms.uNight!, uCloud: this.lutMat.uniforms.uCloud!, uSun: { value: this.sunDir }, uMoon: { value: this.lightDir }, uSunCol: { value: this.sunColor }, uFlash: { value: 0 }, uEnv: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `${ATMO}
varying vec3 vDir; uniform sampler2D uLut, uNoise; uniform float uTime, uNight, uCloud, uFlash, uEnv; uniform vec3 uSun, uMoon, uSunCol;
float cl(vec2 p){ vec2 w = uTime * vec2(.0009, .0004); float n = texture2D(uNoise, p * .11 + w).r * .55 + texture2D(uNoise, p * .31 + w * 2.).r * .28 + texture2D(uNoise, p * .93 - w).r * .12 + texture2D(uNoise, p * 2.7).a * .05; return n; }
void main(){
  vec3 d = normalize(vDir); d = normalize(vec3(d.x, max(d.y, .003), d.z)); vec3 c = texture2D(uLut, uvOf(d)).rgb; float mu = dot(d, uSun);
  c += uSunCol * 60. * smoothstep(.99994, .99998, mu) * (1. - uCloud); c += uSunCol * .05 * pow(max(mu, 0.), 800.) * (1. - uCloud);
  if (uNight > .01 && d.y > 0.) { vec2 g = uvOf(d) * vec2(900., 450.); vec2 q = floor(g); float s = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); c += vec3(.8, .88, 1.) * smoothstep(.9975, 1., s) * smoothstep(.5, .1, length(fract(g) - .5)) * .6 * uNight * (1. - uCloud) * smoothstep(.02, .3, d.y); float mm = dot(d, uMoon); c += vec3(.8, .86, 1.) * (smoothstep(.99985, .9999, mm) * 1.4 + pow(max(mm, 0.), 900.) * .05) * uNight * (1. - uCloud); }
  if (d.y > .015) { vec2 p = d.xz / (d.y + .09) * 1.15; float cov = mix(.60, .24, uCloud), n = cl(p), m = smoothstep(cov, cov + mix(.16, .3, uCloud), n) * smoothstep(.015, .16, d.y);
    vec2 sd = uSun.xz / (abs(uSun.y) + .35); float sh = clamp((cl(p + sd * .11) - n) * 5. + .5, 0., 1.); vec3 amb = texture2D(uLut, vec2(.5, .93)).rgb * 1.3 + texture2D(uLut, uvOf(vec3(d.x, .06, d.z))).rgb * .35; vec3 lit = uSunCol * (.13 + .4 * pow(max(mu, 0.), 8.)) * (1. - uCloud * .8) * mix(1., .25, sh); vec3 cc = amb * mix(1., .55, sh * uCloud) + lit + vec3(.024, .024, .034) * uNight + uFlash * vec3(.5, .55, .7); c = mix(c, cc, m * .92); }
  c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * vec3(1.03, 1., .96), uEnv * .5); gl_FragColor = vec4(c, 1.);
}` });
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), this.domeMat); this.dome.frustumCulled = false; this.dome.renderOrder = 1000; this.dome.scale.setScalar(1);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const envDome = new THREE.Mesh(this.dome.geometry, this.domeMat); envDome.frustumCulled = false; this.envScene.add(envDome);
    this.ground = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12, 0, Math.PI * 2, Math.PI * 0.53, Math.PI * 0.47), new THREE.MeshBasicMaterial({ side: THREE.BackSide })); this.ground.renderOrder = 1001; (this.ground.material as THREE.MeshBasicMaterial).depthTest = false; this.envScene.add(this.ground);
  }
  private readonly ground: THREE.Mesh;
  /** hour 0..24; cloud 0..1; haze multiplica Mie. Devuelve true si regeneró el entorno. */
  update(hour: number, cloud: number, haze: number, wet: number, now: number, flash: number): boolean {
    const a = ((hour - 6) / 12) * Math.PI, el = Math.sin(a) * 0.98;
    this.sunDir.set(-Math.cos(a) * 0.86, el, 0.42).normalize(); const alt = this.sunDir.y;
    const night = smoothstep(0.06, -0.1, alt); G.uNight.value = Math.max(smoothstep(0.14, -0.02, alt), cloud > 0.75 ? 0.35 * smoothstep(0.75, 1, cloud) : 0); G.uSunDir.value.copy(this.sunDir);
    this.lutMat.uniforms.uNight!.value = night; this.lutMat.uniforms.uCloud!.value = cloud; this.lutMat.uniforms.uMie!.value = haze; this.domeMat.uniforms.uFlash!.value = flash;
    // Color directo: transmitancia aproximada por masa de aire.
    const zen = (Math.acos(clamp(alt, 0, 1)) * 180) / Math.PI, am = 1 / (Math.max(alt, 0) + 0.15 * (93.885 - zen) ** -1.253), m = clamp(am, 1, 40), tr = (r: number, o: number): number => Math.exp(-(r * 8000 + 7e-6 * haze * 1.1 * 1200 + o * 15000) * m);
    const day = smoothstep(-0.03, 0.05, alt), dayC = [tr(5.8e-6, 0.65e-6), tr(13.5e-6, 1.88e-6), tr(33.1e-6, 0.085e-6)] as const;
    if (alt > -0.02) { this.lightDir.copy(this.sunDir); this.lightDir.y = Math.max(this.lightDir.y, 0.05); this.lightDir.normalize(); this.sunColor.setRGB(dayC[0], dayC[1], dayC[2]); this.sunIntensity = 11 * day * lerp(1, 0.05, cloud); }
    else { this.lightDir.set(0.45, 0.72, -0.35).normalize(); this.sunColor.setRGB(0.55, 0.68, 1); this.sunIntensity = 0.42 * smoothstep(-0.02, -0.12, alt) * lerp(1, 0.2, cloud); }
    this.exposure = lerp(lerp(1.05, 1.7, smoothstep(0.35, 0.02, alt)), 2.3, night) * lerp(1, 1.22, cloud * (1 - night));
    this.ambient = lerp(lerp(2.3, 3.3, smoothstep(0.32, 0.06, alt)), 2.3, night); this.sunColorScaled(day);
    const e = this.lastEnv, changed = Math.abs(hour - e.h) > 0.06 || Math.abs(cloud - e.c) > 0.03 || Math.abs(wet - e.w) > 0.2;
    if (changed && now - e.t > 1.2) { e.t = now; e.h = hour; e.c = cloud; e.w = wet; this.renderLut(); this.renderEnvironment(alt, night, cloud); return true; }
    return false;
  }
  private sunColorScaled(day: number): void { this.domeMat.uniforms.uSunCol!.value = this.tmp.copy(this.sunColor).multiplyScalar(day * 4); }
  /** Fuerza la regeneración inmediata tras un cambio brusco de hora o clima. */
  invalidate(): void { this.lastEnv.t = -99; this.lastEnv.h = -99; }
  private readonly tmp = new THREE.Color();
  private renderLut(): void { const r = this.renderer, t = r.getRenderTarget(); r.setRenderTarget(this.lut); r.render(this.lutScene, this.cam); r.setRenderTarget(t); }
  private renderEnvironment(alt: number, night: number, cloud: number): void {
    const g = (this.ground.material as THREE.MeshBasicMaterial).color, d = smoothstep(-0.02, 0.5, alt) * lerp(1, 0.35, cloud); g.setRGB(0.006 * night + 0.15 * d + 0.012, 0.005 * night + 0.143 * d + 0.012, 0.004 * night + 0.132 * d + 0.012); if (night > 0.5) g.multiplyScalar(0.5);
    this.domeMat.uniforms.uEnv!.value = 1; const t = this.pmrem.fromScene(this.envScene, 0, 0.1, 100); this.domeMat.uniforms.uEnv!.value = 0; this.envTarget?.dispose(); this.envTarget = t; this.environment = t.texture;
  }
  dispose(): void { this.lut.dispose(); this.lutMat.dispose(); this.domeMat.dispose(); this.dome.geometry.dispose(); this.quad.geometry.dispose(); this.ground.geometry.dispose(); (this.ground.material as THREE.Material).dispose(); this.envTarget?.dispose(); this.pmrem.dispose(); }
}
