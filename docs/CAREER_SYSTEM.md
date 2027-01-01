# Modo carrera: «Road to the Crown»

Quince puestos entre una recién llegada o un recién llegado y Cénit, que se quedó con la corona y con el Jesko de Reina. La historia se cuenta en mensajes cortos que siempre se pueden saltar.

## Dónde está cada cosa

| Archivo | Papel |
|---|---|
| `src/gameplay/career/rivals.ts` | Quiénes son, cómo corren, qué piden y qué dejan |
| `src/gameplay/career/career.ts` | Reglas puras: qué está abierto, qué falta, qué pasa al ganar |
| `src/gameplay/career/story.ts` | Escenas |
| `src/gameplay/races/data.ts` + `catalog.json` | Pruebas y sus premios |
| `src/gameplay/progression/economy.ts` | Comprar, vender y fichas de rendimiento |
| `src/ui/screens/Career.tsx`, `src/ui/Story.tsx` | Liga y mensajes |

## Reglas

- Una etapa queda abierta desde que se llega a ella. Las anteriores se pueden repetir.
- Solo cuenta hacia el rival lo ganado en la etapa en curso, y cada prueba cuenta una vez.
- Los duelos se abren al cumplir carreras, retos y reputación, y se corren en orden.
- Las pruebas de marca o de clase dicen por qué no dejan entrar. Ninguna etapa depende de ellas.
- `nextGoal()` da siempre un siguiente paso concreto; lo usan el menú, la liga y el GPS.
- Al ganar la corona quedan las Leyendas.

## Agregar contenido

1. Trazar: `npx tsx --tsconfig tsconfig.json tools/career/bake-events.mts`.
2. Validar: `npx tsx --tsconfig tsconfig.json tools/career/validate-events.mts`.
3. Conducirlo: `npx vitest run tests/integration`.
4. Si cambia la física o el precio de algo: `tools/career/economy.mts` y `tools/career/docs.mts`.

Para revisar una ruta en el juego, abre con `?apexdebug`, pulsa F3 y activa **Ruta**: trazada por velocidad, controles, muros guía y, en magenta, horquillas cerradas, pendientes fuertes o pasos angostos. Muestra la prueba en curso o la más cercana. La vista solo existe en desarrollo o con `?apexdebug`; en la web publicada, sin ese parámetro, no aparece.
