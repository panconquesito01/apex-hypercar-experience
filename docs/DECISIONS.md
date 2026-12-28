# Decisiones

| # | Decisión | Motivo |
|---|---|---|
| 1 | WebGL2 en vez de WebGPU | El posproceso y los materiales usan GLSL y la GTX 1650 ya cumple el objetivo con margen; migrar exigiría reescribirlos en TSL sin una necesidad medida |
| 2 | Suelo analítico, sin colisionador de terreno | Evita costuras entre sectores y permite conducir antes de que llegue la malla |
| 3 | WebP en vez de KTX2 | La memoria estimada (unos 200 MB) queda muy lejos del límite; no hacía falta comprimir en GPU a costa de otro transcodificador |
| 4 | Farolas horneadas por vértice | Miles de luces a costo fijo; hace innecesaria la iluminación por clústeres |
| 5 | Oclusión en CPU por horizonte | Sin latencia de consultas GPU; menos de 1 ms |
| 6 | Rapier solo para choques | Los neumáticos arcade necesitan control directo |
| 7 | Pruebas contra la compilación | La recarga en caliente interrumpía ejecuciones largas |
| 8 | El CPU real es i5-10300H, no el i5-1334U del encargo | Las mediciones corresponden al equipo detectado |
| 9 | La GPU se elige reabriendo Chrome desde el servidor local | Una página no puede elegirla y Chrome en Windows ignora `powerPreference`; los indicadores de arranque sí funcionan (medido). El servidor solo acepta peticiones de la propia página y nunca fuerza el cierre |
