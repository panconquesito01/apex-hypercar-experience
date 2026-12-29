import * as THREE from 'three';
import { G } from '@/rendering/globals';
import { SEA_LEVEL, type WorldData } from './types';
/** Mar: plano único con oleaje en normales, fresnel del entorno y espuma por profundidad del terreno. */
export function createWater(world: WorldData, heights: Float32Array): { mesh: THREE.Mesh; dispose(): void } {
  const W = Math.ceil(world.cols / 2), H = Math.ceil(world.rows / 2), d = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) d[j * W + i] = Math.max(0, Math.min(255, (SEA_LEVEL - heights[Math.min(j * 2, world.rows - 1) * world.cols + Math.min(i * 2, world.cols - 1)]!) * 12 + 60));
  const depth = new THREE.DataTexture(d, W, H, THREE.RedFormat); depth.unpackAlignment = 1; depth.minFilter = depth.magFilter = THREE.LinearFilter; depth.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ color: 0x04141c, roughness: 0.07, metalness: 0 }); m.name = 'agua'; m.customProgramCacheKey = () => 'apex-water';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: G.uTime, uDetail: G.uDetail, uNoise: G.uNoise, uWind: G.uWind, uDepth: { value: depth }, uRect: { value: new THREE.Vector4(world.minX, world.minZ, 1 / ((world.cols - 1) * world.cell), 1 / ((world.rows - 1) * world.cell)) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uTime, uWind; uniform sampler2D uDetail, uNoise, uDepth; uniform vec4 uRect; float dep, foam;')
      .replace('#include <color_fragment>', `vec2 dq = (vW.xz - uRect.xy) * uRect.zw; dep = dq.x < 0. || dq.x > 1. || dq.y > 1. ? 1. : texture2D(uDepth, dq).r; dep = max(0., dep * 255. - 60.) / 12.; float sw = sin(uTime * .55 + dep * 1.7 + texture2D(uNoise, vW.xz / 90.).r * 6.); foam = step(dep, 2.4) * smoothstep(.55, .95, sw * .35 + (1. - dep / 1.7)) * smoothstep(.42, .62, texture2D(uNoise, vW.xz / 9. + uTime * .01).a + (1. - dep / 2.) * .3); diffuseColor.rgb = mix(vec3(.03, .14, .15), diffuseColor.rgb, smoothstep(0., 7., dep)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62), foam);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= mix(vec3(1.), vec3(.3, .42, .52), smoothstep(120., 900., length(vViewPosition)));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness + .1 * smoothstep(200., 1500., length(vViewPosition)), .8, foam);')
      .replace('#include <normal_fragment_maps>', `vec2 q = vW.xz; float fd = 1. / (1. + length(vViewPosition) * .004); vec3 a = texture2D(uDetail, q / 61. + uTime * vec2(.006, .004)).xyz + texture2D(uDetail, q / 23. - uTime * vec2(.011, .007)).xyz + texture2D(uDetail, q / 7.3 + uTime * vec2(.02, -.026)).xyz * .6 - vec3(1.3); float w1 = sin(dot(q, vec2(.11, .19)) + uTime * .9) * .05 + sin(dot(q, vec2(-.17, .23)) + uTime * 1.2) * .035; w1 *= 1. - smoothstep(60., 420., length(vViewPosition)); vec3 wn = normalize(vec3((a.x * .55 + w1) * (.35 + uWind) * fd, 1., (a.y * .55 + w1) * (.35 + uWind) * fd)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`);
  };
  const g = new THREE.PlaneGeometry(26000, 26000, 1, 1); g.rotateX(-Math.PI / 2); const mesh = new THREE.Mesh(g, m); mesh.position.set(world.minX + (world.cols * world.cell) / 2, SEA_LEVEL, 0); mesh.receiveShadow = true; mesh.renderOrder = 4; mesh.name = 'mar';
  return { mesh, dispose: () => { g.dispose(); m.dispose(); depth.dispose(); mesh.removeFromParent(); } };
}
