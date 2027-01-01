/** Ficha mecánica de fábrica de cada auto: qué motor es y cómo respira. Manda sobre el turbo, el sonido de soplado y las piezas compatibles. */
export type Aspiration = 'na' | 'turbo' | 'biturbo' | 'quad' | 'super';
export type Layout = 'I3' | 'I4' | 'I5' | 'I6' | 'I8' | 'F4' | 'F6' | 'V6' | 'VR6' | 'V8' | 'V10' | 'V12' | 'F12' | 'V16' | 'W16' | 'R2' | 'R4';
export interface Mechanics { layout: Layout; /** Litros. */ liters: number; aspiration: Aspiration; /** Apoyo eléctrico de fábrica (ninguno del catálogo es eléctrico puro). */ hybrid: boolean; /** Presión máxima estimada (bar) a partir de litros, potencia y época; 0 sin sobrealimentación. */ bar: number }

const M = (layout: Layout, liters: number, aspiration: Aspiration = 'na', bar = 0, hybrid = false): Mechanics => Object.freeze({ layout, liters, aspiration, hybrid, bar });
/** Arquitectura, cilindrada y aspiración son datos de fábrica; la presión es una estimación. */
export const MECHANICS: Readonly<Record<string, Mechanics>> = Object.freeze({
  'vw-beetle': M('F4', 1.5), 'vw-golf-mk1': M('I4', 1.6), 'vw-golf-r32': M('VR6', 3.2), 'vw-scirocco': M('I4', 2, 'turbo', 1.1), 'vw-golf-r': M('I4', 2, 'turbo', 1.5),
  'mazda-mx5-na': M('I4', 1.6), 'mazda-rx7-fc': M('R2', 1.3, 'turbo', 0.6), 'mazda-rx7-fd': M('R2', 1.3, 'biturbo', 0.7), 'mazda-rx8': M('R2', 1.3), 'mazda-787b': M('R4', 2.6),
  'toyota-ae86': M('I4', 1.6), 'toyota-celica-gt4': M('I4', 2, 'turbo', 0.9), 'toyota-mr2': M('I4', 2, 'turbo', 0.8), 'toyota-supra-mk4': M('I6', 3), 'toyota-gr-supra': M('I6', 3, 'turbo', 1.1), 'toyota-gr-yaris': M('I3', 1.6, 'turbo', 1.6), 'toyota-gr-corolla': M('I3', 1.6, 'turbo', 1.8),
  'nissan-240z': M('I6', 2.4), 'nissan-silvia-s15': M('I4', 2), 'nissan-300zx': M('V6', 3, 'biturbo', 0.7), 'nissan-350z': M('V6', 3.5), 'nissan-370z': M('V6', 3.7), 'nissan-gtr-r32': M('I6', 2.6, 'biturbo', 0.8), 'nissan-gtr-r33': M('I6', 2.6, 'biturbo', 0.8), 'nissan-gtr-r34': M('I6', 2.6, 'biturbo', 0.9), 'nissan-gtr-nismo': M('V6', 3.8, 'biturbo', 1.3),
  'mitsubishi-eclipse': M('I4', 2, 'turbo', 0.8), 'mitsubishi-3000gt': M('V6', 3, 'biturbo', 0.7), 'mitsubishi-evo-6': M('I4', 2, 'turbo', 1.2), 'mitsubishi-evo-8': M('I4', 2, 'turbo', 1.3), 'mitsubishi-evo-9': M('I4', 2, 'turbo', 1.3), 'mitsubishi-evo-10': M('I4', 2, 'turbo', 1.4),
  'subaru-brz': M('F4', 2.4), 'subaru-22b': M('F4', 2.2, 'turbo', 1), 'subaru-wrx-sti-06': M('F4', 2.5, 'turbo', 1), 'subaru-wrx-rowen': M('F4', 2, 'turbo', 1.3),
  'honda-civic-ek9': M('I4', 1.6), 'honda-integra-dc2': M('I4', 1.8), 'honda-s2000': M('I4', 2), 'honda-nsx-r': M('V6', 3), 'honda-civic-fl5': M('I4', 2, 'turbo', 1.5), 'acura-nsx-type-s': M('V6', 3.5, 'biturbo', 1.1, true),
  'lexus-is-f': M('V8', 5), 'lexus-lc-500': M('V8', 5), 'lexus-rc-f': M('V8', 5), 'lexus-lfa': M('V10', 4.8), 'lexus-lfa-nurburgring': M('V10', 4.8),
  'bmw-m1': M('I6', 3.5), 'bmw-m3-e30': M('I4', 2.5), 'bmw-m3-csl-e46': M('I6', 3.2), 'bmw-m3-gtr': M('V8', 4), 'bmw-m3-gtr-race': M('V8', 4), 'bmw-m3-e92': M('V8', 4), 'bmw-m5-e60': M('V10', 5), 'bmw-m4-csl': M('I6', 3, 'biturbo', 1.7), 'bmw-m4-gts': M('I6', 3, 'biturbo', 1.5), 'bmw-m5-cs': M('V8', 4.4, 'biturbo', 1.5), 'bmw-i8': M('I3', 1.5, 'turbo', 1.5, true),
  'audi-quattro-s1': M('I5', 2.1, 'turbo', 1.8), 'audi-rs2': M('I5', 2.2, 'turbo', 1.3), 'audi-rs4': M('V8', 4.2), 'audi-r8': M('V10', 5.2), 'audi-rs6': M('V8', 4, 'biturbo', 1.4), 'audi-rs7': M('V8', 4, 'biturbo', 1.4), 'audi-tt-rs': M('I5', 2.5, 'turbo', 1.35),
  'mercedes-300sl': M('I6', 3), 'mercedes-190e': M('I4', 2.5), 'mercedes-slr': M('V8', 5.4, 'super', 0.9), 'mercedes-c63-bs': M('V8', 6.2), 'mercedes-sls-bs': M('V8', 6.2), 'mercedes-clk-gtr': M('V12', 6.9), 'mercedes-gt-bs': M('V8', 4, 'biturbo', 1.7), 'mercedes-amg-one': M('V6', 1.6, 'turbo', 3.5, true),
  'porsche-911-rs-72': M('F6', 2.7), 'porsche-959': M('F6', 2.8, 'biturbo', 1), 'porsche-911-gt1': M('F6', 3.2, 'biturbo', 1.1), 'porsche-carrera-gt': M('V10', 5.7), 'porsche-918': M('V8', 4.6, 'na', 0, true), 'porsche-911-gt2-rs': M('F6', 3.8, 'biturbo', 1.55), 'porsche-911-gt3-rs': M('F6', 4),
  'ferrari-250-gto': M('V12', 3), 'ferrari-testarossa': M('F12', 4.9), 'ferrari-f40': M('V8', 2.9, 'biturbo', 1.1), 'ferrari-f50': M('V12', 4.7), 'ferrari-enzo': M('V12', 6), 'ferrari-laferrari': M('V12', 6.3, 'na', 0, true), 'ferrari-daytona-sp3': M('V12', 6.5), 'ferrari-458-speciale': M('V8', 4.5), 'ferrari-488-pista': M('V8', 3.9, 'biturbo', 1.4), 'ferrari-sf90': M('V8', 4, 'biturbo', 1.5, true), 'ferrari-f80': M('V6', 3, 'biturbo', 2.5, true),
  'lamborghini-miura': M('V12', 3.9), 'lamborghini-countach': M('V12', 3.9), 'lamborghini-diablo-gt': M('V12', 6), 'lamborghini-murcielago': M('V12', 6.5), 'lamborghini-gallardo': M('V10', 5.2), 'lamborghini-aventador-svj': M('V12', 6.5), 'lamborghini-aventador-sdc': M('V12', 6.5), 'lamborghini-veneno': M('V12', 6.5), 'lamborghini-centenario': M('V12', 6.5), 'lamborghini-sesto-elemento': M('V10', 5.2), 'lamborghini-huracan-sto': M('V10', 5.2), 'lamborghini-sian': M('V12', 6.5, 'na', 0, true), 'lamborghini-revuelto': M('V12', 6.5, 'na', 0, true),
  'mclaren-f1': M('V12', 6.1), 'mclaren-p1': M('V8', 3.8, 'biturbo', 1.4, true), 'mclaren-675lt': M('V8', 3.8, 'biturbo', 1.3), 'mclaren-720s': M('V8', 4, 'biturbo', 1.3), 'mclaren-765lt': M('V8', 4, 'biturbo', 1.45), 'mclaren-senna': M('V8', 4, 'biturbo', 1.5), 'mclaren-speedtail': M('V8', 4, 'biturbo', 1.5, true), 'mclaren-solus-gt': M('V10', 5.2), 'mclaren-w1': M('V8', 4, 'biturbo', 1.8, true),
  'pagani-zonda-c12': M('V12', 6), 'pagani-zonda-cinque': M('V12', 7.3), 'pagani-zonda-r': M('V12', 6), 'pagani-zonda-revolucion': M('V12', 6), 'pagani-huayra-bc': M('V12', 6, 'biturbo', 1.1), 'pagani-huayra-r': M('V12', 6), 'pagani-utopia': M('V12', 6, 'biturbo', 1.2),
  'aston-db5': M('I6', 4), 'aston-dbs': M('V12', 5.9), 'aston-one-77': M('V12', 7.3), 'aston-victor': M('V12', 7.3), 'aston-v12-vantage': M('V12', 5.2, 'biturbo', 1.1), 'aston-vulcan': M('V12', 7), 'aston-valkyrie': M('V12', 6.5, 'na', 0, true),
  'maserati-mc12': M('V12', 6), 'maserati-granturismo': M('V8', 4.7), 'maserati-mc20': M('V6', 3, 'biturbo', 1.6),
  'corvette-c2': M('V8', 7), 'camaro-ss-69': M('V8', 6.5), 'chevelle-ss': M('V8', 7.4), 'corvette-c6-zr1': M('V8', 6.2, 'super', 0.7), 'camaro-zl1': M('V8', 6.2, 'super', 0.65), 'corvette-c7-zr1': M('V8', 6.2, 'super', 0.95), 'corvette-c8-z06': M('V8', 5.5), 'corvette-c8-zr1': M('V8', 5.5, 'biturbo', 1.4),
  'mustang-boss-429': M('V8', 7), 'mustang-gt350r': M('V8', 5.2), 'mustang-gt500': M('V8', 5.2, 'super', 0.8), 'mustang-gtd': M('V8', 5.2, 'super', 0.9), 'ford-gt40': M('V8', 7), 'ford-gt': M('V6', 3.5, 'biturbo', 1.7), 'focus-rs': M('I4', 2.3, 'turbo', 1.4), 'ford-rs200': M('I4', 1.8, 'turbo', 1.7),
  'bugatti-atlantic': M('I8', 3.3, 'super', 0.4), 'bugatti-eb110': M('V12', 3.5, 'quad', 1.1), 'bugatti-veyron': M('W16', 8, 'quad', 1.2), 'bugatti-chiron': M('W16', 8, 'quad', 1.6), 'bugatti-divo': M('W16', 8, 'quad', 1.6), 'bugatti-centodieci': M('W16', 8, 'quad', 1.7), 'bugatti-voiture-noire': M('W16', 8, 'quad', 1.6), 'bugatti-bolide': M('W16', 8, 'quad', 1.7), 'bugatti-tourbillon': M('V16', 8.3, 'na', 0, true),
  ccx: M('V8', 4.7, 'super', 1.2), 'agera-rs': M('V8', 5, 'biturbo', 1.4), 'one-1': M('V8', 5, 'biturbo', 1.8), regera: M('V8', 5, 'biturbo', 1.4, true), cc850: M('V8', 5, 'biturbo', 1.4), gemera: M('V8', 5, 'biturbo', 1.5, true), 'jesko-attack': M('V8', 5, 'biturbo', 1.7), 'jesko-absolut': M('V8', 5, 'biturbo', 1.7),
});

