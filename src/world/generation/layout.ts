import type { DistrictId } from '@/shared/contracts';
import { noise2 } from '@/shared/random';
import type { RoadClass } from '../types';
import { brumal, coastZ, districtAt, LAKE, NORTH, OLDTOWN, RESERVOIR, riverV } from './natural';

export interface DraftNode { x: number; z: number; kind: 'junction' | 'merge' | 'end' }
export interface DraftEdge { a: number; b: number; cls: RoadClass; name: string; via: [number, number][]; elevated: boolean; district: DistrictId; raw?: boolean }
/** Trazado de autor de Port Meridian (nodos y controles); la geometría se deriva en build.ts. */
export class Layout {
  nodes: DraftNode[] = []; edges: DraftEdge[] = [];
  private keys = new Map<string, number>();
  node(key: string, x: number, z: number, kind: DraftNode['kind'] = 'junction'): number { const id = this.nodes.length; this.nodes.push({ x, z, kind }); this.keys.set(key, id); return id; }
  id(key: string): number { const v = this.keys.get(key); if (v === undefined) throw new Error(`Nodo inexistente: ${key}`); return v; }
  has(key: string): boolean { return this.keys.has(key); }
  edge(a: string, b: string, cls: RoadClass, name: string, via: [number, number][] = [], elevated = false): void {
    const A = this.nodes[this.id(a)]!, B = this.nodes[this.id(b)]!, mid = via[via.length >> 1] ?? [(A.x + B.x) / 2, (A.z + B.z) / 2];
    this.edges.push({ a: this.id(a), b: this.id(b), cls, name, via, elevated, district: (cls === 'highway' && mid[1] > NORTH) || cls === 'ramp' ? 'expressway' : districtAt(mid[0], mid[1]) });
  }
}
const cityWarp = (x: number, z: number): [number, number] => [x + 13 * Math.sin(z / 215 + 0.4), z + 11 * Math.sin(x / 250)];

