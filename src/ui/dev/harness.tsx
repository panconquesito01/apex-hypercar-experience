/** Banco de pruebas: ?screen=driving&race=circuit&chase=3&count=2&map=1&diag=1&toast=1&scale=1.2&contrast=1&calm=1&error=1 */
import type { GpsTurn, DistrictId, RaceKind, Screen } from '@/shared/contracts';
import { useNet } from '@/net/Online';
import { mountUi } from '../index';
import { bindGameApi, diagnostics, hudFrame, toast, useUi } from '../store';
import { calls, events, mockApi, profile, race, rivals, settings, vehicles, world } from './mock';

const q = new URLSearchParams(location.search), screen = (q.get('screen') ?? 'menu') as Screen, map = world(), s = settings();
s.gameplay.hudScale = Number(q.get('scale') ?? 1); s.gameplay.highContrast = q.has('contrast'); s.gameplay.reducedMotion = q.has('calm');
bindGameApi(mockApi());
useUi.setState({
  screen, settings: s, profile: q.has('new') ? { ...profile(), owned: ['ccx'], vehicle: 'ccx', stats: { ...profile().stats, playTime: 0, distance: 0 } } : profile(), vehicles, events, rivals, map, mapOpen: q.has('map'), diagnosticsOpen: q.has('diag'), previewVehicle: q.get('car'),
  loading: { progress: Number(q.get('p') ?? 0.68), label: 'Preparando el Centro', error: q.has('error') ? 'La tarjeta gráfica no admite WebGL 2.' : null }, gpuWarning: q.has('warn') ? 'El navegador está usando la gráfica integrada. Elige «Alto rendimiento» en la configuración de gráficos de Windows.' : null,
  result: { eventId: 'e1', name: 'Vuelta del Muelle', kind: 'circuit', position: q.has('lost') ? 4 : 1, racers: 6, time: 143.27, bestTime: 145.9, newRecord: !q.has('lost'), won: !q.has('lost'), medal: q.has('lost') ? 0 : 3, credits: 8100, reputation: 110, topSpeed: 97.2, score: 0, targets: null, note: null, rank: null, progress: null, unlocked: q.has('lost') ? [] : ['one-1', 'e8'], prizes: q.has('fichas') ? [{ kind: 'part', label: 'Mejora gratis para tu auto' }, { kind: 'cash', label: 'Créditos', amount: 4500 }, { kind: 'cool', label: 'Alerta en cero para todos tus autos', taken: 'Todos tus autos quedaron limpios' }, { kind: 'car', label: 'El auto de Lince', hidden: true }, { kind: 'pardon', label: 'Ficha', hidden: true }, { kind: 'release', label: 'Ficha', hidden: true }] : null, picks: 1, standings: (q.has('lost') ? ['Sable', 'Nico', 'Tala', 'Tú', 'Kobe', 'Dalia'] : ['Tú', 'Sable', 'Nico', 'Tala', 'Kobe', 'Dalia']).map((name, i) => ({ name, vehicle: vehicles[i % vehicles.length]!.id, time: q.has('lost') ? (i < 4 ? 141 + i * 0.8 : null) : i ? null : 143.27, gap: i * 38, isPlayer: name === 'Tú' })) },
  bust: { strikes: 2, impounded: null, pardoned: false, fine: 5200, duration: 214, level: 4, bounty: 12600 },
});
if (q.has('race')) hudFrame.race = race(q.get('race') as RaceKind);
if (hudFrame.race && q.has('count')) hudFrame.race.countdown = Number(q.get('count'));
const chase = Number(q.get('chase') ?? 0);
if (chase) hudFrame.pursuit = { level: chase, state: 'pursuit', evade: 0.35, bust: 0.62, units: 4, duration: 96, bounty: 7400, backup: 24, taken: 3, evaded: 1, cost: 18500, infractions: 4, hidden: false, heat: 0.6 };
if (q.has('hunt')) Object.assign(hudFrame.pursuit, { state: 'searching', evade: 0.55, bust: 0, backup: 0 });
if (q.has('gps')) { hudFrame.gps = { turn: (q.get('gps') || 'right') as GpsTurn, dist: 240, street: 'Av. Central', total: 2350 }; hudFrame.waypoint = { x: 300, z: 1650 }; }
if (q.has('drift')) hudFrame.drift = { state: q.get('drift') === 'fin' ? 'banked' : 'live', points: 4280, mult: 2.6, angle: 0.62, grace: 0.8, label: 'Gran derrape', links: 2 };
if (q.has('prompt')) hudFrame.prompt = 'ENTER — Iniciar Costa Rápida';
hudFrame.clock = 21.6;
hudFrame.route = new Float32Array([0, 240, 0, 420, 480, 420, 480, 980, 300, 1650]);
if (q.has('toast')) { toast('Punto de control', 'Sector 2 en 0:41.20', 'good'); toast('Créditos insuficientes', 'Te faltan 12,000 CR', 'bad'); }

