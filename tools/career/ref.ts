import { DRIVE, VEHICLES, matchBuild, performanceOf, tuned, type DriveSpec } from '@/vehicles/config/specs';
/** Auto de referencia de un nivel: el más parecido del catálogo, preparado lo justo. */
export function refCar(pi: number): DriveSpec { const v = [...VEHICLES].filter((q) => q.performance <= pi + 5).sort((a, b) => Math.abs(a.performance - pi) - Math.abs(b.performance - pi))[0]!, s = tuned(DRIVE.get(v.id)!, matchBuild(v.id, pi)); void performanceOf; return s; }
