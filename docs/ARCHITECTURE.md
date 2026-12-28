# Arquitectura

`src/main.ts` monta la interfaz React y crea `Game` (`src/game/Game.ts`), la única raíz de composición: posee los sistemas, el bucle y la implementación de `GameApi`.

| Capa | Archivos | Responsabilidad |
|---|---|---|
| Contratos | `shared/contracts.ts` | Tipos entre juego, interfaz y audio |
| Mundo | `world/generation` (herramienta), `world/roads`, `world/streaming`, `world/props` | Red vial analítica, sectores de 128 m generados en workers |
| Física | `physics/PhysicsWorld`, `VehicleBody` | Rapier, suspensión y neumáticos propios |
| Render | `rendering/core`, `materials`, `sky`, `postprocessing`, `visibility`, `effects`, `garage` | WebGL2, cuatro materiales, posproceso propio |
| Juego | `gameplay/{traffic,police,races,progression}`, `ai/PathDriver` | Tráfico, policía, carreras, economía, guardado |
| Interfaz | `ui/` | React + zustand; el HUD escribe DOM/canvas sin pasar por React |
| Diagnóstico | `engine/diagnostics` | Vistas F3 y laboratorio A/B |

**Fotograma**: entrada → simulación a 1/120 s con acumulador (máx. 10 pasos) → interpolación → cámara → streaming → visibilidad → pools → render → HUD → audio.

**Flujo de datos**: el juego publica estado lento en `useUi` y datos por fotograma en el objeto mutable `hudFrame`; la interfaz solo llama a `GameApi`.