if (screen === 'online') useNet.setState({ status: 'on', name: 'Ada', me: 1, ping: 42, rooms: [{ code: 'KR4TZ', host: 'Bruno', players: 3, phase: 'lobby', mode: 'race', event: 'e1', live: false }, { code: 'M7PQA', host: 'Caro', players: 8, phase: 'race', mode: 'race', event: 'e2', live: true }], room: q.has('room') ? { code: 'KR4TZ', phase: 'lobby', results: [], config: { mode: 'race', event: 'e1', hour: 21, weather: 'clear', equal: true, collisions: true, open: true, live: false }, members: ['Ada', 'Bruno', 'Caro', 'Dani'].map((name, i) => ({ id: i + 1, name, vehicle: vehicles[i % vehicles.length]!.id, build: profile().builds[profile().vehicle]!, ready: i === 2, host: i === 0, where: 'room' as const })) } : null });
const t = hudFrame.telemetry;
t.maxRpm = 8250; t.gears = 7;
Object.assign(window, { calls, ui: useUi, hud: hudFrame });
let last = 0;
function sim(now: number): void {
  requestAnimationFrame(sim);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const st = useUi.getState();
  if (st.screen !== 'driving' && now > 500) return;
  const w = 0.5 + 0.5 * Math.sin(now / 2600);
  t.speed = 38 + w * 52; t.gear = 3 + Math.floor(w * 3.99); t.rpm = 3600 + ((w * 4) % 1) * 4500; t.nitro = 0.35 + 0.4 * w; t.nitroActive = w > 0.7; t.boost = w; t.drifting = w > 0.55; t.handbrake = w < 0.15;
  t.x = Math.sin(now / 9000) * 60; t.z = 240 + Math.cos(now / 9000) * 60; t.heading = 0.25 + Math.sin(now / 7000) * 0.4;
  hudFrame.blips = [{ kind: 'garage', x: -160, z: 150 }, ...(chase ? [{ kind: 'police' as const, x: t.x - 40, z: t.z - 90 }, { kind: 'police' as const, x: t.x + 60, z: t.z - 60 }] : []), ...(hudFrame.race ? [{ kind: 'rival' as const, x: t.x + 10, z: t.z + 50 }, { kind: 'rival' as const, x: t.x - 6, z: t.z - 30 }, { kind: 'checkpoint' as const, x: 480, z: 700 }] : []), ...events.map((e) => ({ kind: 'event' as const, x: e.x, z: e.z }))];
  const near = map.districts.reduce((a, b) => (Math.hypot(a.x - t.x, a.z - t.z) < Math.hypot(b.x - t.x, b.z - t.z) ? a : b));
  hudFrame.district = near.name satisfies string; void (near.id satisfies DistrictId);
  if (hudFrame.race && hudFrame.race.countdown < 0) { hudFrame.race.time += dt; hudFrame.race.remaining = Math.max(0, hudFrame.race.remaining - t.speed * dt); }
}
requestAnimationFrame(sim);
diagnostics.current = { fps: 61.2, fpsAvg: 59.4, frameMs: 16.34, low1: 47.1, p95: 18.9, p99: 21.7, cpuMs: 7.42, gpuMs: null, physicsMs: 1.12, aiMs: 0.44, streamingMs: 0.21, visibilityMs: 0.38, drawCalls: 412, triangles: 1284330, textures: 96, geometries: 318, programs: 27, objectsVisible: 640, culledFrustum: 2210, culledOcclusion: 480, culledDistance: 1905, sectorsLoaded: 25, sectorsActive: 9, sectorsPending: 1, vehiclesActive: 18, bodies: 42, lights: 6, shadowMaps: 2, estimatedGpuMB: 812, jsHeapMB: 214, renderWidth: 1728, renderHeight: 972, renderScale: 0.9, renderer: 'ANGLE (NVIDIA, GeForce GTX 1650, D3D11)', preset: 'Medio' };
// En el juego real F3, M y Esc al conducir pertenecen al módulo de entrada.
window.addEventListener('keydown', (e) => {
  if (e.code === 'F3') { e.preventDefault(); useUi.setState((x) => ({ diagnosticsOpen: !x.diagnosticsOpen })); }
  if (useUi.getState().screen !== 'driving') return;
  if (e.code === 'Escape') useUi.setState({ screen: 'paused' });
  if (e.code === 'KeyM') useUi.setState((x) => ({ mapOpen: !x.mapOpen }));
});
mountUi(document.getElementById('ui')!);
