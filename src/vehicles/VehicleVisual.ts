import { modelOf } from '@/shared/model';
import { DentSet, dentShader } from './dents';
import * as THREE from 'three';
import type { VehicleBuild } from '@/shared/contracts';
import { G, LAYER } from '@/rendering/globals';
import { WHEEL_KEYS, type LodId, type VehicleLibrary, type VehicleManifest } from '@/assets/loaders/VehicleLibrary';

type Mat = THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
interface Level { lod: LodId; root: THREE.Group; steer: THREE.Group[]; spin: THREE.Group[]; mats: Map<string, Mat[]> }

const FINISH: Record<VehicleBuild['finish'], { metalness: number; roughness: number; coat: number; flake: number }> = {
  gloss: { metalness: 0.0, roughness: 0.32, coat: 1, flake: 0 },
  metallic: { metalness: 0.72, roughness: 0.3, coat: 1, flake: 1 },
  satin: { metalness: 0.55, roughness: 0.42, coat: 0.25, flake: 0.3 },
  matte: { metalness: 0.15, roughness: 0.62, coat: 0, flake: 0 },
};

/** Autos cuya textura de carrocería trae una librea que se conserva al pintar: 1 separa por brillo; 2, por parecido con el color base del manifiesto. */
const liveryOf = (m: VehicleManifest): 0 | 1 | 2 => (m.id === 'bmw-m3-gtr' ? 1 : m.livery ? 2 : 0);

const pixel = (r: number, g: number, b: number): THREE.DataTexture => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const WHITE = pixel(255, 255, 255), FLAT = pixel(128, 128, 255);
/**
 * Lleva cualquier material de los GLB a una forma común: mismas texturas presentes (neutras si faltan) y mismo tipo.
 * Así todos los autos comparten un puñado de shaders; antes cada auto nuevo compilaba los suyos y congelaba el juego unos 3 s.
 */
function canon(o: Mat, role: string, livery: number): Mat {
  const m = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(m, o); m.defines = { STANDARD: '', PHYSICAL: '' };
  if (o instanceof THREE.MeshPhysicalMaterial) { m.specularIntensity = o.specularIntensity; m.specularColor.copy(o.specularColor); m.clearcoat = o.clearcoat; m.clearcoatRoughness = o.clearcoatRoughness; }
  if (role === 'paint' && !livery) { m.map = m.normalMap = m.roughnessMap = m.metalnessMap = null; }
  // Una cara o dos es otro shader: pintura y recortes usan siempre dos. La sombra conserva el lado que tenía.
  if (role === 'paint' || o.alphaTest > 0) { m.shadowSide = o.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.BackSide; m.side = THREE.DoubleSide; }
  if (role === 'paint' && !livery) return m;
  m.map ??= WHITE; m.normalMap ??= FLAT; m.roughnessMap ??= WHITE; m.metalnessMap ??= WHITE; return m;
}

/** Escamas metálicas + oscurecimiento bicapa por ángulo sobre el PBR estándar. */
function paintShader(m: Mat): void {
  const u = { uFlake: { value: 0 }, uBase: { value: new THREE.Vector3(...((m.userData.base as number[] | undefined) ?? [1, 1, 1])) } }, livery = m.map ? (m.userData.livery as number) : 0;
  m.userData.uniforms = u;
  m.customProgramCacheKey = () => `apex-paint-${livery}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uFlake = u.uFlake; if (livery === 2) s.uniforms.uBase = u.uBase;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlakeP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlakeP = position;');
    // Librea: el dibujo oscuro de la textura se conserva; lo claro toma el color elegido.
    if (livery === 1) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec3 lv = texture2D(map, vMapUv).rgb; diffuseColor.rgb = mix(lv * 1.5, diffuseColor.rgb, smoothstep(.05, .2, lv.r));');
    // Lo que se parece al color base toma el elegido, con su sombreado; franjas, números y molduras quedan como venían.
    if (livery === 2) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBase;').replace('#include <map_fragment>', `vec3 lv = texture2D(map, vMapUv).rgb; float lvK = 1. - smoothstep(.16, .3, distance(sqrt(lv), sqrt(uBase)));
diffuseColor.rgb = mix(lv, diffuseColor.rgb * clamp((dot(lv, vec3(.3333)) + .04) / (dot(uBase, vec3(.3333)) + .04), .5, 1.25), lvK);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vFlakeP; uniform float uFlake;
vec3 flakeHash(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) * 2. - 1.; }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
float flakeFade = uFlake * (1. - smoothstep(1.4, 7., vViewPosition.z));
vec3 flakeN = flakeFade > .01 ? flakeHash(floor(vFlakeP * modelScale())) : vec3(0.);`.replace('modelScale()', '1500.'))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float facing = saturate(dot(normal, normalize(vViewPosition)));
normal = normalize(normal + flakeN * .055 * flakeFade);
diffuseColor.rgb *= mix(1., mix(.45, 1.12, facing), .35 + .65 * min(uFlake, 1.));`);
  };
}
/** El cristal conserva reflejos brillantes aunque sea casi transparente. */
function glassShader(m: Mat): void {
  m.customProgramCacheKey = () => 'apex-glass';
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float specLum = max(max(totalSpecular.r, totalSpecular.g), totalSpecular.b);
diffuseColor.a = clamp(max(diffuseColor.a, specLum * 1.4), 0., 1.);
#include <opaque_fragment>`);
  };
}

