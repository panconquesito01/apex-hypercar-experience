import type { EngineAudioProfile } from '@/shared/contracts';

/** Cómo responde cada auto. Ajuste artístico propio, guiado por su peso, motor y época; no son mediciones del auto real. */
export interface Feel {
  /** Rapidez de la dirección (1 = media). */ response: number; /** Ángulo máximo de las ruedas (rad). */ steer: number; /** Retención al soltar el acelerador (m/s²). */ coast: number; /** Reparto de freno adelante. */ brakeFront: number;
  /** Ángulo de derrape a fondo (rad). */ driftAngle: number; /** Rapidez con que la cola se va y vuelve. */ driftRate: number; /** Cuánto cierra la curva derrapando. */ driftPush: number;
  spring: number; damping: number; comHeight: number; /** Régimen del par máximo (0..1). */ torquePeak: number; /** Velocidad tope en primera (km/h). */ first: number;
}
/** Timbre del motor. `layout`: 0 = dos bancadas parejas, 1 = V8 de cigüeñal cruzado (borboteo), 2 = una sola bancada. */
export type Voice = Omit<EngineAudioProfile, 'idleRpm' | 'maxRpm'>;
interface Character { trait: string; engine: string; feel: Feel; voice: Voice }

const f = (response: number, steer: number, coast: number, brakeFront: number, driftAngle: number, driftRate: number, driftPush: number, spring: number, damping: number, comHeight: number, torquePeak: number, first: number): Feel => ({ response, steer, coast, brakeFront, driftAngle, driftRate, driftPush, spring, damping, comHeight, torquePeak, first });
/** cilindros, bancadas, turbo, silbido, brillo, tono, escape, cuerpo, aspereza, petardeo, zumbido, relación del zumbido */
const v = (cylinders: number, layout: 0 | 1 | 2, turbo: number, spool: number, brightness: number, pitch: number, pipe: number, growl: number, rasp: number, pops: number, whine = 0, whineRatio = 8): Voice => ({ cylinders, layout, turbo, spool, brightness, pitch, pipe, growl, rasp, pops, whine, whineRatio });

