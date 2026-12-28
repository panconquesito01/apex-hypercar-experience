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

## Multijugador
- `src/net/Hub.ts`: reglas de las salas, sin red ni DOM (se prueba con reloj falso). `tools/multiplayer/rooms-server.ts` lo conecta por WebSocket (`/__apex/salas`) dentro del servidor de Vite, en desarrollo y en la compilación.
- Cada cliente simula su auto y envía su estado 20 veces por segundo; los demás lo interpolan (`SnapshotBuffer`) y lo tratan como cuerpo cinemático (`RemoteCar`). Un choque solo empuja a quien lo siente en su equipo: no hay árbitro.
- El servidor decide salida, orden de llegada y anfitrión. El tiempo de carrera se acota con su reloj, para que un equipo lento no gane ventaja. No hay protección contra trampas más allá de eso.
- En línea no hay tráfico, policía, rivales de IA ni reputación, y ni la pausa ni perder el foco detienen la simulación.
- Seguridad: solo loopback salvo `APEX_LAN=1`; se exige que la página venga del mismo servidor abierto por IP, mensajes de hasta 4 KB, límite de frecuencia y validación de cada campo. La ruta que cambia la gráfica solo responde a este equipo.
