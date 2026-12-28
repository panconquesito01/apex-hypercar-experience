import * as THREE from 'three';
import { G } from '../globals';

const HEAD = /* glsl */ `
varying vec4 vD; varying vec4 vT; varying vec2 vM; varying vec3 vW; varying vec3 vWN;
uniform sampler2D uNoise, uDetail, uSigns; uniform float uTime, uNight, uWet, uRain; uniform vec3 uLampColor;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h23(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float lineAA(float d, float w, float fw){ return 1. - smoothstep(w - fw, w + fw, abs(d)); }
float brand(float id, vec2 uv){ return texture2D(uSigns, vec2(mod(id, 2.) * .5 + clamp(uv.x, .01, .99) * .5, (floor(id / 2.) + 1. - clamp(uv.y, .04, .96)) / 16.)).r; }
vec3 gAlb; float gRough, gMetal; vec3 gEmis, gNrm; float gIndoor, gMirror;
`;
const VERT_HEAD = /* glsl */ `
attribute vec4 aData; attribute vec4 aTint; varying vec4 vD; varying vec4 vT; varying vec2 vM; varying vec3 vW; varying vec3 vWN;
`;
/** Inserta un sombreador de superficie en MeshStandardMaterial conservando luces, sombras y entorno. */
function surface(key: string, body: string, params: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...params });
  m.name = key; m.customProgramCacheKey = () => `apex-${key}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: G.uTime, uNight: G.uNight, uWet: G.uWet, uRain: G.uRain, uLampColor: G.uLampColor, uNoise: G.uNoise, uDetail: G.uDetail, uSigns: G.uSigns });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = aData; vT = aTint; vM = uv; vW = position; vWN = normal;').replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\n');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${body}`)
      .replace('#include <color_fragment>', 'gEmis = vec3(0.); gMetal = 0.; gRough = 1.; gIndoor = 0.; gMirror = 0.; gNrm = normalize(vWN); surfaceMain(); diffuseColor.rgb = gAlb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNrm, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = gEmis;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, gAlb * vec3(1., .86, .66) * vD.z * 1.5 + gEmis, gIndoor);\n#include <opaque_fragment>\ngl_FragColor.a = 1. - .34 * gMirror;');
  };
  return m;
}
const WET = /* glsl */ `
void applyWet(float porous, float puddle){
  float w = uWet * (1. - gIndoor); if (w < .005) return;
  gAlb *= mix(1., .52, w * porous); float p = smoothstep(.62 - w * .34, .74 - w * .3, puddle) * smoothstep(.15, .5, w);
  gRough = mix(gRough, mix(gRough * .5, .035, p), w); gMirror = w * mix(.3 * porous, 1., p) * smoothstep(.8, .97, vWN.y);
  vec3 flatN = normalize(vWN); gNrm = normalize(mix(gNrm, flatN, max(p, w * .5)));
  if (uRain > .02 && p > .1) { vec2 q = vW.xz * 3.; vec2 c = floor(q); vec3 r = h23(c); float t = fract(uTime * 1.6 + r.z); vec2 d = fract(q) - .2 - r.xy * .6; float l = length(d); float ring = sin((l - t * .5) * 46.) * exp(-abs(l - t * .5) * 26.) * (1. - t); gNrm = normalize(gNrm + vec3(d.x, 0., d.y) * ring * 1.6 * uRain * p); }
}
void lampLight(float k){ gEmis += gAlb * uLampColor * (vD.z * uNight * k); }
`;
const ROAD = /* glsl */ `${WET}
const float HALF_W[7] = float[7](13.5, 9.5, 6.5, 5., 5.8, 9.5, 4.5);
const float LANES[7] = float[7](3., 2., 1., 1., 1., 2., 1.);
const float LANE_W[7] = float[7](3.7, 3.5, 3.6, 4., 3.8, 3.5, 3.);
const float MEDIAN[7] = float[7](.9, 0., 0., 0., 0., 0., 0.);
void asphalt(vec2 xz){
  vec4 a = texture2D(uNoise, xz / 41.), b = texture2D(uNoise, xz / 5.3), c = texture2D(uNoise, xz / 1.13);
  float dist = length(cameraPosition - vW), nearF = 1. - smoothstep(12., 60., dist);
  float tone = .082 + .05 * a.r + .02 * (b.a - .5); tone *= mix(1., .72 + .56 * c.g, nearF);
  float crack = b.b * smoothstep(.45, .7, a.a); tone *= 1. - .55 * crack * (1. - smoothstep(30., 110., dist));
  gAlb = vec3(1., .985, .96) * tone; gRough = .9 - .12 * a.r + .06 * (c.g - .5);
  vec3 dn = texture2D(uDetail, xz / 1.7).xyz * 2. - 1.; gNrm = normalize(gNrm + vec3(dn.x, 0., dn.y) * .42 * nearF);
}
void surfaceMain(){
  int t = int(vD.x * 255. + .5), c = int(vD.y * 255. + .5); gIndoor = vD.w; vec2 xz = vW.xz; vec4 a = texture2D(uNoise, xz / 41.), b = texture2D(uNoise, xz / 5.3);
  float pud = a.r * .7 + b.a * .4;
  if (t == 0) {
    asphalt(xz); float lat = vM.x, s = vM.y, al = abs(lat), H = HALF_W[c], LN = LANES[c], LW = LANE_W[c], M = MEDIAN[c];
    float fx = max(fwidth(lat), .004), fs = max(fwidth(s), .004), wear = .62 + .38 * smoothstep(.35, .6, b.r + a.a * .3);
    // Roderas: goma acumulada en la trayectoria de las ruedas.
    float lp = mod(al - M, LW) - LW * .5, track = exp(-pow((abs(lp) - .82) * 3.2, 2.)) * step(M, al) * step(al, M + LN * LW);
    gAlb *= 1. - .2 * track; gRough -= .08 * track; gAlb *= mix(1.16, 1., smoothstep(0., .5, H - al));
    float white = 0., yellow = 0., d = vT.r * 32.; bool cross = d < 30.; float inJ = cross ? smoothstep(6.2, 6.6, d) : 1.;
    for (int i = 1; i < int(LN); i++) white = max(white, lineAA(al - M - LW * float(i), .06, fx) * smoothstep(.42 + fs * .1, .4 - fs * .1, fract(s / (c == 0 ? 12. : 9.))));
    float shoulder = M + LN * LW + .14;
    if (c == 0) { white = max(white, lineAA(al - shoulder, .09, fx)); yellow = max(yellow, lineAA(al - M - .12, .07, fx)); }
    else if (c == 1 || c == 5) { yellow = max(lineAA(al - .16, .055, fx), 0.); white = max(white, lineAA(al - shoulder, .05, fx) * .8); }
    else if (c == 2) yellow = lineAA(al, .055, fx) * step(fract(s / 8.), .45);
    else if (c == 3) { white = lineAA(al - (H - .45), .07, fx); yellow = lineAA(al, .06, fx); }
    else if (c == 4) { white = lineAA(al - (H - .5), .06, fx); yellow = lineAA(al - .14, .05, fx); }
    white *= inJ; yellow *= inJ;
    if (cross) {
      float zebra = smoothstep(.5 + fx, .5 - fx, abs(fract(lat / 1.1) * 2. - 1.)) * step(1.1, d) * step(d, 4.1) * step(al, H - .5);
      float inc = vT.g > .5 ? step(0., lat) : step(lat, 0.); white = max(white, max(zebra, lineAA(d - 5.3, .24, fs) * inc * step(al, H - .4)));
    }
    float far = 1. - smoothstep(120., 420., length(cameraPosition - vW));
    gAlb = mix(gAlb, vec3(.6, .6, .58), white * wear * .9 * far); gAlb = mix(gAlb, vec3(.62, .4, .05), yellow * wear * .9 * far); gRough = mix(gRough, .55, max(white, yellow) * .6);
    pud += .22 * smoothstep(1.6, 0., H - al) * step(.5, float(c == 1 || c == 2 || c == 5)) + track * .1; applyWet(1., pud); lampLight(2.6);
  } else if (t == 1) { asphalt(xz); gAlb *= .94; applyWet(1., pud); lampLight(2.6); }
  else if (t == 2) {
    vec2 g = abs(fract(xz / 1.5) - .5); float fw = fwidth(xz.x) + fwidth(xz.y), j = smoothstep(.488 - fw * .3, .497, max(g.x, g.y)) * (1. - smoothstep(.1, .5, fw)); float tile = h21(floor(xz / 1.5));
    gAlb = vec3(.36, .345, .32) * (.78 + .3 * a.r + .12 * tile + .1 * (b.g - .5)) * (1. - .4 * j); gRough = .88; applyWet(.9, pud - .12); lampLight(2.2);
  } else if (t == 3) { float st = texture2D(uNoise, vec2(xz.x + xz.y, vW.y * .2) / 9.).r; gAlb = vec3(.38, .37, .35) * (.62 + .5 * st + .1 * (b.g - .5)); gRough = .9; applyWet(.8, 0.); lampLight(1.8); if (gIndoor > .5) gAlb *= 1.1; }
  else if (t == 4) { vec2 q = vec2(vM.x / 1.2, vM.y / .6); float fw = fwidth(q.x) + fwidth(q.y); vec2 g = abs(fract(q) - .5); float j = smoothstep(.46, .49, max(g.x, g.y)) * (1. - smoothstep(.2, .8, fw)); gAlb = mix(vec3(.5, .49, .45), vec3(.62, .6, .55), h21(floor(q))) * (1. - .35 * j) * (.7 + .4 * a.r); gRough = .35; }
  else if (t == 5) { gAlb = vec3(.55, .57, .58) * (.8 + .3 * b.r); gMetal = .85; gRough = .42; lampLight(1.); }
  else if (t == 7) { gAlb = vec3(.9); gEmis = vec3(1., .84, .6) * 7.; }
  else if (t == 8) { gAlb = vec3(.8, .4, .05); gEmis = vec3(1., .45, .05) * .35 * uNight; gRough = .3; }
  else { asphalt(xz); applyWet(1., pud); lampLight(2.4); }
}`;
const FACADE = /* glsl */ `${WET}
vec3 roomColor(vec2 cell, vec2 f, vec2 size, float lit, vec3 r){
  vec3 V = normalize(vW - cameraPosition), N = normalize(vWN), T = vec3(N.z, 0., -N.x);
  vec3 d = vec3(dot(V, T), V.y, max(-dot(V, N), .04)); vec3 p = vec3(f * size, 0.), dim = vec3(size, 3.6 + 2. * r.z);
  vec3 tt = vec3(((d.x > 0. ? dim.x : 0.) - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ((d.y > 0. ? dim.y : 0.) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), dim.z / d.z);
  float t = min(tt.x, min(tt.y, tt.z)); vec3 h = p + d * t; float depth = h.z / dim.z;
  vec3 wall = mix(vec3(.62, .55, .46), vec3(.5, .56, .6), r.x) * (.7 + .4 * r.y), col;
  if (t == tt.y) col = d.y > 0. ? wall * 1.1 + step(abs(h.x / dim.x - .5), .16) * step(abs(depth - .5), .3) * 1.6 * lit : vec3(.2, .15, .11);
  else { col = wall * (t == tt.z ? .82 : .64); if (t == tt.z) { vec2 q = abs(vec2(h.x / dim.x - .3 - .4 * r.y, h.y / dim.y - .58)); col = mix(col, vec3(.12, .16, .2) + .3 * r, step(max(q.x * 1.2, q.y * 1.6), .17)); } }
  // Muebles: silueta a media profundidad.
  float tf = (dim.z * .55) / d.z; if (tf < t) { vec3 q = p + d * tf; float hh = .28 + .3 * h21(vec2(floor(q.x * 1.7), cell.x + cell.y * 7.)); if (q.y / dim.y < hh) col = vec3(.12, .1, .09) + .12 * r; }
  return col * mix(.05, 1., lit) * (1. - .35 * depth);
}
void surfaceMain(){
  int t = int(vD.x * 255. + .5); float seed = floor(vD.y * 255. + .5), fh = max(vD.w * 10.2, .8); vec3 base = vT.rgb; vec2 uvm = vM; float dist = length(cameraPosition - vW);
  vec4 a = texture2D(uNoise, vec2(uvm.x + seed, vW.y) / 23.), b = texture2D(uNoise, vec2(uvm.x + seed * 3., vW.y) / 4.1);
  float up = smoothstep(.6, .9, vWN.y), grime = .72 + .42 * a.r; gAlb = base * grime; gRough = .86;
  bool wall = (t >= 1 && t <= 5) || t == 8 || t == 9;
  if (t == 10) { float flick = 1. - .25 * step(.985, h21(vec2(floor(uTime * 9.), seed))); gAlb = base * .3; gEmis = base * mix(.7, 3.4, uNight) * flick * (.75 + .25 * step(.12, fract(uvm.x * 1.3))); gRough = .4; return; }
  if (t == 14) { float k = brand(seed, uvm), hum = 1. - .3 * step(.97, h21(vec2(floor(uTime * 11.), seed))); gAlb = mix(vec3(.02), base * .5, k); gEmis = base * k * mix(.8, 5., uNight) * hum + base * .05 * uNight; gRough = .3; return; }
  if (t == 13) { gAlb = vec3(.2); gEmis = base * (4. * smoothstep(.2, 1., sin(uTime * 2.6 + seed)) + .3) * mix(.4, 2., uNight); return; }
  if (t == 7) { vec4 n = texture2D(uNoise, vW.xz / 6.); gAlb = base * (.6 + .7 * n.r + .3 * (n.g - .5)); gRough = .95; applyWet(1., n.r + .1); return; }
  if (t == 12) { float r = fract(uvm.y / .34), k = 1. - smoothstep(30., 110., dist); gAlb *= 1. - .4 * smoothstep(.75, 1., r) * k; gAlb *= .85 + .3 * h21(floor(uvm / vec2(.26, .34))) * k; gRough = .8; applyWet(.7, 0.); lampLight(1.2); return; }
  if (t == 6) { float k = 1. - smoothstep(14., 70., dist), w = sin(uvm.x * 21.); vec3 T = normalize(cross(vec3(0., 1., 0.), gNrm) + 1e-4); gNrm = normalize(gNrm + T * w * .4 * k); gAlb *= .9 + .1 * w * k; float rust = smoothstep(.55, .75, a.r + b.a * .25); gAlb = mix(gAlb, vec3(.23, .1, .045), rust * .7); gMetal = .35 * (1. - rust); gRough = .55 + .3 * rust; lampLight(1.7); applyWet(.6, 0.); return; }
  if (t == 11) { gMetal = .55; gRough = .45 + .3 * a.r; lampLight(1.6); applyWet(.4, 0.); return; }
  if (t == 0 || !wall || up > .5) { gAlb *= .9 + .2 * (b.g - .5); lampLight(1.8); applyWet(.8, 0.); return; }
  // Muro con ventanas.
  float cw = t == 1 ? 1.55 : t == 2 ? 2.5 : t == 3 ? 3.1 : t == 4 ? 3.7 : t == 5 ? 4.2 : t == 8 ? 2.3 : 3.4;
  vec2 q = vec2(uvm.x / cw + seed * .37, uvm.y / fh), cell = floor(q), f = fract(q), fw = fwidth(q); vec3 r = h23(cell + seed * 1.7);
  vec4 w = t == 1 ? vec4(.035, .965, .03, .97) : t == 2 ? vec4(.2, .8, .22, .82) : t == 3 ? vec4(.02, .98, .3, .84) : t == 4 ? vec4(.1, .9, .03, .8) : t == 5 ? vec4(.045, .955, .06, .74) : t == 8 ? vec4(.24, .76, .2, .78) : vec4(.26, .74, .32, .78);
  vec2 e = max(fw, vec2(.004)); vec2 lo = smoothstep(w.xz - e, w.xz + e, f), hi = 1. - smoothstep(w.yw - e, w.yw + e, f); float win = lo.x * lo.y * hi.x * hi.y;
  float cover = (w.y - w.x) * (w.w - w.z), lodf = smoothstep(.35, .9, max(fw.x, fw.y)); win = mix(win, cover, lodf);
  if (t == 9) win *= step(.42, r.x); if (uvm.y < .02) win = 0.;
  // Material del muro.
  if (t == 8) { vec2 bq = vec2(uvm.x / .24, uvm.y / .08); bq.x += .5 * mod(floor(bq.y), 2.); float bf = max(fwidth(bq.x), fwidth(bq.y)), k = 1. - smoothstep(.25, .8, bf); vec2 g = abs(fract(bq) - .5); float m = smoothstep(.4, .47, max(g.x, g.y * .92)) * k; gAlb = mix(gAlb * (.8 + .4 * h21(floor(bq)) * k), vec3(.36, .33, .3) * grime, m * .7); }
  else if (t == 1) { gAlb = base * 1.8 + .06; gMetal = .6; gRough = .35; }
  else { float j = lineAA(f.y - .02, .012, e.y) * (1. - lodf); gAlb *= 1. - .3 * j; gAlb *= .92 + .16 * (b.g - .5); }
  float under = smoothstep(.0, .22, w.z - f.y) * step(w.x, f.x) * step(f.x, w.y); gAlb *= 1. - .18 * under * a.a * (1. - lodf);
  gAlb *= mix(.6, 1., smoothstep(-.5, 5., uvm.y)) ;
  // Vidrio + interior simulado.
  float litP = t == 5 ? .86 : t == 1 || t == 3 ? .36 : .42; float floorBias = h21(vec2(cell.y, seed)) * .5; float lit = step(1. - litP, fract(r.y + floorBias)) * uNight;
  if (t == 5) lit = max(lit, .25);
  vec3 tone = mix(vec3(1., .69, .38), vec3(.82, .92, 1.), step(t == 1 || t == 3 ? .45 : .86, r.z)); vec3 room;
  if (dist < 230. && lodf < .5) { room = roomColor(cell, f, vec2(cw, fh), lit, r) * tone; float cur = step(.45, r.x) * (t == 5 || t == 1 ? 0. : 1.), cx = abs(f.x - .5) / (.5 - w.x); room = mix(room, mix(vec3(.5, .46, .4), base, .3) * mix(.12, .85, lit) * tone * (.8 + .2 * sin(f.x * cw * 34.)), cur * step(1. - .75 * r.y, cx)); if (r.z < .22 && t != 5) room = mix(room, vec3(.55, .53, .5) * mix(.14, .8, lit) * tone * (.75 + .25 * step(.5, fract(f.y * fh * 9.))), step(1. - r.x, f.y)); }
  else room = tone * mix(.035, .42, lit);
  if (t == 5) { float s2 = smoothstep(.79, .8, f.y) * (1. - smoothstep(.97, .98, f.y)), id = floor(h21(vec2(floor(q.x / 2.), seed)) * 31.99); vec3 sc = mix(vec3(1., .93, .82), h23(vec2(id, seed)), .55); gAlb = mix(gAlb, mix(vec3(.035), sc * .22, step(.5, h21(vec2(id, 3.)))), s2); float txt = brand(id, vec2(fract(q.x / 2.) * 1.5 - .25, (f.y - .8) / .17)) * step(.17, fract(q.x / 2.)) * step(fract(q.x / 2.), .83); gEmis += sc * txt * mix(.5, 2.8, uNight) * s2;
    float kd = h21(vec2(id, seed + 7.)), un = q.x * .5, ux = fract(un); vec3 warm = mix(vec3(1., .8, .56), vec3(.86, .94, 1.), step(.7, h21(vec2(id, seed + 11.)))), acc = mix(vec3(.6, .5, .4), h23(vec2(id, seed + 5.)), .5); float lv = mix(.1, .62, lit) * (.6 + .4 * h21(vec2(id, 21.)));
    room = warm * lv * (.35 + .65 * smoothstep(0., .74, f.y)) * (.75 + .25 * smoothstep(0., .3, .5 - abs(ux - .5)));
    if (kd < .3) { vec2 sh = vec2(q.x * 7., f.y * 6.); vec2 cid = floor(vec2(sh.x + h21(vec2(floor(sh.y), id)) * .7, sh.y)); float hgt = .35 + .5 * h21(cid + seed), s1 = step(f.y, .5) * step(fract(sh.y), hgt) * step(fract(sh.x + h21(vec2(floor(sh.y), id)) * .7), .8), plank = step(f.y, .52) * step(.93, fract(sh.y)); room = mix(room, room * mix(vec3(.55), acc * 1.5, h21(cid + 3.) * .7), s1); room *= 1. - .65 * plank; }
    else if (kd < .56) { float n = 4., cxm = fract(ux * n) - .5, on = step(.3, h21(vec2(floor(ux * n), id))); float body = step(abs(cxm), .1 + .07 * smoothstep(.1, .3, f.y) - .06 * smoothstep(.36, .42, f.y)) * step(f.y, .47) * step(.09, f.y) + step(length(vec2(cxm * 1.05, (f.y - .53) * 2.1)), .09); room = mix(room, acc * lv * .5, min(body, 1.) * on * .9); room += warm * lv * .5 * smoothstep(.34, 0., abs(cxm)) * smoothstep(.3, .74, f.y) * on; }
    else if (kd < .82) { float px = fract(ux * 5.) - .5; float lampS = step(length(vec2(px * .9, (f.y - .6) * 2.6)), .075), cord = step(abs(px), .008) * step(.62, f.y); room = mix(room, room * .3, step(f.y, .27) * step(.2, f.y) + step(abs(px), .03) * step(f.y, .2)); room *= 1. - .6 * cord; room += warm * lampS * mix(.4, 2.4, lit); }
    else { float sl = fract(uvm.y * 9.); room = vec3(.34, .35, .36) * mix(.35, .16, uNight) * (.6 + .4 * sl); } }
  vec3 V = normalize(cameraPosition - vW); float fr = pow(1. - max(dot(V, normalize(vWN)), 0.), 4.);
  gEmis += room * win * (1. - fr) * mix(.8, 1.5, uNight);
  gNrm = normalize(gNrm + (h23(cell + 9.) - .5) * vec3(.022, .012, .022) * win * (1. - lodf));
  if (t == 1) { gAlb = mix(gAlb, vec3(.3, .36, .4) * (.6 + base * 2.4), win); gMetal = mix(gMetal, .92, win); gRough = mix(gRough, .07, win); }
  else { gAlb = mix(gAlb, vec3(.02), win); gRough = mix(gRough, .05, win); }
  lampLight(2.); if (win < .5) applyWet(.5, 0.);
}`;
const TERRAIN = /* glsl */ `${WET}
void surfaceMain(){
  vec2 xz = vW.xz; float dist = length(cameraPosition - vW), k = 1. - smoothstep(25., 120., dist); vec4 a = texture2D(uNoise, xz / 67.), b = texture2D(uNoise, xz / 7.7), c = texture2D(uNoise, xz / 1.9);
  float rock = smoothstep(.25, .6, vD.y + (b.r - .5) * .5), sand = smoothstep(.2, .7, vD.w + (b.r - .5) * .3), pave = smoothstep(.35, .65, vT.r + (b.a - .5) * .25);
  float lawn = smoothstep(.47, .5, texture2D(uNoise, xz / 210.).r + (b.r - .5) * .03); pave *= mix(1., 1. - lawn, step(.5, vT.r)); float dry = clamp(vD.x + (a.r - .5) * .8, 0., 1.); vec3 grass = mix(vec3(.055, .085, .028), vec3(.19, .165, .075), dry) * (.7 + .5 * b.r) * mix(1., .6 + .8 * c.g, k);
  vec3 dirt = vec3(.19, .14, .095) * (.7 + .5 * b.r); grass = mix(grass, dirt, smoothstep(.5, 1., b.a * .8 + a.a * .25 + (c.g - .5) * .5 * k) * .5);
  vec4 r1 = texture2D(uNoise, vec2(xz.x + xz.y, vW.y * 2.1) / 19.), r2 = texture2D(uNoise, vec2(xz.x - xz.y, vW.y * 1.4) / 4.3); vec3 rk = mix(vec3(.2, .185, .17), vec3(.36, .32, .27), r1.r) * (.55 + .7 * r2.r) * (1. - .5 * r2.b);
  gAlb = mix(grass, rk, rock); gAlb = mix(gAlb, vec3(.52, .44, .32) * (.85 + .25 * c.g * k + .1 * b.r), sand);
  vec2 g = abs(fract(xz / 3.) - .5); float j = smoothstep(.485, .495, max(g.x, g.y)) * k; gAlb = mix(gAlb, vec3(.27, .262, .25) * (.7 + .45 * a.r + .15 * b.r) * (1. - .35 * j), pave);
  gRough = mix(.96, .85, max(rock, pave)); vec3 n1 = texture2D(uDetail, xz / 9.).xyz * 2. - 1., n2 = texture2D(uDetail, xz / 2.6).xyz * 2. - 1.;
  gNrm = normalize(gNrm + vec3(n1.x + n2.x, 0., n1.y + n2.y) * mix(.3, .75, rock) * (1. - pave * .75) * (.25 + .75 * k)); applyWet(.7, mix(0., a.r * .7 + b.a * .4, pave)); lampLight(2.2);
}`;
const FAR = /* glsl */ `
void surfaceMain(){
  int t = int(vD.x * 255. + .5); gAlb = vT.rgb; gRough = .92; float seed = floor(vD.y * 255. + .5);
  if (t == 1 && abs(vWN.y) < .5) { vec2 q = vec2(vM.x / 2.6 + seed, vM.y / 3.6), fw = fwidth(q), c = floor(q), f = fract(q); float lf = smoothstep(.3, .9, max(fw.x, fw.y)), w = mix(step(.18, f.x) * step(f.x, .82) * step(.25, f.y) * step(f.y, .82), .37, lf); float l = mix(step(.6, h21(c + seed)), .4, lf); gAlb = mix(gAlb * .85, vec3(.1, .12, .14), w * .75); gRough = mix(.9, .25, w); vec3 tone = mix(vec3(1., .7, .4), vec3(.8, .9, 1.), step(.7, h21(vec2(seed, c.y)))); gEmis = tone * w * l * uNight * .5; }
  else if (t == 2 && abs(vWN.y) < .5) gEmis = vec3(1., .7, .4) * uNight * .12 * step(.5, h21(floor(vM / 4.)));
  else if (t == 3) gEmis = uLampColor * uNight * .075;
  gAlb *= mix(1., .7, uWet);
}`;
export interface WorldMaterials { road: THREE.MeshStandardMaterial; facade: THREE.MeshStandardMaterial; terrain: THREE.MeshStandardMaterial; far: THREE.MeshStandardMaterial }
export function createWorldMaterials(): WorldMaterials {
  return {
    road: surface('road', ROAD, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), facade: surface('facade', FACADE),
    terrain: surface('terrain', TERRAIN), far: surface('far', FAR),
  };
}
