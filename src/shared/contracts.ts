/** Contratos entre sistemas. Unidades SI salvo indicación. Sin dependencias de Three/React. */

export type Screen = 'loading' | 'menu' | 'garage' | 'map' | 'career' | 'stats' | 'settings' | 'credits' | 'driving' | 'paused' | 'results' | 'busted' | 'online' | 'party';
export type CameraMode = 'near' | 'far' | 'hood' | 'bumper' | 'cockpit' | 'cinematic' | 'free';
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog';
export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra' | 'custom' | 'auto';
export type RaceKind = 'circuit' | 'sprint' | 'timetrial' | 'elimination' | 'speedtrap' | 'drift' | 'evasion' | 'drag' | 'toll';
export type DistrictId = 'central' | 'harbor' | 'heights' | 'ridge' | 'expressway' | 'oceanfront' | 'oldtown' | 'valley' | 'brumal' | 'foundry' | 'campus' | 'lakeside' | 'highlands';

/** Escrito por la simulación, leído por HUD y audio cada fotograma SIN pasar por React. */
export interface Telemetry {
  speed: number; // m/s, siempre >= 0
  rpm: number; idleRpm: number; maxRpm: number;
  gear: number; // -1 reversa, 0 neutral, 1..n
  gears: number;
  throttle: number; brake: number; steer: number; handbrake: boolean;
  nitro: number; nitroActive: boolean; // nitro 0..1
  pulse: number; pulseOn: boolean; // reserva de cámara lenta 0..1
  boost: number; // presión de turbo 0..1
  slip: number; // chirrido de neumáticos 0..1
  drifting: boolean; airborne: boolean;
  surface: 'asphalt' | 'concrete' | 'dirt' | 'grass';
  x: number; y: number; z: number; heading: number; // heading: rad, 0 = +Z, crece hacia +X
}

export type GpsTurn = 'straight' | 'left' | 'right' | 'slight-left' | 'slight-right' | 'sharp-left' | 'sharp-right' | 'back' | 'arrive';
/** Próxima maniobra: metros hasta ella, calle a la que se entra y metros hasta el destino. */
export interface GpsHud { turn: GpsTurn; dist: number; street: string; total: number }
export interface MapBlip { kind: 'police' | 'rival' | 'event' | 'checkpoint' | 'garage' | 'player' | 'breaker' | 'hideout' | 'heli' | 'waypoint'; x: number; z: number; heading?: number; label?: string }

export interface RaceHud {
  name: string; kind: RaceKind; position: number; racers: number; lap: number; laps: number;
  time: number; remaining: number; // s, m
  timeLimit: number; // 0 = sin límite
  countdown: number; // 3,2,1,0(=YA); -1 = oculto
  score: number; targetScore: number; // derrape / radar
  /** Arrancones: temperatura del motor 0..1 y estado del cambio. */ engineHeat: number; shift: 'none' | 'ready' | 'late' | 'perfect';
  standings: { name: string; gap: number; isPlayer: boolean }[]; // gap en metros respecto al jugador
}
export interface PursuitHud {
  level: number; // 0..5
  state: 'none' | 'pursuit' | 'searching' | 'cooldown';
  evade: number; // 0..1 progreso de evasión
  bust: number; // 0..1 progreso de captura
  units: number; duration: number; bounty: number;
  backup: number; // s hasta que llegan refuerzos; 0 = nadie en camino
  taken: number; evaded: number; cost: number; infractions: number; // unidades fuera de combate, perdidas, costo y faltas
  hidden: boolean; // dentro de un escondite
  heat: number; // 0..1 hacia la siguiente estrella
}
/** Cadena de derrape en curso. `live` suma, `banked` se cobró, `lost` se perdió por un choque. */
export interface DriftHud { state: 'idle' | 'live' | 'banked' | 'lost'; points: number; mult: number; /** rad */ angle: number; /** 1..0: lo que queda para enlazar con otro derrape. */ grace: number; label: string; links: number }
/** Lo que deja una persecución al terminar. */
export interface PursuitReport { duration: number; level: number; bounty: number; cost: number; taken: number; paint: number; blocks: number; spikes: number; breakers: number; infractions: number }
export type MarkId = 'bounty' | 'cost' | 'time' | 'taken' | 'paint' | 'blocks' | 'spikes' | 'breakers' | 'infractions';
/** Mejor valor logrado en una sola persecución de la que se escapó. */
export type Marks = Partial<Record<MarkId, number>>;
export interface PrizeCard { kind: 'part' | 'cash' | 'cool' | 'car' | 'pardon' | 'release'; label: string; amount?: number; vehicle?: string; hidden?: boolean; taken?: string }

