import * as THREE from 'three';
/** Uniforms compartidos por referencia entre todos los materiales del mundo. */
export const G = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uSignalTime: { value: 0 },
  uLampColor: { value: new THREE.Color(2.3, 1.55, 0.9) }, uNoise: { value: null as THREE.Texture | null }, uSigns: { value: null as THREE.Texture | null }, uStreet: { value: null as THREE.Texture | null }, uDetail: { value: null as THREE.Texture | null }, uGround: { value: null as THREE.Texture | null }, uGroundN: { value: null as THREE.Texture | null },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uWind: { value: 0.3 }, uSunCol: { value: new THREE.Color(0, 0, 0) },
};
/** Capas: 0 cámara principal, 1 emisores de sombra, 2 excluido de sondas. */
export const LAYER = { Main: 0, Shadow: 1 } as const;
