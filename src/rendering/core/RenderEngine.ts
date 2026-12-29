import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import type { GraphicsSettings } from '@/shared/contracts';
import { PHONE } from '@/shared/device';
import { gpuKind, gpuPreference, powerPreference } from '@/shared/gpu';
import { clamp } from '@/shared/random';
import { G, LAYER } from '../globals';
import { PostPipeline, type PostFrame } from '../postprocessing/PostPipeline';
import { Sky } from '../sky/Sky';

export interface FrameStats { draws: number; triangles: number; gpuMs: number | null; cpuMs: number }
interface TimerExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
/** Lee el nombre real del adaptador para avisar cuando el navegador usa la GPU integrada. */
export function adapterName(gl: WebGL2RenderingContext): string { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); }

export class RenderEngine {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.3, 7000); readonly sun = new SunLight(0xffffff, 1); readonly sky: Sky; readonly post: PostPipeline;
  readonly stats: FrameStats = { draws: 0, triangles: 0, gpuMs: null, cpuMs: 0 }; scale = 1; private maxScale = 1; private dynamic = true; private samples = 0; readonly adapter: string; contextLost = false;
  private readonly gl: WebGL2RenderingContext; private readonly timer: TimerExt | null; private queries: WebGLQuery[] = []; private freeQ: WebGLQuery[] = []; private slow = 0; private fast = 0; targetMs = 1000 / 60; private cw = 0; private ch = 0;
  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: powerPreference(gpuPreference()) }); const r = this.renderer;
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.setClearColor(0x000000, 1); r.setPixelRatio(1);
    this.gl = r.getContext() as WebGL2RenderingContext; this.adapter = adapterName(this.gl); this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.contextLost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.contextLost = false; this.queries = []; this.freeQ = []; });
    this.sky = new Sky(r); this.post = new PostPipeline(r); this.sun.castShadow = true; this.sun.shadow.camera.layers.set(LAYER.Shadow); this.sun.shadow.camera.near = 1; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06; this.scene.add(this.sun, this.sky.dome); this.scene.matrixWorldAutoUpdate = true;
  }
  get gpuDedicated(): boolean { return gpuKind(this.adapter) === 'dedicated'; }
  /** Compila en paralelo los materiales de la escena con el mismo destino y las mismas luces que el fotograma real. */
  async precompile(): Promise<void> { const r = this.renderer; this.scene.environment = this.sky.environment; const t = r.getRenderTarget(); r.setRenderTarget(this.post.scene); const p = r.compileAsync(this.scene, this.camera); r.setRenderTarget(t); await p; }
  /** Lo mismo para un objeto que todavía no está en la escena: se compila aparte y el juego sigue dibujando. */
  async prepare(o: THREE.Object3D, scene: THREE.Scene = this.scene): Promise<void> { const r = this.renderer; if (!this.post.scene) this.fit(); if (scene === this.scene) scene.environment = this.sky.environment; const t = r.getRenderTarget(); r.setRenderTarget(this.post.scene); const p = r.compileAsync(o, this.camera, scene); r.setRenderTarget(t); await p; }
  warm(): Promise<void> { if (!this.post.scene) this.fit(); return this.post.warm(); }
  configure(g: GraphicsSettings): void {
    const o = this.post.options; o.bloom = g.bloom; o.motionBlur = g.motionBlur; o.ao = g.ambientOcclusion; o.ssr = g.reflections > 0; o.volumetrics = g.volumetrics; o.fxaa = g.antialias === 'fxaa' || g.antialias === 'msaa2'; this.samples = g.antialias === 'msaa4' ? 4 : g.antialias === 'msaa2' ? 2 : 0; this.maxScale = g.renderScale; this.dynamic = g.dynamicResolution; this.scale = this.dynamic ? Math.min(this.scale, this.maxScale) : this.maxScale; if (!this.dynamic || this.scale < 0.5) this.scale = this.maxScale;
    this.targetMs = 1000 / (g.maxFps === 30 ? 30 : 60); const size = [0, 1024, 1536, 2048][g.shadows]!, sh = this.sun.shadow; this.sun.castShadow = g.shadows > 0; if (size && sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); (sh as unknown as { map: unknown }).map = null; } sh.camera.far = [80, 110, 170, 240][g.shadows]!; sh.radius = g.shadows >= 2 ? 2 : 1.4; this.cw = 0;
  }
  resize(w: number, h: number): void { if (w === this.cw && h === this.ch && this.post.width === Math.round(Math.max(320, w * this.scale))) return; this.cw = w; this.ch = h; if (this.canvas.width !== w || this.canvas.height !== h) this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.post.setSize(w * this.scale, h * this.scale, this.samples); }
  /** Los teléfonos declaran pocos píxeles CSS para su pantalla: se dibuja a 1,5 por píxel CSS como mucho. */
  private readonly density = PHONE ? Math.min(1.5, devicePixelRatio || 1) : 1;
  private fit(): void { this.resize(Math.round((this.canvas.clientWidth || innerWidth) * this.density), Math.round((this.canvas.clientHeight || innerHeight) * this.density)); }
  /** Ajuste con histéresis: baja tras 0,4 s lentos y sube tras 3 s holgados. */
  adapt(dt: number, frameMs: number, cpuMs = 0): void {
    if (!this.dynamic || this.maxScale <= 0.5) return; if (this.stats.gpuMs === null) { this.adaptBlind(dt, frameMs, cpuMs); return; } const load = this.stats.gpuMs ?? frameMs; if (load > this.targetMs * 0.97) { this.slow += dt; this.fast = 0; } else if (load < this.targetMs * 0.72) { this.fast += dt; this.slow = 0; } else { this.slow = Math.max(0, this.slow - dt); this.fast = 0; }
    if (this.slow > 0.4) { this.slow = 0; this.setScale(this.scale - 0.06); } else if (this.fast > 3) { this.fast = 0; this.setScale(this.scale + 0.05); }
  }
  private ceiling = 1; private retry = 0; private blind = 1000 / 60;
  /** Sin cronómetro de GPU (casi todos los teléfonos) un cuadro nunca baja del refresco: se prueba a subir y, si no aguanta, ese nivel queda vetado 30 s. */
  private adaptBlind(dt: number, frameMs: number, cpuMs: number): void {
    this.blind += (Math.min(frameMs, 100) - this.blind) * 0.08; if ((this.retry -= dt) < 0) this.ceiling = 1;
    const cpu = cpuMs > frameMs * 0.75; // si el que no da es el procesador, menos píxeles no ayudan
    if (this.blind > this.targetMs * 1.18 && !cpu) { this.slow += dt; this.fast = 0; } else { this.slow = 0; this.fast = this.blind < this.targetMs * 1.07 ? this.fast + dt : 0; }
    if (this.slow > 0.5) { this.slow = 0; this.ceiling = this.scale - 0.01; this.retry = 30; this.setScale(this.scale - 0.07); } else if (this.fast > 4 && this.scale + 0.05 <= this.ceiling) { this.fast = 0; this.setScale(this.scale + 0.05); }
  }
  private setScale(s: number): void { s = clamp(Math.round(s * 100) / 100, Math.min(0.55, this.maxScale), this.maxScale); if (s !== this.scale) { this.scale = s; this.cw = 0; } }
  render(frame: PostFrame, scene: THREE.Scene = this.scene): void {
    if (this.contextLost) return; const t0 = performance.now(), r = this.renderer, gl = this.gl, T = this.timer; this.fit(); this.poll(); let q: WebGLQuery | null = null;
    if (T && this.queries.length < 4) { q = this.freeQ.pop() ?? gl.createQuery(); if (q) gl.beginQuery(T.TIME_ELAPSED_EXT, q); }
    r.info.reset(); this.sky.dome.position.copy(this.camera.position); this.scene.environment = this.sky.environment; this.scene.environmentIntensity = this.sky.ambient; this.sun.position.copy(this.sky.lightDir); this.sun.color.copy(this.sky.sunColor); this.sun.intensity = this.sky.sunIntensity; G.uSunCol.value.copy(this.sky.sunColor).multiplyScalar(this.sky.sunIntensity);
    r.setRenderTarget(this.post.scene); r.clear(true, true, false); r.render(scene, this.camera); this.stats.draws = r.info.render.calls; this.stats.triangles = r.info.render.triangles; this.post.render(this.camera, frame);
    if (q && T) { gl.endQuery(T.TIME_ELAPSED_EXT); this.queries.push(q); } this.stats.cpuMs = performance.now() - t0;
  }
  private poll(): void { const gl = this.gl, T = this.timer; if (!T) return; while (this.queries.length && gl.getQueryParameter(this.queries[0]!, gl.QUERY_RESULT_AVAILABLE)) { const q = this.queries.shift()!; if (!gl.getParameter(T.GPU_DISJOINT_EXT)) { const ms = Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6; this.stats.gpuMs = this.stats.gpuMs === null ? ms : this.stats.gpuMs * 0.9 + ms * 0.1; } this.freeQ.push(q); } }
  dispose(): void { this.post.dispose(); this.sky.dispose(); this.sun.dispose(); this.renderer.dispose(); }
}
