import { readFileSync } from 'node:fs';
import { PhysicsWorld, initPhysics } from '@/physics/PhysicsWorld';
import { VehicleBody, type VehicleShape } from '@/physics/VehicleBody';
import { DRIVE } from '@/vehicles/config/specs';
import { RoadNetwork, Surface, type GroundHit } from '@/world/roads/RoadNetwork';
import { unpackTerrain } from '@/world/terrainCodec';
import type { WorldData } from '@/world/types';
import type { VehicleManifest } from '@/assets/loaders/VehicleLibrary';
import { shapeOf } from '@/vehicles/shape';
export const DT = 1 / 120;
export const manifests = (): VehicleManifest[] => JSON.parse(readFileSync('public/assets/vehicles/index.json', 'utf8')) as VehicleManifest[];
export const flat = (kind = Surface.Asphalt, height: (x: number, z: number) => number = () => 0): RoadNetwork => ({ ground: (x: number, z: number, _y: number, o: GroundHit) => { o.y = height(x, z); o.nx = 0; o.ny = 1; o.nz = 0; o.kind = kind; return o; } }) as unknown as RoadNetwork;
export function loadNet(): RoadNetwork { const w = JSON.parse(readFileSync('public/assets/world/world.json', 'utf8')) as WorldData, b = readFileSync('public/assets/world/terrain.bin'), q = unpackTerrain(b, w.cols, w.rows); return new RoadNetwork(w, Float32Array.from(q, (v) => v * w.heightScale + w.heightBase)); }
export async function car(id: string, net: RoadNetwork = flat()): Promise<{ v: VehicleBody; w: PhysicsWorld; run(s: number, each?: (t: number) => boolean | void): number }> {
  await initPhysics(); const w = new PhysicsWorld(DT), shape: VehicleShape = shapeOf(manifests().find((m) => m.id === id)!), v = new VehicleBody(w, net, shape, DRIVE.get(id)!); v.teleport(0, 0, 0, 0);
  return { v, w, run: (s, each) => { let t = 0; for (; t < s; t += DT) { v.update(DT); w.step(); v.read(); if (each?.(t) === true) break; } return t; } };
}
