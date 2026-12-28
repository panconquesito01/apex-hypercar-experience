# Estado actual (28-12-2026)

Juego completo y jugable: 29 autos de cinco marcas, multijugador por salas (hasta 8, red local), 6 distritos, 20 eventos, 6 rivales, persecuciones, garaje, progresión y guardado.

- Validación tras añadir autos y salas: tipos, lint, 202 pruebas de Vitest, recursos, 18 e2e, 4 visuales y 2 de rendimiento, por separado y todas correctas. `reports/tests/validation.json` es de la pasada conjunta anterior. La prueba prolongada de 15 min es anterior al último reequilibrio de rivales (solo cambió la IA de carrera).
- Rendimiento: 60 FPS a 1080p en calidad media con GTX 1650 (`docs/PERFORMANCE.md`).
- Revisión independiente: 12 hallazgos, todos corregidos (`reports/agents/revision-tecnica.md`).
- Multijugador probado con dos navegadores en este equipo; falta probarlo con dos equipos y con más de dos jugadores.
- Manejo rehecho; cada auto tiene carácter, voz de motor y ajustes propios (362 pruebas de Vitest y 31 de navegador).
- Sin verificar por una persona: audio (incluidas las 29 voces), mando, dificultad y sensación del manejo.
