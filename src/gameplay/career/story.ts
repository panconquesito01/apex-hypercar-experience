/** La historia se cuenta en mensajes cortos que siempre se pueden saltar. Cada escena aparece una sola vez. */
import { RIVALS, rivalAt } from './rivals';
export interface Line { who: string; text: string }
export interface Scene { id: string; title: string; lines: Line[] }
const S = (id: string, title: string, ...l: [string, string][]): Scene => ({ id, title, lines: l.map(([who, text]) => ({ who, text })) });
export const INTRO = S('intro', 'Road to the Crown',
  ['Mila', 'Llegaste. Con esas maletas y sin auto, pero llegaste.'],
  ['Mila', 'Desde que el puente unió las dos ciudades, quince personas deciden quién corre y quién mira. APEX ELITE.'],
  ['Mila', 'El número uno se llama Cénit. Aprendió en este taller. Se fue la noche que ganó y no volvió ni por su caja de herramientas.'],
  ['Mila', 'No puedo darte mucho: elige uno de estos tres. El resto te lo ganas.']);
/** Lo que se cuenta al abrir cada etapa (además de la presentación del rival). */
const BEATS: Record<number, [string, string][]> = {
  15: [['Mila', 'Lince guarda la puerta: gana dos carreras y un reto, y tendrá que atenderte.']],
  14: [['Mila', 'Ya tienes número. Ahora te van a mirar distinto.'], ['Control', 'APEX ELITE registra un cambio en el puesto 15.']],
  13: [['Mila', 'Con lo que ganes, mira el taller antes que el concesionario. Un auto chico bien armado muerde.']],
  12: [['Mila', 'Índigo no corre: interpreta. Practica de costado.']],
  11: [['Mila', 'Atlas vive en la autopista. Ahí manda la punta. Revisa las marchas.']],
  10: [['Mila', 'La del diez es Aurelia. Ella armó todo esto. Trátala con respeto y gánale igual.']],
  9: [['Reina Meridian', 'La noche que perdí, mi auto frenó solo en la última recta. Nunca lo dije en voz alta.'], ['Mila', 'Ese auto lo revisé yo. Dame tiempo.']],
  8: [['Mila', 'Encontré la pieza. Alguien le puso un limitador al Jesko. Sé quién sabía soldar así.']],
  7: [['Control', 'Las apuestas sobre el número nuevo se cerraron. Nadie quiso apostar en contra.']],
  6: [['Mila', 'Martillo es ruda, pero honesta. Si te choca, es cariño.']],
  5: [['Halcón', 'Torre a novato: tengo grabaciones de aquella noche. Gáname y son suyas.']],
  4: [['Mila', 'Escuché la grabación. Cénit no puso el limitador. Lo supo después, y se quedó callado con la corona puesta.'], ['Reina Meridian', 'Eso es peor.']],
  3: [['Mila', 'Tres. No pensé que iba a volver a decir ese número en este taller.']],
  2: [['Eclipse', 'El limitador se lo puse yo. Quería que perdieran los dos. Me salió a medias.'], ['Mila', 'Cuatro veces a una décima de él… y nunca se lo dijo.']],
  1: [['Cénit', 'Ya sabes todo. Entonces sabes que no me queda otra cosa más que ganar bien, por una vez.'], ['Mila', 'Cinco duelos. Recta, derrape, distancia, resistencia y el centro. Todo lo que te enseñé. Y una cosa que no: diviértete.']],
};
export const stageScene = (rank: number): Scene | null => { const r = rivalAt(rank); return r ? { id: `etapa-${rank}`, title: `Puesto ${rank}: ${r.alias}`, lines: [...(BEATS[rank] ?? []).map(([who, text]) => ({ who, text })), { who: r.alias, text: r.lines.intro }] } : null; };
export const duelScene = (rivalId: string, duel: number): Scene | null => { const r = RIVALS.find((x) => x.id === rivalId), t = r?.lines.pre[duel]; return r && t ? { id: `duelo-${rivalId}-${duel}`, title: `${r.alias} · Duelo ${duel + 1} de ${r.need.duels}`, lines: [{ who: r.alias, text: t }] } : null; };
export const beatenScene = (rank: number): Scene | null => { const r = rivalAt(rank); return r ? { id: `vencido-${rank}`, title: `Le quitaste el puesto ${rank} a ${r.alias}`, lines: [{ who: r.alias, text: r.lines.lose }] } : null; };
export const CROWN = S('corona', 'La corona', ['Cénit', 'Toma. Pesa menos de lo que parece.'], ['Reina Meridian', 'Por primera vez en tres años, la lista dice la verdad.'], ['Mila', 'Tu nombre está en la pared, al lado del suyo. Volvió por la caja de herramientas. Se quedó a tomar café.'], ['Control', 'APEX ELITE tiene un nuevo número uno. Las Leyendas quedan abiertas.']);
/** Reacción corta tras perder un duelo. */
export const taunt = (rivalId: string): string => RIVALS.find((x) => x.id === rivalId)?.lines.win ?? '';
/** Consejos del principio: aparecen mientras se conduce, una vez cada uno. */
export const TIPS: { id: string; text: string; touch: string }[] = [
  { id: 'tip-drive', text: 'W o ↑ acelera, S o ↓ frena. A y D giran.', touch: 'El pedal derecho acelera, el izquierdo frena. Desliza el pulgar izquierdo para girar.' },
  { id: 'tip-hand', text: 'Espacio es el freno de mano: un toque al entrar a una curva cerrada.', touch: 'Toca el freno de mano al entrar a una curva cerrada.' },
  { id: 'tip-map', text: 'M abre el mapa. Elige una prueba y el GPS te lleva.', touch: 'Abre el mapa, elige una prueba y el GPS te lleva.' },
  { id: 'tip-event', text: 'Acércate a un haz de luz y pulsa Enter para empezar.', touch: 'Acércate a un haz de luz y toca el aviso para empezar.' },
];