/** Objeto mutable único que comparte simulación -> HUD. */
export interface HudFrame {
  telemetry: Telemetry; race: RaceHud | null; pursuit: PursuitHud; drift: DriftHud;
  /** Guía al destino marcado; null si no hay o no se está conduciendo. */ gps: GpsHud | null; waypoint: { x: number; z: number } | null;
  blips: MapBlip[]; route: Float32Array | null; // xz intercalado de la ruta GPS
  /** Voz de la policía en el aire. */ radio: { who: string; text: string; mega: boolean } | null;
  prompt: string | null; // p. ej. "ENTER — Iniciar Costa Rápida"
  district: string; clock: number; // hora 0..24
  tags: { x: number; y: number; name: string; dist: number }[]; // jugadores en pantalla, 0..1
}

export interface Diagnostics {
  fps: number; fpsAvg: number; frameMs: number; low1: number; p95: number; p99: number;
  cpuMs: number; gpuMs: number | null; physicsMs: number; aiMs: number; streamingMs: number; visibilityMs: number;
  drawCalls: number; triangles: number; textures: number; geometries: number; programs: number;
  objectsVisible: number; culledFrustum: number; culledOcclusion: number; culledDistance: number;
  sectorsLoaded: number; sectorsActive: number; sectorsPending: number; vehiclesActive: number; bodies: number;
  lights: number; shadowMaps: number; estimatedGpuMB: number; jsHeapMB: number | null;
  renderWidth: number; renderHeight: number; renderScale: number; renderer: string; preset: string;
}

export interface GraphicsSettings {
  preset: QualityPreset; renderScale: number; dynamicResolution: boolean; maxFps: 0 | 30 | 60 | 120 | 144;
  antialias: 'off' | 'fxaa' | 'msaa2' | 'msaa4'; shadows: 0 | 1 | 2 | 3; reflections: 0 | 1 | 2;
  drawDistance: number; // m, 600..2400
  traffic: number; vegetation: number; particles: number; // 0..1
  motionBlur: number; bloom: number; // 0..1
  ambientOcclusion: boolean; volumetrics: boolean; vehicleDetail: 0 | 1 | 2; anisotropy: 1 | 4 | 8 | 16;
}
export interface AudioSettings { master: number; engine: number; effects: number; ambient: number; ui: number; music: number }
export interface GameplaySettings {
  units: 'kmh' | 'mph'; difficulty: 'easy' | 'normal' | 'hard'; tractionControl: boolean; abs: boolean; stability: number; autoShift: boolean;
  cameraShake: number; reducedMotion: boolean; highContrast: boolean; hudScale: number; timeFlow: boolean;
}
export type ActionId = 'throttle' | 'brake' | 'left' | 'right' | 'handbrake' | 'nitro' | 'pulse' | 'camera' | 'lookBack' | 'reset' | 'lights' | 'map' | 'pause' | 'diagnostics' | 'interact' | 'shiftUp' | 'shiftDown' | 'horn';
export type KeyBindings = Record<ActionId, string[]>; // KeyboardEvent.code
export interface GamepadSettings { deadzone: number; steerCurve: number; vibration: number }
/** Controles en pantalla. `steering`: deslizar el pulgar, dos botones o inclinar el teléfono. */
export interface TouchSettings { show: 'auto' | 'on' | 'off'; steering: 'slide' | 'buttons' | 'tilt'; sensitivity: number; autoThrottle: boolean; swap: boolean; vibration: boolean }
export interface Settings { touch: TouchSettings; graphics: GraphicsSettings; audio: AudioSettings; gameplay: GameplaySettings; keys: KeyBindings; gamepad: GamepadSettings }

