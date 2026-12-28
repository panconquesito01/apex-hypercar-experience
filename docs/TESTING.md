# Pruebas

| Comando | Qué comprueba |
|---|---|
| `npm test` | Física, progresión, guardado, mundo, audio, interfaz y 19 trazados conducidos por la IA |
| `npm run test:e2e` | Flujo real en Chrome sobre la compilación; falla ante errores de consola, recursos rotos o peticiones externas |
| `npm run test:visual` | 35 capturas comparadas con `tests/visual/baseline` (`UPDATE_BASELINE=1` las renueva tras revisarlas) |
| `npm run test:performance` | Presupuestos en GPU dedicada; se omite con otra GPU |
| `node tools/benchmark/soak.mjs 15` | Estabilidad prolongada |
| `npm run validate` | Todo lo anterior salvo la prueba prolongada |

No cubierto: sonido escuchado, mando físico, lector de pantalla, otros navegadores y otras GPU.
