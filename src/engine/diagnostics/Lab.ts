import * as THREE from 'three';
import type { Game } from '@/game/Game';
import { G } from '@/rendering/globals';

export interface Technique { id: string; n: number; name: string; /** null = se puede medir; texto = por qué no hay comparación honesta. */ na: string | null; set: ((on: boolean) => void) | null; settle?: boolean }
/** Laboratorio A/B (solo desarrollo). on=true deja la técnica activa, que es el estado normal del juego. */
export class LabBench {
  readonly techniques: Technique[]; private clones: THREE.InstancedMesh[] = []; private lamps: THREE.PointLight[] = []; private saved: Record<string, number> = {};
  constructor(private readonly g: Game, lab: Record<string, boolean>) {
    const s = g.streamer, e = g.engine, r = e.renderer, t = (n: number, id: string, name: string, set: (on: boolean) => void, settle = false): Technique => ({ n, id, name, na: null, set, settle }), na = (n: number, id: string, name: string, why: string): Technique => ({ n, id, name, na: why, set: null });
    const keep = (k: string, now: number): number => (this.saved[k] ??= now), post = { ...e.post.options };
    this.techniques = [
      t(1, 'frustum', 'Frustum culling', (on) => { lab.frustum = on; }), t(2, 'occlusion', 'Occlusion culling', (on) => { lab.occlusion = on; }),
      t(3, 'backface', 'Backface culling', (on) => { g.engine.scene.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) { if (m.userData.side0 === undefined) m.userData.side0 = m.side; const q = on ? (m.userData.side0 as THREE.Side) : m.side === THREE.FrontSide ? THREE.DoubleSide : m.side; if (q !== m.side) { m.side = q; m.needsUpdate = true; } } }); }, true),
      t(4, 'distance', 'Distance culling', (on) => { const d = keep('draw', g.settings.graphics.drawDistance); g.settings.graphics.drawDistance = on ? d : 9000; }),
      t(5, 'small', 'Small object culling', (on) => { s.smallObjects = on; s.markPools(); }), na(6, 'portal', 'Portal culling', 'El garaje es una escena separada y los túneles son atravesables con la vista; no hay interiores con portales.'),
      t(7, 'instancing', 'GPU instancing', (on) => this.instancing(on)), t(8, 'batching', 'Geometry batching', (on) => { const x = r.extensions as unknown as { get0?: (n: string) => unknown; get: (n: string) => unknown }; x.get0 ??= x.get.bind(x); x.get = on ? x.get0 : (n) => (n === 'WEBGL_multi_draw' ? null : x.get0!(n)); }),
      t(9, 'lod', 'LOD', (on) => { const k = keep('tree', s.treeLod); s.treeLod = on ? k : 750; s.markPools(); lab.lod = on; if (!on) { if (g.player) void g.player.visual.setLod('lod0'); for (const q of g.race?.racers ?? []) void q.car.visual.setLod('lod0'); } }, true),
      t(10, 'hlod', 'HLOD (malla completa a 900 m)', (on) => { const k = keep('near', s.nearRadius); s.nearRadius = on ? k : 900; }, true), na(11, 'clustered', 'Clustered lighting', 'Hay como máximo 3 luces dinámicas; las farolas van horneadas en vértices, así que no existe lista de luces que agrupar.'),
      na(12, 'shadowcache', 'Shadow caching', 'No implementado: las cascadas siguen a la cámara y se redibujan cada fotograma.'), t(13, 'baked', 'Iluminación precalculada (farolas)', (on) => this.baked(on), true),
      na(14, 'pooling', 'Object pooling', 'Partículas, huellas y tráfico usan memoria fija por diseño; no existe variante sin reserva que comparar.'), t(15, 'streaming', 'World streaming (región finita de 1200 m cargada)', (on) => { const k = keep('near', s.nearRadius); s.nearRadius = on ? k : 1200; }, true),
      t(16, 'physicslod', 'Physics LOD', (on) => { g.physics.activeRadius = on ? 210 : 900; }, true), na(17, 'ailod', 'AI LOD', 'El tráfico lejano se retira en vez de simplificarse; no hay niveles intermedios de IA.'),
      t(18, 'dynres', 'Dynamic resolution', (on) => { e.configure({ ...g.settings.graphics, dynamicResolution: on }); }), na(19, 'materials', 'Optimización de materiales', 'Los cuatro materiales del mundo ya nacen unificados; separarlos exigiría otro motor de generación.'),
      t(20, 'reflections', 'Reflejos optimizados (SSR activado)', (on) => { e.post.options.ssr = on && post.ssr; }), t(21, 'post', 'Postprocesamiento', (on) => { Object.assign(e.post.options, on ? post : { bloom: 0, motionBlur: 0, ao: false, ssr: false, volumetrics: false, fxaa: false }); }),
      na(22, 'predictive', 'Precarga predictiva', 'Se mide en ruta con tools/benchmark (sectores tardíos), no en una escena fija.'), na(23, 'precompile', 'Shader precompilation', 'Se mide en el arranque con tools/benchmark (peor fotograma al entrar al mundo).'), t(24, 'particles', 'Partículas', (on) => { lab.particles = on; }),
    ];
  }
  set(id: string, on: boolean): boolean { const t = this.techniques.find((x) => x.id === id); if (!t?.set) return false; t.set(on); return true; }
  /** Variante sin instancing: una malla por objeto con los mismos datos, hasta 6000 por seguridad. */
  private instancing(on: boolean): void {
    const pools = this.g.streamer.pools; if (on) { for (const c of this.clones) { c.removeFromParent(); c.geometry.dispose(); c.dispose(); } this.clones = []; for (const p of pools.values()) p.mesh.visible = true; return; }
    for (const p of pools.values()) { const m = p.mesh, a = m.geometry.getAttribute('aInst'), n = Math.min(m.count, 6000 - this.clones.length); for (let i = 0; i < n; i++) { const g = new THREE.BufferGeometry(); g.setIndex(m.geometry.index); for (const [k, v] of Object.entries(m.geometry.attributes)) if (k !== 'aInst') g.setAttribute(k, v); g.setAttribute('aInst', new THREE.InstancedBufferAttribute(Float32Array.from([a.getX(i), a.getY(i), a.getZ(i), a.getW(i)]), 4)); const c = new THREE.InstancedMesh(g, m.material as THREE.Material, 1); (c.instanceMatrix.array as Float32Array).set((m.instanceMatrix.array as Float32Array).subarray(i * 16, i * 16 + 16)); c.frustumCulled = false; c.castShadow = m.castShadow; c.receiveShadow = true; c.layers.mask = m.layers.mask; this.g.engine.scene.add(c); this.clones.push(c); } m.visible = false; }
  }
  /** Variante dinámica: 8 luces puntuales reales junto al jugador en lugar de la luz horneada. */
  private baked(on: boolean): void { const c = G.uLampColor.value; if (on) { if (this.saved.lr !== undefined) c.setRGB(this.saved.lr, this.saved.lg!, this.saved.lb!); for (const l of this.lamps) l.removeFromParent(); this.lamps = []; return; } keepColor(this.saved, c); c.setRGB(0, 0, 0); const p = this.g.player!.pos; for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffb060, 260, 38, 1.8); l.position.set(p.x + ((i % 2) * 2 - 1) * 8, p.y + 7.5, p.z + (Math.floor(i / 2) - 1) * 28); this.g.engine.scene.add(l); this.lamps.push(l); } }
}
const keepColor = (s: Record<string, number>, c: THREE.Color): void => { s.lr ??= c.r; s.lg ??= c.g; s.lb ??= c.b; };