export type UpgradeId = 'engine' | 'transmission' | 'tires' | 'brakes' | 'suspension' | 'nitro';
export interface VehicleBuild {
  paint: string; finish: 'gloss' | 'metallic' | 'matte' | 'satin'; clearcoat: number; // #rrggbb
  rims: string; calipers: string; rideHeight: number; // -1..1
  upgrades: Record<UpgradeId, 0 | 1 | 2 | 3>; setup: CarSetup; /** Preparación: agarre para correr o drift para ir de costado. */ handling: 'grip' | 'drift';
}
/** Ajustes de manejo de cada auto, -1..1; 0 = de fábrica. */
export interface CarSetup { /** Cuánto cierra la curva. */ steering: number; /** Qué tan pronto obedece. */ response: number; brakes: number; drift: number; suspension: number; gearing: number; aero: number; nitro: number; turbo: number }
export interface Profile {
  version: number; vehicle: string; owned: string[]; builds: Record<string, VehicleBuild>;
  credits: number; reputation: number; completed: Record<string, { best: number; medal: 0 | 1 | 2 | 3; wins: number }>;
  defeatedRivals: string[];
  /** Alerta (0..5) y capturas de cada auto; a la tercera queda incautado. */ heat: Record<string, number>; strikes: Record<string, number>;
  marks: Marks; tokens: { pardon: number; release: number };
  stats: { distance: number; topSpeed: number; races: number; wins: number; pursuits: number; escapes: number; busts: number; longestPursuit: number; bounty: number; driftScore: number; playTime: number };
}

/** Clase por desempeño, de la más modesta (D) a la más rápida (S). */
export type VehicleClass = 'D' | 'C' | 'B' | 'A' | 'S';
export interface VehicleInfo {
  /** Índice de desempeño de fábrica, 100..999. */ performance: number; cls: VehicleClass;
  id: string; name: string; brand: string; year: number; price: number; requiredReputation: number; drivetrain: 'RWD' | 'AWD' | 'FWD';
  /** Cifras publicadas; null = sin verificar. */
  specs: { powerHp: number | null; torqueNm: number | null; massKg: number | null; topSpeedKmh: number | null; gears: number };
  /** 0..1 para barras comparativas, derivadas de la configuración arcade. */
  ratings: { speed: number; acceleration: number; handling: number; braking: number; drift: number };
  trait: string; engine: string;
  blurb: string; author: string; license: string; sourceUrl: string;
}
export interface RivalInfo { id: string; rank: number; name: string; alias: string; bio: string; specialty: RaceKind; vehicle: string; paint: string; skill: number; aggression: number; requiredReputation: number }
export interface EventInfo {
  id: string; name: string; kind: RaceKind; district: DistrictId; laps: number; lengthKm: number; reward: number; reputation: number;
  requiredReputation: number; rivalId: string | null; x: number; z: number; night: boolean; weather: WeatherKind | null; description: string;
}
export interface RaceResult {
  eventId: string; name: string; kind: RaceKind; position: number; racers: number; time: number; bestTime: number | null; newRecord: boolean;
  won: boolean; medal: 0 | 1 | 2 | 3; credits: number; reputation: number; topSpeed: number; score: number; unlocked: string[]; prizes: PrizeCard[] | null; picks: number;
  /** Orden de llegada. `time` null = no había terminado; `gap` son los metros que le faltaban. */ standings: FinishRow[];
}
export interface FinishRow { name: string; vehicle: string; time: number | null; gap: number; isPlayer: boolean }
export interface BustResult { strikes: number; impounded: string | null; pardoned: boolean; fine: number; duration: number; level: number; bounty: number }

