/** Visor de desarrollo: coloca la cámara en puntos del mundo para inspección y medición. */
import { RenderEngine } from '@/rendering/core/RenderEngine';
import { G } from '@/rendering/globals';
import { createWorldMaterials } from '@/rendering/materials/worldMaterials';
import { createNoiseTextures, createSignAtlas } from '@/rendering/textures';
import { VisibilityManager } from '@/rendering/visibility/VisibilityManager';
import { loadWorld } from '@/world/loadWorld';
import { RoadNetwork, newPoint } from '@/world/roads/RoadNetwork';
import { WorldStreamer } from '@/world/streaming/WorldStreamer';
import { createWater } from '@/world/water';
import { Weather } from '@/world/weather/Weather';
import type { WeatherKind } from '@/shared/contracts';

const canvas = document.getElementById('c') as HTMLCanvasElement, eng = new RenderEngine(canvas), t0 = performance.now();
const { world, heights } = await loadWorld('/'), net = new RoadNetwork(world, heights), tex = createNoiseTextures(8); G.uNoise.value = tex.noise; G.uDetail.value = tex.detail; G.uSigns.value = createSignAtlas();
const st = new WorldStreamer(world, createWorldMaterials(), eng.renderer), water = createWater(world, heights); await st.init('/', () => undefined); eng.scene.add(st.group, water.mesh);
const vis = new VisibilityManager(st, world.lots), weather = new Weather(); weather.auto = false;
eng.configure({ preset: 'medium', renderScale: 1, dynamicResolution: false, maxFps: 0, antialias: 'msaa2', shadows: 2, reflections: 1, drawDistance: 1600, traffic: 1, vegetation: 1, particles: 1, motionBlur: 0, bloom: 0.5, ambientOcclusion: true, volumetrics: true, vehicleDetail: 1, anisotropy: 8 });
let hour = 16.5, last = performance.now(); const p = newPoint(), cam = eng.camera; let dist = 1600; const ms: number[] = [];
const api = {
  ready: false, loadMs: performance.now() - t0, eng, st, vis, weather, net,
  setHour(h: number) { hour = h; eng.sky.invalidate(); }, setWeather(k: WeatherKind) { weather.set(k, true); eng.sky.invalidate(); }, draw(d: number) { dist = d; },
  road(edge: number, s: number, h = 1.6, lat = 3, yaw = 0, pitch = -0.02) { net.pointAt(edge, s, p); cam.position.set(p.x - p.tz * lat, p.y + h, p.z + p.tx * lat); const a = Math.atan2(p.tx, p.tz) + yaw; cam.lookAt(cam.position.x + Math.sin(a), cam.position.y + pitch, cam.position.z + Math.cos(a)); },
  at(x: number, y: number, z: number, tx: number, ty: number, tz: number) { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); },
  find(name: string) { return net.edges.findIndex((e) => e.name === name); }, edges: (name: string) => net.edges.filter((e) => e.name === name).map((e) => [e.id, e.length]),
  async settle() { for (let i = 0; i < 400; i++) { await new Promise((r) => requestAnimationFrame(r)); if (i > 20 && st.idle) break; } for (let i = 0; i < 12; i++) await new Promise((r) => requestAnimationFrame(r)); return this.info(); },
  info() { const s = ms.slice(-60).sort((a, b) => a - b); return { ...eng.stats, frame: s[s.length >> 1], stream: { ...st.stats }, vis: { ...vis.stats }, adapter: eng.adapter, progs: eng.renderer.info.programs?.length }; },
};
(window as unknown as { __w: typeof api }).__w = api; api.road(world.spawn.edge, world.spawn.s, 2.2);
const loop = (now: number): void => {
  const dt = Math.min(0.05, (now - last) / 1000); ms.push(now - last); if (ms.length > 300) ms.shift(); last = now; weather.update(dt); G.uTime.value += dt; G.uSignalTime.value += dt; G.uWet.value = weather.wetness; G.uRain.value = weather.state.rain; G.uWind.value = weather.state.wind;
  cam.updateMatrixWorld(); eng.sky.update(hour, weather.state.cloud, weather.state.haze, weather.wetness, now / 1000, 0); st.update(cam.position.x, cam.position.z, 0, 0, now / 1000); vis.update(cam, dist); st.flushPools();
  eng.render({ exposure: eng.sky.exposure, sunDir: eng.sky.lightDir, sunColor: eng.sky.sunColor, sunIntensity: eng.sky.sunIntensity, fogDensity: weather.state.fog, fogHeight: weather.state.fogHeight, night: G.uNight.value, skyLut: eng.sky.lut.texture, saturation: weather.state.saturation, warmth: weather.state.warmth, speed: 0, wet: weather.wetness, focus: 10, flash: 0, dt });
  requestAnimationFrame(loop);
}; requestAnimationFrame(loop); api.ready = true;
