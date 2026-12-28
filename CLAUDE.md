# APEX — HYPERCAR EXPERIENCE

Juego web 3D de carreras en mundo abierto con salas multijugador (three.js + Rapier + React + ws). Todo el texto visible va en español latino.

## Al retomar
1. Lee `MASTER_PROMPT.md` (requisitos completos; sus restricciones siguen vigentes).
2. Ejecuta `npm run status` y lee `docs/CURRENT_STATE.md`, `docs/NEXT_TASK.md` y `docs/KNOWN_ISSUES.md`.
3. Inspecciona el código antes de cambiarlo; comprueba los últimos resultados en `reports/`.
4. Continúa por la primera tarea no terminada de `.apex/tasks.json`. No reinicies el proyecto ni repitas auditorías cuyo hash no haya cambiado.

## Prohibiciones
- **Blender, en cualquier forma** (escritorio, MCP, bpy, CLI, dependencias que lo invoquen).
- Escribir en `D:\Sistema\Downloads\AUTOS` (todas las marcas): los GLB originales son de solo lectura.
- Publicar el proyecto o subir los modelos fuera de `github.com/panconquesito01/apex-hypercar-experience` (único destino autorizado por el usuario, 2026-12-28), usar CDN en ejecución, servicios de pago o audio de terceros.
- Sustituir los autos por primitivas. Marcar PASS algo no probado. Presentar estimaciones como mediciones.

## Comandos
`npm run dev` (5273) · `npm run build` · `npm run preview` (5274) · `npm test` · `npm run test:e2e|test:visual|test:performance` (contra la compilación) · `npm run benchmark` · `npm run validate` · `npm run checkpoint` · `npm run status`

## Lo que no es evidente
- Chrome usa la GPU Intel por defecto en este equipo; mide siempre con `--force_high_performance_gpu` (`tools/shared/browser.mjs`).
- Ejes: metros, +Y arriba, +Z adelante del auto, +X = izquierda. Dirección positiva = izquierda; desplazamiento lateral positivo = derecha del sentido a→b.
- El suelo es analítico (`RoadNetwork.ground`); Rapier solo resuelve autos contra cajas y entre sí.
- El canal alfa del destino de escena es una máscara: 1 normal, 0.5 vehículo (sin desenfoque), 0.66–0.98 espejo mojado (SSR).
- `?apexdebug` expone `window.__apex` (piloto automático, avance rápido, cámara libre, laboratorio) también en producción.
- `tests/integration/courses.test.ts` conduce los trazados en Node en segundos: úsalo tras tocar física, IA o calles.