export interface WorldMapData {
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  roads: { points: Float32Array; width: number; cls: 'highway' | 'avenue' | 'street' | 'ramp' | 'mountain' | 'coastal' | 'alley' }[]; // xz intercalado
  districts: { id: DistrictId; name: string; x: number; z: number }[];
  /** Contornos de lagos y ríos (xz intercalado). */ water: Float32Array[];
  /** Huella de edificios y estacionamientos: x, z, giro, ancho, fondo, tipo (0 edificio, 1 estacionamiento). */ blocks: Float32Array;
  coast: Float32Array; // contorno del mar, xz intercalado, polígono cerrado
}

/** Salas multijugador; el estado se lee de `useNet`. */
export interface OnlineApi {
  connect(name: string): void; exit(): void; create(): void; join(code: string): void; leave(): void;
  ready(on: boolean): void; car(vehicle: string): void; config(patch: Partial<{ mode: 'roam' | 'race'; event: string; hour: number; weather: WeatherKind; equal: boolean; collisions: boolean; open: boolean }>): void; kick(id: number): void; chat(text: string): void;
  start(): void; enter(): void; /** Vuelve a la sala desde la pista. */ back(): void; /** El anfitrión termina la partida de todos. */ end(): void;
  /** Abre la partida en curso (o empieza una) para que entren amigos. */ share(name: string): void; /** Aparece junto a otro jugador de la partida abierta. */ goTo(id: number): boolean; /** Marca a otro jugador en el GPS. */ track(id: number): void; /** Sale de la partida abierta sin dejar de jugar. */ part(): void;
}

/** Única puerta de entrada de la interfaz hacia el juego. */
export interface GameApi {
  startFreeRoam(): void; continueGame(): void; startEvent(id: string): void; restartEvent(): void; abandonEvent(): void;
  enterGarage(): void; leaveGarage(): void; toMenu(): void; pause(): void; resume(): void;
  /** El jugador apunta a un auto de la lista: se deja descargado. */ peekVehicle(id: string): void;
  selectVehicle(id: string): void; // previsualiza; si está en propiedad lo activa
  buyVehicle(id: string): boolean; setBuild(id: string, patch: Partial<VehicleBuild>): void; /** Copia los ajustes de un auto a todos los comprados. */ setupAll(id: string): void; buyUpgrade(id: string, upgrade: UpgradeId): boolean; upgradeCost(id: string, upgrade: UpgradeId): number | null;
  /** Elige una ficha del rival vencido. */ claimPrize(i: number): void; /** Recupera un auto incautado, con ficha o pagando. */ releaseVehicle(id: string): boolean; releaseCost(id: string): number; startPursuit(): void;
  garageEngine(on: boolean): void; garageLights(on: boolean): void; garageFocus(target: 'orbit' | 'wheel' | 'front' | 'rear' | 'interior' | 'cinematic'): void;
  setWaypoint(x: number, z: number): void; clearWaypoint(): void;
  updateSettings(patch: { [K in keyof Settings]?: Partial<Settings[K]> }): void; resetSettings(): void;
  exportSave(): Promise<Blob>; importSave(file: File): Promise<{ ok: boolean; error?: string }>; resetProfile(): Promise<void>;
  online: OnlineApi;
  /** Acción de un toque (pausa, cámara, mapa…) desde los controles en pantalla. */ press(a: ActionId): void;
  setWeather(kind: WeatherKind): void; setTime(hour: number): void;
  /** Visualizaciones de F3. */
  setDebugView(id: DebugViewId, on: boolean): void;
  uiSound(name: 'hover' | 'select' | 'back' | 'error' | 'purchase' | 'countdown' | 'go'): void;
}

