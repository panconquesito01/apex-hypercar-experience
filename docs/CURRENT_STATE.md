# Estado actual (01-01-2027)

Juego completo y jugable: 163 autos de 22 marcas, multijugador por salas (hasta 8, red local), dos ciudades (Port Meridian y Brumal) unidas por Tierras Altas, 13 distritos, 253 pruebas, 15 rivales, persecuciones, garaje, progresión y guardado.

- Validación tras añadir autos y salas: tipos, lint, 202 pruebas de Vitest, recursos, 18 e2e, 4 visuales y 2 de rendimiento, por separado y todas correctas. `reports/tests/validation.json` es de la pasada conjunta anterior. La prueba prolongada de 15 min es anterior al último reequilibrio de rivales (solo cambió la IA de carrera).
- Rendimiento: 60 FPS a 1080p en calidad media con GTX 1650 (`docs/PERFORMANCE.md`).
- Revisión independiente: 12 hallazgos, todos corregidos (`reports/agents/revision-tecnica.md`).
- Multijugador probado con dos navegadores en este equipo; falta probarlo con dos equipos y con más de dos jugadores.
- Manejo rehecho; cada auto tiene carácter, voz de motor y ajustes propios (399 pruebas de Vitest y 33 de navegador).
- Sin verificar por una persona: audio (incluidas las 163 voces), mando, dificultad y sensación del manejo.
- Frenos más fuertes y mecánicas de persecución y liga nuevas (`docs/GAME_DESIGN.md`): cámara lenta, estructuras derribables, helicóptero, embestidores, refuerzos, escondites, incautación, requisitos, fichas, arrancones y peajes.
- Patrullas y camionetas de policía con modelos propios y minimapa circular. Última validación: 392 pruebas unitarias, 45 de integración, 34 de navegador, 4 visuales (dos referencias renovadas por el HUD nuevo) y 2 de rendimiento.
- Mapa ampliado (Costa Vieja y Falcon Valley), nitro y partículas nuevas, vías y casas apoyadas en el suelo, y preparación de drift por auto. Última validación: 473 pruebas unitarias, 51 de integración, 35 de navegador, 4 visuales y 2 de rendimiento (60 FPS, 1,87 M de triángulos).
- 62 autos nuevos (91 en total, diez marcas). Última validación: 1.020 pruebas de Vitest, 36 de navegador, 12 visuales y 2 de rendimiento (60 FPS). Recorrer los 91 en el garaje no acumula memoria ni compila materiales nuevos. Las fichas muestran «sin verificar» donde no hubo fuente.
- Teléfono: `src/shared/device.ts` decide si el dedo es el puntero principal; `src/ui/hud/Touch.tsx` escribe en `src/engine/input/touch.ts` y `Input` lo lee. Perfil `PHONE_GRAPHICS` («Automático» en un teléfono). Se prueba con emulación en `tests/e2e/phone.spec.ts`; falta un teléfono real.
- 72 autos nuevos (163 en total, 22 marcas; `drivetrain` admite `FWD`). Validado por partes el 29-12-2026: 1.600 pruebas de Vitest, 42 de navegador, 24 visuales y 2 de rendimiento. Recorrer los 163 en el garaje no acumula memoria (máx. 305 MB residentes) ni compila materiales nuevos. `dist` pesa 773 MB. Manejo y voces sin probar por una persona.
- Mapa al doble: Brumal (ciudad de calles curvas con río, lago, fábricas, campus y estadio) y Tierras Altas (San Telmo, viñedos, laguna, tres rutas) al norte de Port Meridian; 168 km de vías, 13 eventos nuevos. Terreno comprimido en `terrainCodec.ts` (3,5 MB). GPS con destino en el mapa (`src/gameplay/Gps.ts`).
- Lluvia rehecha con tope de 1.500 gotas y menos a más velocidad; salpicaduras de los autos; piso mojado sin quemarse; los efectos translúcidos ya no tocan la máscara alfa de los reflejos (`src/rendering/effects/mask.ts`: usar `KEEP_MASK` en cualquier efecto nuevo).
- Neblina con alcance: tapa lo que queda a ras del horizonte y permite no dibujarlo. Medido a 1080p en GTX 1650: la mitad de sectores en montaña, 0,4 ms menos en San Telmo y sin diferencia clara en el resto.
- Validación del 29-12-2026: 1.701 pruebas de Vitest, 43 de navegador (una rozó su límite con dos tandas a la vez y pasó sola), 24 visuales y 2 de rendimiento.
- Viñedos: `src/world/generation/vineyards.ts` (parcelas e hileras), props `vine`/`vinepost`/`cypress` y dos lotes `winery`. Arranque: `src/ui/boot/` va incrustado en el HTML por `tools/boot/plugin.ts`; `map.json` sale de `npm run world:generate`. Validación por partes del 29-12-2026: 1.706 pruebas de Vitest, 43 de navegador (siete fallaron con dos tandas a la vez; cuatro eran las fuentes del menú pedidas tarde, ya corregido, y todas pasaron al repetirlas), 24 visuales y 2 de rendimiento.
- Partida abierta con amigos: `src/net/Crowd.ts`, `src/ui/screens/Party.tsx`, pruebas en `tests/unit/party.test.ts` y `tests/e2e/party.spec.ts`. Probada con dos navegadores en este equipo.
- «Road to the Crown» terminada y publicada (01-01-2027): resumen en `CAREER_OVERHAUL_PROGRESS.md`, pruebas en `QA_REPORT.md`, mediciones en `PERFORMANCE_REPORT.md`.
