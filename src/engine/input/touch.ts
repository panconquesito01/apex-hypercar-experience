import { clamp } from '@/shared/random';
/** Lo que piden los dedos en este fotograma. Lo escribe la capa táctil del HUD y lo lee `Input`. `steer`: -1 izquierda, 1 derecha. */
export const touchInput = { active: false, throttle: false, brake: false, handbrake: false, nitro: false, left: false, right: false, steer: 0 };
export function releaseTouch(): void { touchInput.throttle = touchInput.brake = touchInput.handbrake = touchInput.nitro = touchInput.left = touchInput.right = false; touchInput.steer = 0; }
/** Recorrido del dedo (-1..1 del ancho útil) → giro: fino al centro y completo antes de llegar al borde. */
export const slideSteer = (x: number, sensitivity: number): number => { const v = clamp(Math.abs(x) * sensitivity * 1.15 - 0.03, 0, 1); return v === 0 ? 0 : Math.sign(x) * Math.pow(v, 1.35); };
/**
 * Giro según cuánto se rota el teléfono como un volante, en cualquiera de las dos posiciones horizontales.
 * `beta` y `gamma` vienen de DeviceOrientationEvent; `screen` es el ángulo de la pantalla (90 o 270 en horizontal).
 */
export function tiltSteer(beta: number, gamma: number, screen: number, sensitivity: number): number {
  const r = Math.PI / 180, x = -Math.cos(beta * r) * Math.sin(gamma * r), y = Math.sin(beta * r), s = Math.sin(screen * r), c = Math.cos(screen * r); // «arriba» del mundo visto desde el teléfono
  const deg = Math.atan2(-(x * c - y * s), Math.max(0.2, x * s + y * c)) / r, v = clamp((Math.abs(deg) - 1.5) / (26 / sensitivity), 0, 1);
  return v === 0 ? 0 : Math.sign(deg) * Math.pow(v, 1.25);
}