export function buildLayout(): Layout {
  const L = new Layout();
  // --- MERIDIAN CENTRAL ---
  const cx = [-640, -500, -360, -220, -80, 60, 200, 340, 480, 620], cz = [-420, -280, -140, 0, 140, 280, 420, 560];
  const aveC = new Set([1, 4, 7]), aveR = new Set([1, 4, 6]);
  const cName = ['Calle Faro', 'Av. Libertad', 'Calle Cobre', 'Calle Imprenta', 'Av. Meridian', 'Calle Mercado', 'Calle Banca', 'Av. Atlántica', 'Calle Astillero', 'Calle Levante'];
  const rName = ['Calle Norte', 'Av. del Congreso', 'Calle Teatro', 'Calle Sexta', 'Av. Central', 'Calle Prisma', 'Av. Bahía', 'Calle Sur'];
  const skipNode = new Set(['4,3', '7,1']), skip = new Set(['c0,5', 'c2,2', 'c5,6', 'c8,3', 'r1,5', 'r6,2', 'r3,0', 'r8,2', 'c9,4', 'r0,6']);
  cx.forEach((x, i) => cz.forEach((z, j) => { if (!skipNode.has(`${i},${j}`)) L.node(`c${i},${j}`, ...cityWarp(x, z)); }));
  const link = (a: string, b: string, cls: RoadClass, name: string, p: [number, number], q: [number, number]): void => { if (L.has(a) && L.has(b)) L.edge(a, b, cls, name, [1, 2, 3].map((t) => cityWarp(p[0] + ((q[0] - p[0]) * t) / 4, p[1] + ((q[1] - p[1]) * t) / 4))); };
  cx.forEach((x, i) => cz.forEach((z, j) => {
    if (j + 1 < cz.length && !skip.has(`c${i},${j}`)) link(`c${i},${j}`, `c${i},${j + 1}`, aveC.has(i) ? 'avenue' : 'street', cName[i]!, [x, z], [x, cz[j + 1]!]);
    if (i + 1 < cx.length && !skip.has(`r${i},${j}`)) link(`c${i},${j}`, `c${i + 1},${j}`, aveR.has(j) ? 'avenue' : 'street', rName[j]!, [x, z], [cx[i + 1]!, z]);
  }));
  // --- IRON HARBOR ---
  const hx = [980, 1190, 1420, 1650], hz = [70, 310, 550, 790];
  hx.forEach((x, i) => hz.forEach((z, j) => L.node(`h${i},${j}`, x + 6 * noise2(i, j, 5), z + 6 * noise2(i, j, 6))));
  hx.forEach((_, i) => hz.forEach((_z, j) => {
    if (j + 1 < 4 && !(i === 2 && j === 1)) L.edge(`h${i},${j}`, `h${i},${j + 1}`, i === 0 ? 'avenue' : 'street', ['Av. de los Muelles', 'Calle Estiba', 'Calle Grúa', 'Calle Contenedor'][i]!);
    if (i + 1 < 4 && !(i === 1 && j === 2)) L.edge(`h${i},${j}`, `h${i + 1},${j}`, j === 1 ? 'avenue' : 'street', ['Calle Fundición', 'Av. Aduana', 'Calle Óxido', 'Muelle Sur'][j]!);
  }));
  L.edge('c9,3', 'h0,0', 'street', 'Calle Sexta Este', [[720, 14], [860, 50]]);
  L.edge('c9,5', 'h0,1', 'avenue', 'Av. Aduana', [[740, 296], [860, 306]]);
  L.edge('c9,7', 'h0,2', 'street', 'Calle Óxido', [[740, 566], [860, 556]]);
  // --- OCEANFRONT ---
  const ox = [-900, -500, -220, 60, 340, 620];
  ox.forEach((x, i) => { L.node(`o${i}`, x, 890 + 8 * Math.sin(x / 200)); L.node(`p${i}`, x, coastZ(x) - 74); });
  const shore = (a: number, b: number): [number, number][] => { const n = Math.max(2, Math.round(Math.abs(b - a) / 70)); return Array.from({ length: n - 1 }, (_, k) => { const x = a + ((b - a) * (k + 1)) / n; return [x, coastZ(x) - 74]; }); };
  for (let i = 0; i < 5; i++) { L.edge(`o${i}`, `o${i + 1}`, 'street', 'Calle Palmeras'); L.edge(`p${i}`, `p${i + 1}`, 'coastal', 'Paseo del Océano', shore(ox[i]!, ox[i + 1]!)); }
  ox.forEach((_, i) => L.edge(`o${i}`, `p${i}`, 'street', 'Bajada al Mar'));
  for (const [c, o] of [[1, 1], [3, 2], [5, 3], [7, 4], [9, 5]] as const) L.edge(`c${c},7`, `o${o}`, c === 1 || c === 7 ? 'avenue' : 'street', cName[c]!);
  L.edge('p5', 'h0,3', 'coastal', 'Paseo del Océano', [[730, coastZ(730) - 80], [850, 880]]);
  // --- GOLDEN HEIGHTS ---
  const gx = [-1030, -1290, -1550, -1810], gz = [-560, -330, -100, 130, 370];
  const gw = (x: number, z: number): [number, number] => [x + 46 * noise2(x / 190, z / 190, 71), z + 46 * noise2(x / 190, z / 190, 72)];
  gx.forEach((x, i) => gz.forEach((z, j) => L.node(`g${i},${j}`, ...gw(x, z))));
  const gskip = new Set(['c1,1', 'c2,3', 'r0,1', 'r1,2', 'r2,0', 'r0,3']), gn = ['Alto Dorado', 'Camino del Olmo', 'Mirador Real', 'Calle Cedro'];
  gx.forEach((x, i) => gz.forEach((z, j) => {
    const seg = (q: [number, number]): [number, number][] => [0.2, 0.4, 0.6, 0.8].map((t) => gw(x + (q[0] - x) * t, z + (q[1] - z) * t));
    if (j + 1 < 5 && !gskip.has(`c${i},${j}`)) L.edge(`g${i},${j}`, `g${i},${j + 1}`, 'street', gn[i]!, seg([x, gz[j + 1]!]));
    if (i + 1 < 4 && !gskip.has(`r${i},${j}`)) L.edge(`g${i},${j}`, `g${i + 1},${j}`, 'street', ['Loma Alta', 'Camino del Lago', 'Av. Dorada', 'Calle Jacaranda', 'Loma Baja'][j]!, seg([gx[i + 1]!, z]));
  }));
  L.edge('c0,1', 'g0,1', 'avenue', 'Av. del Congreso Oeste', [[-770, -290], [-900, -310]]);
  L.edge('c0,4', 'g0,3', 'avenue', 'Av. Central Oeste', [[-770, 136], [-900, 140]]);
  L.node('p-1', -1330, coastZ(-1330) - 74); L.node('p-2', -1800, coastZ(-1800) - 74);
  L.edge('p-1', 'p0', 'coastal', 'Paseo del Océano', shore(-1330, -900)); L.edge('p-2', 'p-1', 'coastal', 'Paseo del Océano', shore(-1800, -1330));
  L.edge('g1,4', 'p-1', 'mountain', 'Bajada Dorada', [[-1270, 500], [-1390, 610], [-1290, 730], [-1370, 860]]);
  // --- MERIDIAN EXPRESSWAY (anillo elevado) ---
  const R = 230, x0 = -790, x1 = 790, z0 = -580, z1 = 725, ring: [number, number][] = [];
  const arc = (px: number, pz: number, a0: number): void => { for (let k = 0; k <= 8; k++) { const a = a0 + (k / 8) * (Math.PI / 2); ring.push([px + R * Math.cos(a), pz + R * Math.sin(a)]); } };
  const line = (a: [number, number], b: [number, number]): void => { const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 60); for (let k = 1; k < n; k++) ring.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); };
  arc(x0 + R, z0 + R, Math.PI); line([x0 + R, z0], [x1 - R, z0]); arc(x1 - R, z0 + R, -Math.PI / 2); line([x1, z0 + R], [x1, z1 - R]);
  arc(x1 - R, z1 - R, 0); line([x1 - R, z1], [x0 + R, z1]); arc(x0 + R, z1 - R, Math.PI / 2); line([x0, z1 - R], [x0, z0 + R]);
  const near = (x: number, z: number): number => ring.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(ring[b]![0] - x, ring[b]![1] - z) ? i : b), 0);
  // Rampas: [clave, punto del anillo, nodo de superficie, controles]
  L.node('n0', -220, -770); L.node('n1', 480, -790); L.node('e0', 1000, -560);
  const ramps: [string, [number, number], string, [number, number][]][] = [
    ['x0', [100, z0], 'n0', [[-110, -742]]], ['x1', [170, z0], 'n1', [[380, -742]]],
    ['x2', [x1, -90], 'h0,0', [[850, 5], [905, -18]]], ['x3', [x1, -190], 'e0', [[850, -330], [910, -470]]],
    ['x4', [x0, -20], 'g0,1', [[-850, -170], [-950, -235]]], ['x5', [x0, 340], 'g0,3', [[-868, 225], [-965, 205]]],
    ['x6', [-30, z1], 'o1', [[-250, 772], [-400, 850]]], ['x7', [90, z1], 'o4', [[230, 776], [290, 840]]],
  ];
  const marks = ramps.map(([k, p]) => ({ k, i: near(p[0], p[1]) })).sort((a, b) => a.i - b.i);
  for (const m of marks) L.node(m.k, ring[m.i]![0], ring[m.i]![1], 'merge');
  marks.forEach((m, q) => { const n = marks[(q + 1) % marks.length]!, via: [number, number][] = []; for (let i = (m.i + 1) % ring.length; i !== n.i; i = (i + 1) % ring.length) via.push(ring[i]!); L.edge(m.k, n.k, 'highway', 'Meridian Expressway', via, true); });
  for (const [k, , to, via] of ramps) {
    const i = marks.find((m) => m.k === k)!.i, p = ring[i]!, T = L.nodes[L.id(to)]!;
    const pr = ring[(i + ring.length - 1) % ring.length]!, nx = ring[(i + 1) % ring.length]!;
    let tx = nx[0] - pr[0], tz = nx[1] - pr[1]; const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    const first = via[0]!; if ((first[0] - p[0]) * tx + (first[1] - p[1]) * tz < 0) { tx = -tx; tz = -tz; }
    let ox2 = -tz, oz2 = tx; if ((T.x - p[0]) * ox2 + (T.z - p[1]) * oz2 < 0) { ox2 = -ox2; oz2 = -oz2; }
    L.edge(k, to, 'ramp', 'Enlace Expressway', [[p[0] + tx * 14 + ox2 * 7.5, p[1] + tz * 14 + oz2 * 7.5], [p[0] + tx * 45 + ox2 * 10.5, p[1] + tz * 45 + oz2 * 10.5], [p[0] + tx * 85 + ox2 * 15, p[1] + tz * 85 + oz2 * 15], ...via], true);
  }
  // --- Conexiones exteriores, RUTA 9 y NORTH RIDGE ---
  L.edge('c3,0', 'n0', 'street', 'Calle Imprenta', [[-222, -600]]);
  L.edge('c8,0', 'n1', 'street', 'Calle Astillero', [[482, -600]]);
  L.edge('n0', 'n1', 'avenue', 'Av. de la Cordillera', [[-60, -815], [140, -830], [330, -810]]);
  L.edge('n1', 'e0', 'avenue', 'Av. de la Cordillera', [[640, -760], [820, -650]]);
  L.edge('h0,0', 'e0', 'avenue', 'Av. de los Muelles', [[985, -120], [1010, -340]]);
  L.node('r1', 1010, -1990); L.node('r2', -420, -2080); L.node('r3', -2290, -760); L.node('r4', -2280, 560);
  const R9 = 'Ruta 9 Panorámica';
  L.node('r5', 1880, -1060); L.node('r6', 1560, -1800);
  L.edge('e0', 'r5', 'highway', R9, [[1260, -575], [1560, -640], [1780, -800]]); L.edge('r5', 'r6', 'highway', R9, [[1850, -1340], [1740, -1590]]); L.edge('r6', 'r1', 'highway', R9, [[1300, -1940]]);
  L.edge('r1', 'r2', 'highway', R9, [[780, -2040], [520, -2085], [240, -2100], [-80, -2085]]);
  L.edge('r2', 'r3', 'highway', R9, [[-760, -2070], [-1150, -2070], [-1540, -2010], [-1870, -1850], [-2120, -1600], [-2260, -1290], [-2310, -1010]]);
  L.edge('r3', 'r4', 'highway', R9, [[-2270, -480], [-2250, -160], [-2270, 180]]);
  L.edge('r4', 'p-2', 'coastal', 'Paseo del Océano', [[-2270, 760], [-2170, 950], [-1990, coastZ(-1990) - 82]]);
  L.edge('g3,1', 'r3', 'mountain', 'Subida Dorada', [[-1960, -420], [-2060, -560], [-2170, -700]]);
  L.edge('g3,3', 'r4', 'mountain', 'Camino Poniente', [[-1950, 190], [-2060, 330], [-2170, 500]]);
  L.edge('n0', 'r2', 'mountain', 'Paso del Cóndor', [[-230, -900], [-330, -1010], [-480, -1040], [-560, -1140], [-470, -1250], [-310, -1270], [-230, -1380], [-300, -1500], [-460, -1540], [-590, -1630], [-560, -1770], [-440, -1850], [-400, -1960]]);
  L.edge('n1', 'r1', 'mountain', 'Garganta del Eco', [[500, -920], [620, -1010], [760, -1030], [840, -1130], [760, -1240], [620, -1290], [590, -1420], [700, -1520], [860, -1540], [960, -1640], [920, -1770], [980, -1880]]);
  L.edge('g1,0', 'n0', 'mountain', 'Balcón Norte', [[-1240, -720], [-1080, -830], [-900, -820], [-740, -900], [-560, -850], [-390, -800]]);
  // --- COSTA VIEJA: plaza, tres anillos y ocho radios ---
  const { x: tx, z: tz } = OLDTOWN, rr = [125, 300, 480], oldName = ['Calle del Reloj', 'Calle de los Faroles', 'Ronda Vieja'], spoke = ['Levante', 'del Faro', 'Real', 'de las Redes', 'del Puente', 'del Molino', 'del Convento', 'de la Feria'];
  const polar = (r: number, q: number): [number, number] => { const a = (q * Math.PI) / 4 + (r < 200 ? 0.12 : 0), w = r > 400 ? 0 : 7 * Math.sin(q * 2.3 + r); return [tx + (r + w) * Math.cos(a), tz + (r + w) * Math.sin(a)]; };
  const cut = new Set(['r1,1', 'r1,6', 's0,3', 's0,7', 's1,0', 's1,5']);
  rr.forEach((r, i) => { for (let k = 0; k < 8; k++) L.node(`t${i},${k}`, ...polar(r, k)); });
  rr.forEach((r, i) => { for (let k = 0; k < 8; k++) {
    if (!cut.has(`r${i},${k}`)) L.edge(`t${i},${k}`, `t${i},${(k + 1) % 8}`, i === 2 ? 'avenue' : 'street', oldName[i]!, [0.25, 0.5, 0.75].map((t) => polar(r, k + t)));
    if (i < 2 && !cut.has(`s${i},${k}`)) L.edge(`t${i},${k}`, `t${i + 1},${k}`, k % 4 === 2 ? 'avenue' : 'street', `Calle ${spoke[k]!}`);
  } });
  const COSTA = 'Costanera Vieja', cliff = (a: number, b: number, off = 78): [number, number][] => { const n = Math.max(2, Math.round((b - a) / 90)); return Array.from({ length: n - 1 }, (_, k) => { const x = a + ((b - a) * (k + 1)) / n; return [x, coastZ(x) - off]; }); };
  [2690, 3060, 3450].forEach((x, i) => L.node(`q${i}`, x, coastZ(x) - 78));
  L.edge('q0', 'q1', 'coastal', COSTA, cliff(2690, 3060)); L.edge('q1', 'q2', 'coastal', COSTA, cliff(3060, 3450));
  L.edge('t2,3', 'q0', 'street', 'Bajada de las Redes'); L.edge('t2,2', 'q1', 'avenue', 'Calle Real'); L.edge('t2,1', 'q2', 'street', 'Bajada del Faro');
  // --- Puente del Estuario, Autopista del Este, Ruta 12 y FALCON VALLEY ---
  L.node('s0', 2420, -985); L.node('s1', 3240, -960); L.node('s2', 4770, -790); L.node('s3', 4830, -330); L.node('s4', 4700, coastZ(4700) - 95); L.node('r7', 3300, -2080); L.node('a0', 3560, -330); L.node('a1', 4520, -470);
  L.edge('h3,1', 't2,4', 'highway', 'Puente del Estuario', [[1800, 318], [2000, 330], [2235, 335], [2440, 331]]);
  L.edge('t2,0', 's3', 'highway', 'Autopista del Este', [[3720, 325], [3960, 240], [4230, 60], [4520, -90], [4720, -210]]);
  L.edge('q2', 's4', 'coastal', COSTA, cliff(3450, 4700, 88));
  L.edge('s4', 's3', 'coastal', 'Punta del Faro', [[4850, 780], [4905, 520], [4870, 230], [4900, -60]]);
  const R12 = 'Ruta 12 del Valle';
  L.edge('r5', 's0', 'highway', R12, [[2060, -1035], [2240, -965]]); L.edge('s0', 's1', 'highway', R12, [[2690, -1035], [2970, -930]]);
  L.edge('s1', 's2', 'highway', R12, [[3560, -1040], [3950, -975], [4330, -1010], [4620, -930]]); L.edge('s2', 's3', 'highway', R12, [[4850, -560]]);
  L.edge('r6', 'r7', 'highway', 'Ruta 9 Norte', [[1800, -1960], [2150, -2060], [2700, -2105]]);
  L.edge('r7', 's2', 'highway', 'Ruta 9 Norte', [[3850, -2075], [4350, -1960], [4690, -1680], [4800, -1320], [4800, -1010]]);
  L.edge('s1', 'r7', 'mountain', 'Paso del Halcón', [[3200, -1090], [3090, -1180], [3130, -1310], [3290, -1370], [3400, -1480], [3330, -1610], [3180, -1680], [3170, -1820], [3270, -1930]]);
  L.edge('t2,6', 's1', 'mountain', 'Camino del Halcón', [[3075, -300], [2980, -430], [3090, -570], [3240, -690], [3200, -830]]);
  L.edge('t2,5', 's0', 'mountain', 'Vía del Molino', [[2640, -130], [2490, -270], [2590, -450], [2520, -620], [2390, -740], [2440, -870]]);
  L.edge('t2,7', 'a0', 'avenue', 'Av. del Aeródromo', [[3480, -130]]);
  L.edge('a0', 'a1', 'highway', 'Pista del Aeródromo', [0.2, 0.4, 0.6, 0.8].map((t) => [3560 + 960 * t, -330 - 140 * t] as [number, number]));
  L.edge('a1', 's3', 'mountain', 'Camino del Aeródromo', [[4640, -440], [4740, -350]]);
  L.edge('a1', 's2', 'mountain', 'Camino de las Eras', [[4560, -590], [4680, -690]]);
  // --- BRUMAL: ciudad del norte. Avenidas largas en S, pocos cruces y manzanas irregulares. ---
  const wav = (u: number, v: number): [number, number] => brumal(u, v + riverV(u)), via = (l: [number, number][]): [number, number][] => l.map(([u, v]) => wav(u, v)), nodesAt = (o: Record<string, [number, number]>): void => { for (const [k, [u, v]] of Object.entries(o)) L.node(k, ...wav(u, v)); };
  const roads = (l: [string, string, RoadClass, string, [number, number][]][]): void => { for (const [a, b, cls, name, q] of l) L.edge(a, b, cls, name, via(q)); };
  const GV = 'Gran Vía de Brumal', RN = 'Ribera Norte', RS = 'Ribera Sur', AB = 'Av. de la Bruma', RING = 'Circunvalación Brumal', MAL = 'Malecón del Lago', UNI = 'Paseo del Observatorio', FU = 'Av. de La Fundición';
  nodesAt({ kNW: [-985, -850], kN: [0, -880], eN: [1110, -300], eS: [1110, 250], kE: [1030, 640], kS: [0, 790], kSW: [-985, 770], wD: [-960, -520], wN: [-955, -150], wS: [-960, 180],
    a1: [-600, -120], a2: [-240, -135], a3: [140, -118], a4: [520, -140], a5: [860, -125], c1: [-430, -330], c2: [-120, -455], c3: [230, -400], c4: [470, -300], d1: [-640, -520], d2: [-330, -640], d3: [30, -640], d4: [400, -600], d5: [760, -540], h1: [-640, -740], h2: [480, -770],
    g1: [-580, 125], g2: [-230, 150], g3: [140, 125], g4: [520, 145], g5: [850, 130], p1: [-760, 430], p2: [-420, 360], p3: [-120, 480], p4: [-560, 650], q1: [180, 360], q2: [560, 400], q3: [850, 380], q4: [420, 600], q5: [800, 590] });
  roads([
    ['kNW', 'kN', 'highway', RING, [[-760, -905], [-500, -865], [-250, -905]]], ['kN', 'eN', 'highway', RING, [[260, -860], [520, -905], [800, -880], [1000, -760], [1060, -600], [1120, -450]]], ['eN', 'eS', 'highway', RING, [[1120, -160], [1130, 0], [1120, 130]]], ['eS', 'kE', 'highway', RING, [[1115, 380], [1080, 520]]], ['kE', 'kS', 'highway', RING, [[930, 760], [740, 800], [480, 785], [240, 815]]], ['kS', 'kSW', 'highway', RING, [[-250, 780], [-500, 815], [-760, 785]]],
    ['kSW', 'wS', 'coastal', MAL, [[-950, 620], [-975, 460], [-945, 320]]], ['wS', 'wN', 'coastal', MAL, [[-948, 90], [-945, 0], [-948, -80]]], ['wN', 'wD', 'coastal', MAL, [[-975, -270], [-940, -400]]], ['wD', 'kNW', 'coastal', MAL, [[-975, -640], [-960, -750]]],
    ['wN', 'a1', 'avenue', RN, [[-850, -165], [-720, -120]]], ['a1', 'a2', 'avenue', RN, [[-480, -125], [-360, -110]]], ['a2', 'a3', 'avenue', RN, [[-110, -155], [20, -110]]], ['a3', 'a4', 'avenue', RN, [[270, -112], [400, -150]]], ['a4', 'a5', 'avenue', RN, [[640, -115], [760, -140]]], ['a5', 'eN', 'avenue', RN, [[950, -130], [1040, -210]]],
    // Media luna del centro.
    ['a1', 'c1', 'avenue', GV, [[-590, -220], [-520, -290]]], ['c1', 'c2', 'avenue', GV, [[-340, -390], [-280, -470], [-200, -490]]], ['c2', 'c3', 'avenue', GV, [[-40, -400], [40, -320], [140, -330]]], ['c3', 'c4', 'avenue', GV, [[310, -445], [400, -410]]], ['c4', 'a4', 'avenue', GV, [[520, -220]]],
    ['a2', 'c2', 'avenue', 'Av. del Reloj', [[-230, -240], [-140, -330]]], ['a3', 'c3', 'street', 'Calle de los Libreros', [[150, -210], [230, -290]]], ['a2', 'c1', 'street', 'Calle del Teatro', [[-300, -210], [-350, -290]]], ['c4', 'a5', 'street', 'Calle Correo', [[600, -310], [740, -260], [820, -200]]],
    ['wD', 'd1', 'avenue', AB, [[-860, -560], [-750, -565]]], ['d1', 'd2', 'avenue', AB, [[-550, -490], [-450, -550]]], ['d2', 'd3', 'avenue', AB, [[-210, -700], [-90, -690]]], ['d3', 'd4', 'avenue', AB, [[140, -585], [270, -560]]], ['d4', 'd5', 'avenue', AB, [[520, -645], [650, -610]]], ['d5', 'eN', 'avenue', AB, [[880, -480], [980, -370]]],
    ['d1', 'c1', 'street', 'Calle Hollín', [[-600, -430], [-520, -370]]], ['d2', 'c2', 'street', 'Calle Imprenta Vieja', [[-290, -580], [-190, -540]]], ['d3', 'c3', 'street', 'Calle Estación', [[60, -540], [150, -480]]], ['d4', 'c4', 'street', 'Calle Tilos', [[430, -500], [510, -400]]], ['d5', 'a5', 'avenue', 'Av. del Este', [[800, -430], [770, -320], [850, -220]]], ['a1', 'd1', 'street', 'Calle del Vapor', [[-700, -210], [-770, -320], [-700, -430]]],
    ['d3', 'kN', 'avenue', 'Av. del Reloj', [[50, -720], [-10, -800]]], ['d1', 'h1', 'street', 'Cuesta de los Arces', [[-720, -600], [-720, -680]]], ['h1', 'd2', 'street', 'Cuesta de los Arces', [[-540, -800], [-440, -760], [-370, -700]]], ['d4', 'h2', 'street', 'Mirador del Bosque', [[380, -690], [420, -750]]], ['h2', 'd5', 'street', 'Mirador del Bosque', [[600, -800], [720, -730], [720, -630]]],
    // Ribera sur: universidad y parque al oeste, talleres al este.
    ['wS', 'g1', 'avenue', RS, [[-850, 190], [-710, 130]]], ['g1', 'g2', 'avenue', RS, [[-460, 125], [-340, 165]]], ['g2', 'g3', 'avenue', RS, [[-110, 125], [20, 145]]], ['g3', 'g4', 'avenue', RS, [[260, 115], [390, 150]]], ['g4', 'g5', 'avenue', RS, [[640, 135], [750, 115]]], ['g5', 'eS', 'avenue', RS, [[940, 150], [1030, 220]]],
    ['wS', 'p1', 'street', UNI, [[-880, 270], [-880, 380]]], ['p1', 'p2', 'avenue', 'Av. de la Universidad', [[-660, 460], [-540, 400]]], ['g1', 'p2', 'street', 'Calle Rectoría', [[-600, 220], [-500, 290]]], ['p2', 'p3', 'avenue', 'Av. de la Universidad', [[-320, 320], [-220, 370]]], ['g2', 'p3', 'street', 'Paseo de las Letras', [[-230, 240], [-130, 330], [-90, 410]]], ['p1', 'p4', 'street', UNI, [[-800, 540], [-740, 640], [-650, 690]]], ['p4', 'p3', 'street', UNI, [[-440, 715], [-310, 690], [-190, 600]]], ['p3', 'kS', 'avenue', 'Av. de la Universidad', [[-60, 560], [20, 620], [30, 710]]],
    ['g3', 'q1', 'avenue', FU, [[120, 210], [130, 290]]], ['p3', 'q1', 'street', 'Calle Crisol', [[-20, 470], [80, 420]]], ['q1', 'q2', 'avenue', FU, [[290, 370], [420, 340]]], ['q2', 'q3', 'avenue', FU, [[670, 440], [760, 420]]], ['q3', 'eS', 'avenue', FU, [[950, 340], [1030, 300]]], ['g4', 'q2', 'street', 'Calle Remache', [[500, 230], [570, 310]]], ['g5', 'q3', 'street', 'Calle Gas', [[890, 210], [890, 300]]],
    ['q1', 'q4', 'street', 'Calle de los Talleres', [[170, 460], [230, 560], [320, 610]]], ['q4', 'q2', 'street', 'Calle Yunque', [[500, 570], [530, 490]]], ['q4', 'q5', 'street', 'Calle de los Talleres', [[540, 625], [680, 600]]], ['q5', 'q3', 'street', 'Calle Gas', [[860, 520], [890, 450]]], ['q5', 'kE', 'avenue', 'Salida de los Talleres', [[880, 615], [950, 620]]],
  ]);
  for (const [n, s, name] of [['a1', 'g1', 'Puente de Hierro'], ['a3', 'g3', 'Puente de los Faroles'], ['a4', 'g4', 'Puente del Tranvía'], ['a5', 'g5', 'Puente del Este']] as const) { const A = L.nodes[L.id(n)]!, C = L.nodes[L.id(s)]!; L.edge(n, s, 'avenue', name, [0.25, 0.5, 0.75].map((t) => [A.x + (C.x - A.x) * t, A.z + (C.z - A.z) * t])); }
  // Lago Bruma: puente, carretera del sur y camino de los pinos.
  const shoreAt = (o: { u: number; v: number; ru: number; rv: number }, t: number, off: number): [number, number] => brumal(o.u + (o.ru + off) * Math.cos(t), o.v + (o.rv + off) * Math.sin(t)), arcs = (o: typeof LAKE, a: number, b: number, off: number, n: number): [number, number][] => Array.from({ length: n - 1 }, (_, k) => shoreAt(o, a + ((b - a) * (k + 1)) / n, off + (off === 125 && o === LAKE ? 12 : 22) * Math.sin((k + 1) * 2.1)));
  L.node('l1', ...shoreAt(LAKE, 3.72, 130)); L.node('l2', ...shoreAt(LAKE, Math.PI / 2, 110));
  L.edge('kNW', 'l1', 'highway', 'Puente del Lago', [brumal(-1230, -700), brumal(-1500, -600), brumal(-1900, -548), brumal(-2300, -540), brumal(-2650, -556)]);
  L.edge('l1', 'l2', 'mountain', 'Carretera del Lago', arcs(LAKE, 3.72, Math.PI / 2, 125, 13)); L.edge('l2', 'kSW', 'mountain', 'Carretera del Lago', arcs(LAKE, Math.PI / 2, 0.78, 125, 6));
  L.edge('l1', 'kNW', 'mountain', 'Camino de los Pinos', [...arcs(LAKE, 3.95, 5.15, 170, 8), brumal(-1330, -1010)]);
  // Embalse del este.
  L.node('v0', ...shoreAt(RESERVOIR, 2.42, 130)); L.edge('eS', 'v0', 'highway', 'Ruta 14 del Norte', [brumal(1330, 370), brumal(1650, 440), brumal(1950, 430)]);
  L.node('v1', ...shoreAt(RESERVOIR, -2.25, 140)); L.edge('v0', 'v1', 'mountain', 'Carretera del Embalse', arcs(RESERVOIR, 2.42, -2.25, 125, 12));
  L.edge('v1', 'eN', 'mountain', 'Carretera del Embalse', [brumal(2080, -400), brumal(1700, -470), brumal(1420, -400)]);
  L.edge('kN', 'v1', 'mountain', 'Ruta de las Cumbres', [brumal(60, -1010), brumal(230, -1090), brumal(420, -1060), brumal(600, -1150), brumal(830, -1190), brumal(1050, -1100), brumal(1230, -1160), brumal(1420, -1110), brumal(1560, -960), brumal(1760, -900), brumal(1900, -760)]);
  // --- TIERRAS ALTAS: la región entre las dos ciudades, con San Telmo en el cruce ---
  const AI = 'Autopista Interurbana', PN = 'Paso de la Niebla', PV = 'Paso de los Vientos', world = (o: Record<string, [number, number]>): void => { for (const [k, [x, z]] of Object.entries(o)) L.node(k, x, z); };
  world({ m1: [1090, -3180], m3: [1610, -3620], m2: [1560, -4300], s1: [1060, -3480], s2: [1290, -3560], s3: [1250, -3820], s4: [980, -3760], s5: [1125, -3655], s6: [1130, -4030], w1: [-760, -3350], w2: [-600, -4250], w3: [-2050, -4200], e1: [3280, -3420], e2: [3500, -4500] });
  L.edge('r1', 'm1', 'highway', AI, [[1050, -2250], [1190, -2500], [1240, -2750], [1140, -2980]]); L.edge('m1', 'm3', 'highway', AI, [[1280, -3310], [1500, -3420]]); L.edge('m3', 'm2', 'highway', AI, [[1680, -3850], [1660, -4100]]); L.edge('m2', 'kS', 'highway', AI, [[1450, -4550], [1280, -4850], [1230, -5200], [1310, -5600]]);
  const town: [string, string, RoadClass, string, [number, number][]][] = [['m1', 's1', 'avenue', 'Av. San Telmo', [[1040, -3320]]], ['s1', 's5', 'avenue', 'Av. San Telmo', [[1080, -3570]]], ['s5', 's3', 'avenue', 'Av. San Telmo', [[1180, -3750]]], ['s1', 's2', 'street', 'Calle de la Feria', [[1180, -3470]]], ['s2', 's3', 'street', 'Calle de las Bodegas', [[1350, -3690]]], ['s5', 's2', 'street', 'Calle Campanario', [[1210, -3590]]], ['s4', 's5', 'street', 'Calle Campanario', [[1050, -3720]]], ['s1', 's4', 'street', 'Calle Molino Alto', [[940, -3570], [925, -3670]]], ['s4', 's6', 'street', 'Calle Molino Alto', [[1000, -3910]]], ['s3', 's6', 'avenue', 'Av. San Telmo', [[1230, -3940]]], ['s6', 'm2', 'avenue', 'Av. San Telmo', [[1220, -4170], [1390, -4270]]]];
  for (const [a, b, cls, name, q] of town) L.edge(a, b, cls, name, q);
  L.edge('m3', 'e1', 'highway', 'Ruta 16 de los Viñedos', [[1870, -3560], [2130, -3680], [2420, -3650], [2700, -3500], [3000, -3510]]);
  L.edge('r2', 'w1', 'mountain', PN, [[-440, -2230], [-600, -2380], [-820, -2450], [-900, -2620], [-780, -2790], [-620, -2900], [-600, -3070], [-720, -3200]]); L.edge('w1', 'w2', 'mountain', PN, [[-880, -3500], [-940, -3700], [-800, -3880], [-750, -4080]]); L.edge('w2', 'l2', 'mountain', PN, [[-480, -4420], [-560, -4620], [-700, -4800], [-620, -5020]]);
  L.edge('w1', 's4', 'mountain', 'Camino Real', [[-560, -3400], [-330, -3550], [-120, -3520], [120, -3650], [350, -3600], [560, -3730], [780, -3720]]); L.edge('w2', 's6', 'mountain', 'Camino de la Laguna', [[-380, -4180], [-160, -4030], [100, -4100], [380, -4050], [640, -4160], [880, -4080]]);
  L.edge('w1', 'w3', 'mountain', 'Ruta del Poniente', [[-1080, -3380], [-1400, -3520], [-1700, -3480], [-1950, -3650], [-2090, -3900]]); L.edge('w3', 'w2', 'mountain', 'Camino de los Molinos', [[-1800, -4340], [-1500, -4270], [-1200, -4420], [-900, -4290]]); L.edge('w3', 'l1', 'mountain', 'Ruta del Poniente', [[-2100, -4500], [-1990, -4800], [-2070, -5150], [-2160, -5500], [-2220, -5900], [-2120, -6300]]);
  L.edge('r7', 'e1', 'mountain', PV, [[3310, -2230], [3450, -2370], [3600, -2480], [3570, -2660], [3380, -2760], [3250, -2900], [3330, -3060], [3440, -3190], [3370, -3320]]); L.edge('e1', 'e2', 'mountain', PV, [[3150, -3580], [3170, -3770], [3350, -3900], [3550, -4000], [3630, -4200], [3560, -4370]]); L.edge('e2', 'v0', 'mountain', PV, [[3400, -4700], [3480, -4950], [3620, -5200], [3580, -5500], [3420, -5750], [3480, -6050], [3600, -6300], [3540, -6560]]);
  L.edge('e1', 'e2', 'mountain', 'Vuelta de los Viñedos', [[3560, -3480], [3850, -3420], [4150, -3560], [4400, -3800], [4480, -4080], [4300, -4330], [4000, -4430], [3730, -4560]]);
  return L;
}