/** Entrada por fotograma del motor de audio. */
export interface AudioFrame {
  active: boolean; // false en menú/pausa: silenciar mundo
  player: Telemetry; playerProfile: EngineAudioProfile; interior: boolean;
  listener: { x: number; y: number; z: number; fx: number; fy: number; fz: number };
  /** Cámara lenta 0..1: apaga los agudos. */ slow: number;
  sources: AudioSource3D[]; rain: number; tunnel: number; wind: number; // 0..1
  /** 0..1 intensidad de persecución, para la música. */ pursuit: number; racing: boolean;
}
export interface AudioSource3D { id: number; kind: 'police' | 'rival' | 'traffic'; x: number; y: number; z: number; vx: number; vy: number; vz: number; rpmRatio: number; siren: boolean; /** Motor propio; sin él suena el genérico de su clase. */ voice?: EngineAudioProfile }
export interface EngineAudioProfile {
  cylinders: number; idleRpm: number; maxRpm: number; /** Colector al que va cada encendido, en orden de encendido (0..3). */ bank: string; turbo: number; spool: number; brightness: number; pipe: number; growl: number; rasp: number; pops: number; whine: number; whineRatio: number;
  /** Cuánto se juntan los colectores antes de salir (0 = dos escapes separados, 1 = uno). */ merge: number; /** Desigualdad de los tubos primarios. */ spread: number; /** Bramido de admisión. */ intake: number; /** Irregularidad en ralentí. */ lope: number; /** Resonancia principal del escape (Hz). */ formant: number; /** Corrección de volumen para que ninguno tape a los demás. */ level: number;
}
export type OneShot = 'shutter' | 'impact' | 'scrape' | 'shift' | 'blowoff' | 'nitroStart' | 'checkpoint' | 'win' | 'lose' | 'busted' | 'thunder' | 'hover' | 'select' | 'back' | 'error' | 'purchase' | 'countdown' | 'go' | 'horn' | 'rotor' | 'collapse' | 'explosion' | 'crumple' | 'creak' | 'squelch' | 'pulseIn' | 'pulseOut';
export interface IAudioEngine {
  /** Llamar tras un gesto del usuario; idempotente. */
  start(): Promise<void>; setVolumes(v: AudioSettings): void; update(dt: number, frame: AudioFrame): void;
  play(name: OneShot, opts?: { gain?: number; x?: number; y?: number; z?: number; rate?: number }): void; dispose(): void; readonly running: boolean;
  /** Descarga las voces de la policía. */ loadVoices(base: string, files: readonly string[]): Promise<void>;
  /** Dice una grabación por radio (`at` null) o por el altavoz de una patrulla; devuelve su duración o 0 si no pudo. */ speak(file: string, o: { at: { x: number; y: number; z: number } | null; clear: number; hand?: boolean }): number;
  /** Posición de la patrulla que habla por altavoz. */ speaker: { x: number; y: number; z: number } | null;
}

export const DEBUG_VIEWS = [{ id: 'wireframe', label: 'Malla' }, { id: 'colliders', label: 'Colisiones' }, { id: 'boxes', label: 'Cajas' }, { id: 'frustum', label: 'Frustum fijo' }, { id: 'occluders', label: 'Oclusores' }, { id: 'sectors', label: 'Sectores' }, { id: 'lod', label: 'LOD' }, { id: 'roads', label: 'Grafo vial' }, { id: 'raycasts', label: 'Rayos' }, { id: 'suspension', label: 'Suspensión' }, { id: 'paths', label: 'Rutas de IA' }, { id: 'pursuit', label: 'Persecución' }, { id: 'visibility', label: 'Visibilidad' }, { id: 'cascades', label: 'Cascadas' }] as const;
export type DebugViewId = (typeof DEBUG_VIEWS)[number]['id'];
