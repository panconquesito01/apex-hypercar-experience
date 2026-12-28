import type { DistrictId } from '@/shared/contracts';
import { noise2 } from '@/shared/random';
import type { RoadClass } from '../types';
import { coastZ, districtAt, OLDTOWN } from './natural';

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
    this.edges.push({ a: this.id(a), b: this.id(b), cls, name, via, elevated, district: cls === 'highway' || cls === 'ramp' ? 'expressway' : districtAt(mid[0], mid[1]) });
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
  return L;
}