/** Luz de farola calculada en CPU + marca alfa que excluye al vehículo del desenfoque de movimiento. */
function carLight(m: Mat, lamp: { value: THREE.Vector4 }, opaque: boolean): void {
  const prev = m.onBeforeCompile, key = m.userData.role === 'paint' ? (m.userData.livery && m.map ? `librea${m.userData.livery}` : 'paint') : 'body';
  m.customProgramCacheKey = () => `apex-car-${key}-${opaque}`;
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r); s.uniforms.uLamp = lamp; s.uniforms.uLampColor = G.uLampColor;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uLamp; uniform vec3 uLampColor;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec3 lampL = normalize((viewMatrix * vec4(uLamp.xyz, 0.)).xyz), lampR = reflect(-normalize(vViewPosition), normal); totalEmissiveRadiance += uLampColor * uLamp.w * (diffuseColor.rgb * (1. - metalness * .6) * (.12 + .9 * max(dot(normal, lampL), 0.)) + 2.2 * pow(max(dot(lampR, lampL), 0.), 90.));`)
      .replace('#include <opaque_fragment>', opaque ? '#include <opaque_fragment>\ngl_FragColor.a = .5;' : '#include <opaque_fragment>');
  };
}

/** Instancia visual de un vehículo real, con LOD bajo demanda, ruedas articuladas y personalización. */
export class VehicleVisual {
  readonly group = new THREE.Group();
  readonly manifest: VehicleManifest;
  /** xyz: dirección hacia la farola; w: intensidad. */
  readonly lamp = { value: new THREE.Vector4(0, 1, 0, 0) }; readonly dents = new DentSet();
  private readonly levels = new Map<LodId, Level>();
  private readonly pending = new Set<LodId>();
  private current: Level | null = null;
  private wanted: LodId = 'lod1';
  private build: VehicleBuild | null = null;
  private disposed = false;
  private head = 0; private brake = 0;
  onLevel: (() => void) | null = null;

  /** Archivo 3D; `id` puede ser un segundo ejemplar del mismo modelo. */ readonly model: string;
  constructor(private readonly library: VehicleLibrary, readonly id: string) {
    this.model = modelOf(id);
    this.manifest = library.manifest(id);
    this.group.name = `vehicle:${id}`;
  }
  get activeLod(): LodId | null { return this.current?.lod ?? null; }

  /** Pide un nivel; el anterior sigue visible hasta que el nuevo esté listo (sin parpadeo). */
  async setLod(lod: LodId): Promise<void> {
    this.wanted = lod;
    const ready = this.levels.get(lod);
    if (ready) { this.activate(ready); return; }
    if (this.pending.has(lod)) return;
    this.pending.add(lod);
    try {
      const t = await this.library.acquire(this.model, lod);
      if (this.disposed) { this.library.release(this.model, lod); return; }
      const level = this.instantiate(t.scene, lod);
      this.levels.set(lod, level);
      if (this.wanted === lod || !this.current) this.activate(level);
    } finally { this.pending.delete(lod); }
  }
  private activate(l: Level): void {
    if (this.current === l) return;
    if (this.current) this.group.remove(this.current.root);
    this.current = l;
    this.group.add(l.root);
    if (this.build) this.applyTo(l, this.build);
    this.applyLights(l);
    this.onLevel?.();
  }
  /** Libera los niveles que no se están mostrando. */
  trim(): void {
    for (const [id, l] of this.levels) if (l !== this.current) { this.disposeLevel(l); this.levels.delete(id); }
  }
  private instantiate(scene: THREE.Group, lod: LodId): Level {
    const src = scene.clone(true); src.updateMatrixWorld(true);
    const root = new THREE.Group();
    const mats = new Map<string, Mat[]>();
    const clones = new Map<string, Mat>();
    src.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const orig = o.material as Mat;
      let body = true; for (let q: THREE.Object3D | null = o; q; q = q.parent) if (/^(Wheel|Caliper)_/.test(q.name)) body = false;
      const ck = `${orig.uuid}|${body}`; let m = clones.get(ck);
      if (!m) {
        const role = (orig.userData.role as string | undefined) ?? orig.name.split(':')[0]!;
        m = canon(orig, role, orig.map ? liveryOf(this.manifest) : 0); // el nivel lejano no trae textura
        m.userData = { role };
        this.tune(m, role); if (!role.startsWith('glass')) carLight(m, this.lamp, true);
        if (body && lod !== 'lod3') dentShader(m, this.dents, o.matrixWorld); clones.set(ck, m);
        const list = mats.get(role); if (list) list.push(m); else mats.set(role, [m]);
      }
      o.material = m;
      const role = m.userData.role as string;
      o.castShadow = !role.startsWith('glass') && role !== 'interior' && role !== 'engine' && role !== 'detail';
      if (o.castShadow) o.layers.enable(LAYER.Shadow);
      o.receiveShadow = lod !== 'lod3';
      if (role.startsWith('glass')) o.renderOrder = 5;
    });
    const steer: THREE.Group[] = [], spin: THREE.Group[] = [];
    for (const k of WHEEL_KEYS) {
      const w = this.manifest.wheels[k];
      const st = new THREE.Group(), sp = new THREE.Group();
      st.position.fromArray(w.position);
      st.add(sp); root.add(st); steer.push(st); spin.push(sp);
      for (const [name, parent] of [[`Wheel_${k}`, sp], [`Caliper_${k}`, st]] as const) {
        const node = src.getObjectByName(name);
        if (!node) continue;
        // La cuantización añade traslación/escala al nodo: se conserva y solo se descuenta el pivote.
        node.position.sub(st.position);
        parent.add(node);
      }
    }
    root.add(src);
    return { lod, root, steer, spin, mats };
  }
  private tune(m: Mat, role: string): void {
    m.envMapIntensity = 1;
    if (role === 'paint') { m.userData.livery = m.map ? liveryOf(this.manifest) : 0; m.userData.base = this.manifest.livery; paintShader(m); }
    else if (role === 'glass') { m.roughness = 0.03; m.metalness = 0; m.color.setRGB(0.012, 0.016, 0.018); m.opacity = 0.42; m.depthWrite = false; m.side = THREE.FrontSide; glassShader(m); }
    else if (role === 'glassLight') { m.roughness = 0.02; m.opacity = 0.12; m.depthWrite = false; glassShader(m); }
    else if (role === 'glassRed') { m.roughness = 0.08; m.color.setRGB(0.42, 0.004, 0.006); m.opacity = 0.72; m.depthWrite = false; m.emissive.setRGB(1, 0.02, 0.01); m.emissiveIntensity = 0; glassShader(m); }
    else if (role === 'tire') { m.metalness = 0; m.roughness = 0.86; m.color.multiplyScalar(0.55); }
    else if (role === 'carbon' || role === 'rimCarbon') { m.metalness = 0.1; m.roughness = 0.42; m.color.multiplyScalar(0.6); }
    else if (role === 'lightFront') { m.emissive.setRGB(1, 0.95, 0.88); m.emissiveMap = m.map; m.emissiveIntensity = 0; }
    else if (role === 'lightRear') { m.emissive.setRGB(1, 0.05, 0.02); m.emissiveMap = m.map; m.emissiveIntensity = 0; }
  }
  /** Una muestra mínima de cada material posible, para compilar los shaders antes de necesitarlos. Debe quedar viva: si se libera, se pierden. */
  static swatches(library: VehicleLibrary): THREE.Group {
    const out = new THREE.Group(), geo = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2]] as const) geo.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
    const F = THREE.FrontSide, D = THREE.DoubleSide, list: [string, THREE.Side, 'opaque' | 'mask' | 'blend'][] = [['trim', F, 'opaque'], ['trim', D, 'opaque'], ['trim', D, 'mask'], ['lightFront', D, 'opaque'], ['carbon', F, 'opaque'], ['carbon', D, 'opaque'], ['carbon', D, 'mask'], ['lightFront', D, 'mask'], ['paint', D, 'opaque'], ['glass', F, 'blend'], ['glassLight', D, 'blend']];
    for (const id of ['ccx', 'bmw-m3-gtr', 'porsche-911-rs-72']) for (const lod of ['lod1', 'lod3'] as const) {
      const src = new THREE.Group(), wheel = new THREE.Group(); wheel.name = 'Wheel_FL'; src.add(wheel);
      for (const [role, side, kind] of list) { const m = new THREE.MeshPhysicalMaterial({ side, transparent: kind === 'blend', alphaTest: kind === 'mask' ? 0.5 : 0, clearcoat: role === 'paint' || role === 'carbon' ? 1 : 0 }); m.userData.role = role; if (id !== 'ccx') { if (role !== 'paint' || lod === 'lod3') continue; m.map = WHITE; } src.add(new THREE.Mesh(geo, m)); if (role === 'trim' || role === 'carbon') wheel.add(new THREE.Mesh(geo, m)); }
      const v = new VehicleVisual(library, id); out.add(v.instantiate(src, lod).root);
    }
    return out;
  }
  applyBuild(b: VehicleBuild): void {
    this.build = b;
    if (this.current) this.applyTo(this.current, b);
  }
  private applyTo(l: Level, b: VehicleBuild): void {
    const f = FINISH[b.finish];
    for (const m of l.mats.get('paint') ?? []) {
      m.color.set(b.paint); m.metalness = f.metalness; m.roughness = f.roughness;
      if (m instanceof THREE.MeshPhysicalMaterial) { m.clearcoat = Math.max(1e-4, f.coat * b.clearcoat); /* en 0 cambiaría de shader */ m.clearcoatRoughness = 0.03 + (1 - b.clearcoat) * 0.2; }
      (m.userData.uniforms as { uFlake: { value: number } }).uFlake.value = l.lod === 'lod3' ? 0 : f.flake;
    }
    for (const m of l.mats.get('rim') ?? []) { m.color.set(b.rims); m.metalness = 0.85; m.roughness = 0.28; }
    for (const m of l.mats.get('caliper') ?? []) { m.color.set(b.calipers); m.map = WHITE; m.metalness = 0.2; m.roughness = 0.3; }
  }
  setLights(head: number, brake: number): void {
    if (Math.abs(head - this.head) < 0.01 && Math.abs(brake - this.brake) < 0.01) return;
    this.head = head; this.brake = brake;
    if (this.current) this.applyLights(this.current);
  }
  private applyLights(l: Level): void {
    for (const m of l.mats.get('lightFront') ?? []) m.emissiveIntensity = this.head * 5;
    const tail = this.head * 0.7 + this.brake * 5;
    for (const m of l.mats.get('lightRear') ?? []) m.emissiveIntensity = tail;
    for (const m of l.mats.get('glassRed') ?? []) m.emissiveIntensity = tail * 0.9;
  }
  /** offsetY por rueda respecto a la posición estática (m); steer y spin en radianes. */
  setWheels(offsetY: ArrayLike<number>, steer: ArrayLike<number>, spin: ArrayLike<number>): void {
    const l = this.current;
    if (!l) return;
    for (let i = 0; i < 4; i++) {
      const st = l.steer[i]!;
      st.position.y = this.manifest.wheels[WHEEL_KEYS[i]!].position[1] + offsetY[i]!;
      st.rotation.y = steer[i]!;
      l.spin[i]!.rotation.x = spin[i]!;
    }
  }
  materials(role: string): Mat[] { return this.current?.mats.get(role) ?? []; }
  private disposeLevel(l: Level): void {
    l.root.removeFromParent();
    for (const list of l.mats.values()) for (const m of list) m.dispose(); // texturas y geometría pertenecen a la plantilla
    this.library.release(this.model, l.lod);
  }
  dispose(): void {
    this.disposed = true;
    for (const l of this.levels.values()) this.disposeLevel(l);
    this.levels.clear(); this.current = null;
    this.group.removeFromParent();
  }
}
