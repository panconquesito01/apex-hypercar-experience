import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';

export type WheelKey = 'FL' | 'FR' | 'RL' | 'RR';
export const WHEEL_KEYS: readonly WheelKey[] = ['FL', 'FR', 'RL', 'RR'];
export type LodId = 'lod0' | 'lod1' | 'lod2' | 'lod3';

/** Manifiesto generado por tools/asset-optimizer. */
export interface VehicleManifest {
  id: string;
  sourceFile: string;
  sourceTriangles: number;
  sourceDrawCalls: number;
  license: { author?: string; license?: string; source?: string; title?: string } | null;
  dimensions: { length: number; width: number; height: number; wheelbase: number; trackFront: number; trackRear: number; boundsMin: number[]; boundsMax: number[] };
  wheels: Record<WheelKey, { position: [number, number, number]; radius: number; width: number }>;
  estimatedCenterOfMassHeight: number;
  cockpitCamera: [number, number, number];
  lights: { head: [number, number, number][]; tail: [number, number, number][] };
  components: Record<string, number>;
  lods: { id: LodId; bytes: number; triangles: number; drawCalls: number; maxErrorMeters: number }[];
}

export interface VehicleTemplate { id: string; lod: LodId; scene: THREE.Group; gpuBytes: number }
interface Entry { promise: Promise<VehicleTemplate>; template: VehicleTemplate | null; refs: number; lastUsed: number }

/** Carga bajo demanda con conteo de referencias y expulsión LRU de plantillas GLB. */
export class VehicleLibrary {
  readonly manifests = new Map<string, VehicleManifest>();
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly entries = new Map<string, Entry>();
  constructor(private readonly base: string, private readonly maxIdle = 6) {}

  async loadIndex(): Promise<void> {
    const res = await fetch(`${this.base}assets/vehicles/index.json`);
    if (!res.ok) throw new Error(`Faltan los vehículos optimizados (HTTP ${res.status}). Ejecuta: npm run assets:optimize`);
    for (const m of (await res.json()) as VehicleManifest[]) this.manifests.set(m.id, m);
  }
  manifest(id: string): VehicleManifest {
    const m = this.manifests.get(id);
    if (!m) throw new Error(`Vehículo desconocido: ${id}`);
    return m;
  }
  acquire(id: string, lod: LodId): Promise<VehicleTemplate> {
    const key = `${id}/${lod}`;
    let e = this.entries.get(key);
    if (!e) {
      const created: Entry = { refs: 0, lastUsed: 0, template: null, promise: this.load(id, lod) };
      created.promise.then((t) => { created.template = t; }, () => this.entries.delete(key));
      this.entries.set(key, (e = created));
    }
    e.refs++;
    e.lastUsed = performance.now();
    return e.promise;
  }
  release(id: string, lod: LodId): void {
    const e = this.entries.get(`${id}/${lod}`);
    if (e && e.refs > 0) { e.refs--; e.lastUsed = performance.now(); }
    this.evict();
  }
  private evict(): void {
    const idle = [...this.entries].filter(([, e]) => e.refs === 0 && e.template).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    while (idle.length > this.maxIdle) {
      const [key, e] = idle.shift()!;
      disposeTree(e.template!.scene);
      this.entries.delete(key);
    }
  }
  private async load(id: string, lod: LodId): Promise<VehicleTemplate> {
    const gltf = await this.loader.loadAsync(`${this.base}assets/vehicles/${id}/${lod}.glb`);
    let gpuBytes = 0;
    const seen = new Set<THREE.Texture>();
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const a of Object.values(o.geometry.attributes)) gpuBytes += (a as THREE.BufferAttribute).array.byteLength / 1;
      gpuBytes += o.geometry.index?.array.byteLength ?? 0;
      for (const v of Object.values(o.material as object)) if (v instanceof THREE.Texture && !seen.has(v)) { seen.add(v); v.anisotropy = 8; const i = v.image as { width: number; height: number }; gpuBytes += (i.width * i.height * 16) / 3; }
    });
    return { id, lod, scene: gltf.scene, gpuBytes };
  }
  get residentBytes(): number { let n = 0; for (const e of this.entries.values()) n += e.template?.gpuBytes ?? 0; return n; }
  get residentCount(): number { return this.entries.size; }
  dispose(): void { for (const e of this.entries.values()) if (e.template) disposeTree(e.template.scene); this.entries.clear(); }
}

export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const v of Object.values(m as object)) if (v instanceof THREE.Texture) v.dispose();
      (m as THREE.Material).dispose();
    }
  });
}