/** Sobrealimentación tal como la usa la física. `gain`: parte de la potencia que depende de la presión. `rate`: qué tan rápido sopla. `from`: régimen (0..1) en el que despierta. */
export interface Induction { kind: 'na' | 'turbo' | 'super'; gain: number; rate: number; from: number; bar: number; /** La puso el jugador: el auto salió de fábrica sin ella. */ kit: boolean }
export const NO_BOOST: Induction = Object.freeze({ kind: 'na', gain: 0, rate: 0, from: 0, bar: 0, kit: false });
export function factoryInduction(m: Mechanics, year: number): Induction {
  if (m.aspiration === 'na') return NO_BOOST;
  if (m.aspiration === 'super') return Object.freeze({ kind: 'super', gain: 0.3, rate: 14, from: 0.08, bar: m.bar, kit: false });
  // Un turbo grande y antiguo tarda; dos chicos o uno moderno despiertan antes. El motor eléctrico tapa el hueco.
  const old = year < 1996, one = m.aspiration === 'turbo';
  return Object.freeze({ kind: 'turbo', gain: (one ? 0.36 : 0.32) * (m.hybrid ? 0.5 : 1), rate: old ? 2 : one ? 2.9 : m.aspiration === 'quad' ? 2.6 : 3.4, from: old ? 0.3 : one ? 0.22 : 0.18, bar: m.bar, kit: false });
}
export const ASPIRATION: Record<Aspiration, string> = { na: 'Atmosférico', turbo: 'Turbo', biturbo: 'Biturbo', quad: 'Cuatro turbos', super: 'Compresor' };
const SHAPE: Record<Layout, string> = { I3: '3 en línea', I4: '4 en línea', I5: '5 en línea', I6: '6 en línea', I8: '8 en línea', F4: 'Bóxer 4', F6: 'Bóxer 6', V6: 'V6', VR6: 'VR6', V8: 'V8', V10: 'V10', V12: 'V12', F12: '12 planos', V16: 'V16', W16: 'W16', R2: '2 rotores', R4: '4 rotores' };
export const engineLabel = (m: Mechanics): string => `${SHAPE[m.layout]} ${m.liters.toFixed(1).replace('.', ',')} L, ${ASPIRATION[m.aspiration].toLowerCase()}${m.hybrid ? ' híbrido' : ''}`;
/** Tráfico y patrullas: motor atmosférico corriente. */
export const PLAIN_MECH: Mechanics = M('V8', 5);
