# Informe de pruebas

Fecha: 01-01-2027. Contra la compilación de producción servida en local.

| Tanda | Resultado |
|---|---|
| Tipos y lint | sin errores |
| Unidad e integración (`npm test`) | 2.960 de 2.960 |
| Navegador (`npm run test:e2e`) | 48 de 48 |
| Rendimiento (`npm run test:performance`) | 3 de 3 |
| Visuales (`npm run test:visual`) | 24 de 24, con referencias renovadas (abajo) |
| `npm run validate` (todo junto) | las 8 etapas pasan |
| Cinco jugadores a la vez (`tools/multiplayer/crew.mjs`) | sin errores ni repetidos; desfase p95 13 ms, error de posición p50 0,14 m y p95 3,0 m |
| Reto entre dos juegos reales (`tools/multiplayer/duel.mjs`) | ruta fija 5 de 5 y libre completas, sin errores |
| Consola en 9 tamaños de pantalla (`tools/career/shots.mjs`) | sin errores |

## Qué cubre cada tanda

- **Campaña:** partida nueva, requisitos incompletos y completos, derrotas, victorias repetidas, duelos en orden y avance del 15 a la corona (`tests/unit/career.test.ts`); primer duelo por el juego real con recarga (`tests/e2e/save.spec.ts`).
- **Rutas e IA:** la IA termina los trazados y los muros guía cierran cada recorrido (`tests/integration/courses*.test.ts`, `tests/unit/race-walls-*.test.ts`).
- **Autos:** aspiración, turbo, nitro, dependencias, clases y persistencia.
- **Economía:** 4 perfiles de jugador simulados; ninguno queda sin poder avanzar (`ECONOMY_BALANCE.md`).
- **Retos:** invitar, rechazar, caducar, cancelar, retraso de 90 y 180 ms, controles, abandono, reconexión, revancha y mensajes repetidos (`tests/unit/challenge.test.ts`).
- **Guardado:** una partida escrita por la versión publicada, no fabricada, abre con todo y conserva el original (`tests/fixtures/partida-v5.json`).

## Errores que encontraron las pruebas

| Error | Estado |
|---|---|
| Al comprar un auto, el garaje volvía a seleccionar el anterior | Corregido |
| En vertical, la pausa tapaba el aviso de girar el teléfono | Corregido |
| Tirón de 300 ms en persecuciones y GPS, ya presente en la versión publicada | Corregido |
| En el mapa de un teléfono horizontal, «Volver» quedaba cortado y los botones de zoom medían 19 px de alto | Corregido |
| Una tecla pulsada en el instante en que aparecía un reto se perdía | Corregido |

El simulador de retraso de `duel.mjs` y `crew.mjs` podía entregar mensajes en desorden, algo que una conexión real no hace, y dejaba algún reto colgado en la prueba. Se corrigió la herramienta; el juego no tenía ese error.

Tras la pasada completa solo cambió la escucha de teclas del reto (`src/ui/Duel.tsx`). Después se repitieron las pruebas de salas, teléfono, garaje, retos y campaña, no la tanda entera.

## Referencias visuales renovadas

Cambiaron a propósito: el auto inicial es el Beetle, el garaje es nuevo y el auto se encuadra distinto en exposición. Se compararon a la vista 12 referencias viejas y nuevas, sin regresiones en el mundo; las demás no se miraron una por una.

## Sin probar

- Personas: dificultad, ritmo de la campaña, sensación de los rivales y sonido.
- Un teléfono real, un mando físico y un lector de pantalla.
- Retos entre equipos distintos por internet. Requieren publicar: las dos partes necesitan esta versión.
- La campaña entera jugada de principio a fin: se probó por partes y con simulación.