export const CHARACTER: Record<string, Character> = {
  ccx: { trait: 'Cola inquieta y dirección directa', engine: 'V8 con doble compresor', feel: f(1.05, 0.62, 1.5, 0.61, 0.6, 4.4, 0.42, 0.95, 0.95, 0.4, 0.66, 96), voice: v(8, 1, 0.12, 0.8, 0.62, 0.94, 1.18, 1.35, 0.95, 1.2, 0.85, 9.2) },
  'agera-rs': { trait: 'Equilibrado, noble en apoyo', engine: 'V8 biturbo', feel: f(1.06, 0.6, 1.3, 0.62, 0.54, 4.2, 0.43, 1.05, 1.02, 0.39, 0.62, 98), voice: v(8, 1, 0.95, 1, 0.58, 1, 1, 1.15, 0.85, 0.9) },
  'one-1': { trait: 'Pegado al suelo, poco derrape', engine: 'V8 biturbo de alta presión', feel: f(1.14, 0.6, 1.4, 0.63, 0.48, 4.6, 0.45, 1.16, 1.1, 0.37, 0.64, 100), voice: v(8, 1, 1, 1.18, 0.74, 1.05, 0.86, 0.95, 1.2, 1.3) },
  regera: { trait: 'Empuje continuo, fuerte retención eléctrica', engine: 'V8 biturbo con motores eléctricos', feel: f(0.94, 0.58, 2.1, 0.6, 0.55, 3.7, 0.42, 0.94, 1, 0.4, 0.3, 98), voice: v(8, 1, 0.7, 0.86, 0.4, 0.92, 1.24, 1.05, 0.55, 0.4, 0.9, 17.5) },
  cc850: { trait: 'Suave y ágil, derrapa con elegancia', engine: 'V8 biturbo de cigüeñal plano', feel: f(1.08, 0.63, 1.55, 0.61, 0.6, 4, 0.44, 0.92, 0.96, 0.39, 0.62, 90), voice: v(8, 0, 0.75, 0.92, 0.66, 0.97, 1.08, 0.95, 0.75, 0.8) },
  gemera: { trait: 'Pesado y estable, tracción en las cuatro', engine: 'V8 biturbo híbrido', feel: f(0.9, 0.59, 1.8, 0.63, 0.5, 3.5, 0.4, 1.02, 1.05, 0.42, 0.5, 92), voice: v(8, 0, 0.85, 0.78, 0.46, 0.88, 1.32, 1.2, 0.5, 0.35, 0.6, 14) },
  'jesko-attack': { trait: 'Dirección afilada y muchísimo apoyo', engine: 'V8 biturbo de cigüeñal plano, 8.500 rpm', feel: f(1.22, 0.62, 1.35, 0.63, 0.5, 5, 0.47, 1.2, 1.14, 0.36, 0.68, 94), voice: v(8, 0, 1, 1.28, 0.86, 1.06, 0.8, 0.7, 1.35, 1.5) },
  'jesko-absolut': { trait: 'Largo y sereno, hecho para la recta', engine: 'V8 biturbo de cigüeñal plano, escape largo', feel: f(0.96, 0.56, 0.95, 0.64, 0.52, 3.8, 0.4, 1.08, 1.12, 0.36, 0.7, 104), voice: v(8, 0, 1, 1.12, 0.76, 1.02, 0.95, 0.85, 1.05, 0.7) },
  'bmw-m3-e30': { trait: 'Ligero y juguetón, se corrige con dos dedos', engine: 'Cuatro cilindros atmosférico', feel: f(1.12, 0.66, 1.6, 0.6, 0.62, 5, 0.44, 0.84, 0.86, 0.45, 0.76, 62), voice: v(4, 2, 0, 1, 0.8, 1.04, 0.92, 0.7, 1.15, 0.7) },
  'bmw-m1': { trait: 'Clásico, avisa antes de irse de cola', engine: 'Seis en línea atmosférico', feel: f(0.92, 0.6, 1.5, 0.59, 0.58, 3.8, 0.41, 0.86, 0.88, 0.42, 0.72, 72), voice: v(6, 2, 0, 1, 0.76, 0.96, 1.12, 0.85, 0.85, 0.8) },
  'lamborghini-miura': { trait: 'Blando y traicionero, cola pesada', engine: 'V12 transversal con carburadores', feel: f(0.86, 0.58, 1.75, 0.56, 0.64, 3.4, 0.4, 0.76, 0.8, 0.43, 0.7, 84), voice: v(12, 0, 0, 1, 0.7, 0.93, 1.3, 0.95, 0.65, 1.7) },
  'lamborghini-countach': { trait: 'Dirección pesada, mucho agarre atrás', engine: 'V12 longitudinal con carburadores', feel: f(0.84, 0.54, 1.7, 0.58, 0.53, 3.5, 0.41, 0.94, 0.9, 0.38, 0.72, 82), voice: v(12, 0, 0, 1, 0.92, 0.98, 1.06, 1.25, 1.05, 1.9) },
  'bmw-i8': { trait: 'Dócil, regenera al soltar', engine: 'Tres cilindros turbo híbrido', feel: f(1, 0.6, 2.2, 0.62, 0.46, 3.8, 0.4, 0.96, 1.02, 0.4, 0.4, 66), voice: v(3, 2, 0.55, 1.35, 0.42, 1.12, 0.9, 0.9, 0.45, 0.15, 0.75, 21) },
  'bmw-m4-csl': { trait: 'Le encanta ir de costado', engine: 'Seis en línea biturbo', feel: f(1.15, 0.66, 1.35, 0.62, 0.66, 4.8, 0.47, 1.08, 1.06, 0.43, 0.55, 74), voice: v(6, 2, 0.8, 1.15, 0.66, 1, 0.88, 0.95, 1.1, 1.8) },
  'bmw-m3-gtr': { trait: 'Auto de circuito: muerde al entrar y sale cruzado', engine: 'V8 atmosférico de carreras, engranajes rectos', feel: f(1.24, 0.64, 1.75, 0.6, 0.6, 5.2, 0.46, 1.14, 1.08, 0.4, 0.74, 78), voice: v(8, 0, 0, 1, 1, 1.03, 0.84, 0.9, 1.3, 1.7, 0.95, 12.5) },
  'ferrari-f40': { trait: 'Espera el turbo; luego, agárrate', engine: 'V8 biturbo de los ochenta, soplido tardío', feel: f(1.1, 0.61, 1.45, 0.59, 0.64, 5.1, 0.42, 1.02, 0.92, 0.38, 0.78, 88), voice: v(8, 0, 1, 0.72, 0.72, 0.95, 0.94, 0.75, 1.25, 1.9) },
  'bmw-m5-cs': { trait: 'Grande, firme y muy seguro', engine: 'V8 biturbo de cigüeñal cruzado', feel: f(0.93, 0.6, 1.4, 0.64, 0.54, 3.7, 0.41, 1, 1.04, 0.46, 0.48, 70), voice: v(8, 1, 0.8, 0.95, 0.5, 0.9, 1.3, 1.5, 0.7, 1.4) },
  'ferrari-f50': { trait: 'Preciso y nervioso, casi un F1', engine: 'V12 atmosférico de competición', feel: f(1.2, 0.6, 1.95, 0.6, 0.52, 5.1, 0.43, 1.18, 1.05, 0.37, 0.8, 90), voice: v(12, 0, 0, 1, 1.08, 1.08, 0.78, 0.55, 1.35, 1.1) },
  'bugatti-eb110': { trait: 'Tracción total, imperturbable', engine: 'V12 con cuatro turbos', feel: f(0.97, 0.57, 1.35, 0.62, 0.47, 3.7, 0.4, 1, 0.98, 0.39, 0.66, 94), voice: v(12, 0, 0.95, 0.82, 0.62, 0.96, 1.1, 1, 0.7, 0.9) },
  'lamborghini-murcielago': { trait: 'Musculoso, pide manos firmes', engine: 'V12 atmosférico 6.5', feel: f(0.95, 0.57, 1.7, 0.61, 0.56, 3.9, 0.43, 1.06, 1, 0.39, 0.72, 92), voice: v(12, 0, 0, 1, 0.84, 0.9, 1.16, 1.4, 0.95, 1.6) },
  'ferrari-enzo': { trait: 'Entra en la curva sin dudar', engine: 'V12 atmosférico a 65°', feel: f(1.16, 0.6, 1.75, 0.61, 0.52, 4.6, 0.44, 1.12, 1.05, 0.37, 0.76, 92), voice: v(12, 0, 0, 1, 0.96, 1.04, 1.02, 0.7, 1, 0.9) },
  'lamborghini-aventador-svj': { trait: 'Feroz, gira más de lo que parece', engine: 'V12 atmosférico, escape corto', feel: f(1.1, 0.62, 1.6, 0.62, 0.56, 4.5, 0.47, 1.14, 1.08, 0.37, 0.76, 94), voice: v(12, 0, 0, 1, 0.92, 0.97, 0.82, 1.35, 1.4, 2) },
  'ferrari-daytona-sp3': { trait: 'Vuela de vueltas y cambia de apoyo rápido', engine: 'V12 atmosférico, 9.500 rpm', feel: f(1.18, 0.62, 1.8, 0.6, 0.57, 4.8, 0.45, 1.1, 1.04, 0.37, 0.82, 96), voice: v(12, 0, 0, 1, 1.12, 1.1, 0.74, 0.6, 1.2, 1.2) },
  'lamborghini-veneno': { trait: 'Rígido como un prototipo', engine: 'V12 atmosférico de carreras', feel: f(1.14, 0.58, 1.65, 0.63, 0.47, 4.4, 0.45, 1.24, 1.14, 0.35, 0.74, 96), voice: v(12, 0, 0, 1, 0.9, 1.03, 0.92, 1.05, 1.5, 1.4) },
  'ferrari-laferrari': { trait: 'Respuesta instantánea', engine: 'V12 híbrido de 9.250 rpm', feel: f(1.2, 0.61, 2, 0.6, 0.55, 4.9, 0.44, 1.12, 1.08, 0.36, 0.55, 96), voice: v(12, 0, 0, 1, 1, 1.03, 0.9, 0.9, 0.95, 0.9, 0.8, 15.5) },
  'bugatti-divo': { trait: 'Un gigante que aprendió a girar', engine: 'W16 con cuatro turbos', feel: f(1.02, 0.59, 1.3, 0.63, 0.51, 3.9, 0.45, 1.12, 1.1, 0.38, 0.45, 102), voice: v(16, 0, 1, 0.68, 0.52, 0.92, 1.12, 1.25, 0.75, 0.9) },
  'bugatti-chiron': { trait: 'Imponente, frena y gira con inercia', engine: 'W16 con cuatro turbos, 8.0', feel: f(0.88, 0.56, 1.1, 0.64, 0.49, 3.3, 0.39, 0.98, 1.06, 0.4, 0.42, 106), voice: v(16, 0, 1, 0.6, 0.42, 0.85, 1.34, 1.45, 0.5, 0.5) },
  'bugatti-centodieci': { trait: 'Firme y contundente', engine: 'W16 con cuatro turbos, 1.600 hp', feel: f(0.98, 0.58, 1.2, 0.63, 0.53, 3.7, 0.43, 1.08, 1.08, 0.38, 0.46, 104), voice: v(16, 0, 1, 0.76, 0.58, 0.95, 0.98, 1.1, 1, 1.2) },
  'bugatti-tourbillon': { trait: 'Fino y elástico, sin turbos', engine: 'V16 atmosférico híbrido', feel: f(1.1, 0.6, 1.85, 0.62, 0.53, 4.1, 0.44, 1.08, 1.1, 0.37, 0.7, 100), voice: v(16, 0, 0, 1, 0.98, 1.04, 0.86, 0.85, 1, 0.8, 0.5, 13) },
};
/** Manejo y voz neutros para patrullas y tráfico. */
export const PLAIN_FEEL: Feel = f(1, 0.6, 1.3, 0.62, 0.53, 4.2, 0.42, 1, 1, 0.42, 0.6, 60);
export const PLAIN_VOICE: Voice = v(8, 1, 0, 1, 0.6, 1, 1, 1, 1, 1);
