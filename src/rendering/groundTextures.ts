import * as THREE from 'three';

const N = 1024;
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Alturas teselables: R césped, G roca, B grava, A hojarasca. */
const HEIGHT = /* glsl */ `
precision highp float; varying vec2 vUv;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ return vec2(h2(p), h2(p + 71.7)); }
float vn(vec2 p, vec2 per){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = mod(i, per), b = mod(i + 1., per); return mix(mix(h2(a), h2(vec2(b.x, a.y)), f.x), mix(h2(vec2(a.x, b.y)), h2(b), f.x), f.y); }
float fbm(vec2 u, float p){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a * vn(u * p + float(i) * 0., vec2(p)); p *= 2.; a *= .5; } return s; }
float ridge(vec2 u, float p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * (1. - abs(vn(u * p, vec2(p)) * 2. - 1.)); p *= 2.; a *= .5; } return s; }
vec3 voro(vec2 p, float per){ vec2 c = floor(p), f = fract(p); float d1 = 9., d2 = 9., id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), k = mod(c + g, per), r = g + h22(k) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = h2(k + 9.); } else d2 = min(d2, d); } return vec3(sqrt(d1), sqrt(d2), id); }
void main(){
  vec2 u = vUv, w = vec2(vn(u * 8., vec2(8.)), vn(u * 8. + 3., vec2(8.))) - .5, w2 = vec2(fbm(u + .0, 6.), fbm(u.yx, 7.)) - .5;
  // Briznas: trazos finos deformados en dos direcciones, agrupados en matas.
  float g1 = vn(vec2(u.x * 150. + w.y * 5., u.y * 30. + w.x * 2.), vec2(150., 30.)), g2 = vn(vec2(u.x * 27. + w.x * 2., u.y * 134. + w.y * 5.), vec2(27., 134.)), g3 = vn(vec2(u.x * 220. + w.x * 8., u.y * 48. + w.y * 3.), vec2(220., 48.));
  float tuft = fbm(u, 14.); float grass = clamp(max(g1, g2) * .55 + g3 * .3 + (tuft - .5) * .9 + .06, 0., 1.);
  // Roca: bloques fracturados con vetas y desgaste.
  vec2 q = u + w2 * .16; vec3 v1 = voro(q * 7., 7.), v2 = voro((u + w2 * .1) * 19., 19.); float blocks = v1.z * .5 + v2.z * .22, crack = smoothstep(.0, .13, v1.y - v1.x) * mix(.72, 1., smoothstep(.0, .16, v2.y - v2.x));
  float rock = clamp((blocks + ridge(u + w2 * .08, 6.) * .55 + (fbm(u, 24.) - .5) * .5 - .12) * mix(.35, 1., crack), 0., 1.);
  vec3 p1 = voro(u * 46., 46.), p2 = voro(u * 97., 97.); float gravel = max((1. - p1.x * 1.5) * (.55 + .45 * p1.z), (1. - p2.x * 1.6) * .62 * (.5 + .5 * p2.z));
  // Hojarasca: hojas chicas, rotas y agrupadas; nunca círculos.
  vec3 l = voro(u * 74., 74.); float litter = smoothstep(.5, .3, l.x + (fbm(u, 60.) - .5) * 1.1) * step(.5, l.z) * (.35 + .65 * l.z) * smoothstep(.42, .62, fbm(u, 9.));
  gl_FragColor = vec4(grass, rock, clamp(gravel, 0., 1.), litter);
}`;
/** RG normal de roca, BA normal de césped. */
const NORMAL = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D t;
void main(){ float e = 1. / ${N}.; vec4 l = texture2D(t, vUv - vec2(e, 0.)), r = texture2D(t, vUv + vec2(e, 0.)), d = texture2D(t, vUv - vec2(0., e)), u = texture2D(t, vUv + vec2(0., e)); vec2 k = vec2(l.g - r.g, d.g - u.g) * 7., s = vec2(l.r - r.r, d.r - u.r) * 3.; gl_FragColor = vec4(k / sqrt(1. + dot(k, k)), s / sqrt(1. + dot(s, s))) * .5 + .5; }`;
export interface GroundTextures { height: THREE.Texture; normal: THREE.Texture; dispose(): void }
/** Se dibujan una sola vez en la GPU al arrancar: sin archivos ni descargas. */
export function createGroundTextures(renderer: THREE.WebGLRenderer, anisotropy: number): GroundTextures {
  const rt = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy });
  const a = rt(), b = rt(), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), old = renderer.getRenderTarget();
  const m1 = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEIGHT, depthTest: false, blending: THREE.NoBlending }), m2 = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: NORMAL, depthTest: false, blending: THREE.NoBlending, uniforms: { t: { value: a.texture } } });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m1); q.frustumCulled = false; scene.add(q);
  renderer.setRenderTarget(a); renderer.render(scene, cam); q.material = m2; renderer.setRenderTarget(b); renderer.render(scene, cam); renderer.setRenderTarget(old);
  q.geometry.dispose(); m1.dispose(); m2.dispose(); return { height: a.texture, normal: b.texture, dispose: () => { a.dispose(); b.dispose(); } };
}
