import { WHEEL_KEYS, type VehicleManifest } from '@/assets/loaders/VehicleLibrary';
import type { VehicleShape } from '@/physics/VehicleBody';
export function shapeOf(m: VehicleManifest): VehicleShape { const d = m.dimensions; return { wheels: WHEEL_KEYS.map((k) => { const w = m.wheels[k]; return { x: w.position[0], y: w.position[1], z: w.position[2], radius: w.radius }; }), half: { x: Math.min(d.width / 2, 1.02), y: d.height / 2, z: d.length / 2 }, centerZ: (d.boundsMin[2]! + d.boundsMax[2]!) / 2, wheelbase: d.wheelbase, track: (d.trackFront + d.trackRear) / 2 }; }
