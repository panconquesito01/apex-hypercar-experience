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
- `src/net/Hub.ts`: reglas de las salas, sin red ni DOM (se prueba con reloj falso). `tools/multiplayer/rooms-server.ts` lo conecta por WebSocket (`/api/salas`) dentro del servidor de Vite; en la web publicada (Vercel) lo hace la función `api/salas.js`, que genera `tools/multiplayer/build-api.mjs`.
- Vercel corta cada conexión a los 5 minutos: el cliente abre otra a los 230 s y retoma su lugar con una clave. Un corte inesperado guarda el lugar 20 s; si el servidor se reinició, la sala se levanta de nuevo con el mismo código, en espera.
- Las salas viven en la memoria de una instancia. Vercel abre copias extra cuando varios entran a la vez: si a una conexión le toca una copia sin la sala, responde `miss` y el cliente vuelve a marcar (hasta 12 veces). La lista de salas abiertas solo muestra las de la copia que atiende. Con mucho tráfico haría falta un almacén compartido (Redis).
- Cada cliente simula su auto y envía su estado 20 veces por segundo; los demás predicen dónde está en ese instante (`SnapshotBuffer`: velocidad, aceleración y giro; la corrección se disuelve en ~0,1 s) y lo tratan como cuerpo cinemático (`RemoteCar`). Un choque solo empuja a quien lo siente en su equipo: no hay árbitro.
- Todos fechan con el reloj del servidor (`Online.tune`/`heard`, por ida y vuelta del `ping`), y la fecha es la del paso de física, no la del envío. Frenar, nitro y freno de mano se envían en el acto. `tools/multiplayer/crew.mjs` abre varios juegos a la vez con la red de producción simulada y mide retraso, error, temblor y duplicados.
- `hello.who` identifica al navegador (al azar, no se muestra): quien vuelve ocupa su lugar caído en vez de salir repetido.
- El servidor decide salida, orden de llegada y anfitrión. El tiempo de carrera se acota con su reloj, para que un equipo lento no gane ventaja. No hay protección contra trampas más allá de eso.
- En línea no hay tráfico, policía, rivales de IA ni reputación, y ni la pausa ni perder el foco detienen la simulación.
- Seguridad: solo loopback salvo `APEX_LAN=1`; se exige que la página venga del mismo servidor abierto por IP, mensajes de hasta 4 KB, límite de frecuencia y validación de cada campo. La ruta que cambia la gráfica solo responde a este equipo.

### Partida abierta
- Sala con `config.live`: siempre en `roam`, sin sala de espera; solo acepta `s`, `w`, `hit`, `here`, `leave`, `config`, `kick` y `chat`. `here` dice si el jugador está en la calle; el cliente lo repite hasta que el servidor coincide (`Online.settle`).
- `Online.active` = sala clásica (juego en modo en línea). `Online.linked` = partida abierta y en la calle: el juego sigue siendo el de un jugador.
- `src/net/Crowd.ts`: de los que están a menos de 360 m, el que llegó primero simula el tráfico y los demás lo siguen (`TrafficSystem.feed`); a más de 460 m, o si deja de mandar 1,3 s (pausa, pestaña oculta), cada uno adopta los autos que tenía (`adopt`). Cada quien comparte además sus patrullas. El servidor no reenvía tráfico a más de 650 m.
- La hora y el clima son los del anfitrión. Los eventos son individuales: los amigos ven tu auto, no a tus rivales.
