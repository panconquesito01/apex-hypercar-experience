# Laboratorio A/B (2026-12-28T06:45:41.066Z)

Misma posición, cámara, auto, clima (lluvia, 20:12) y tráfico congelado; tres pares A-B con calentamiento. Cada valor es la mediana del coste CPU+GPU de un fotograma sincronizado (se espera a la GPU), sin la cadencia del navegador; no equivale a 1/FPS. «Ruido» = mayor diferencia entre repeticiones iguales. Una ganancia dentro del ruido no se declara mejora.

| # | Técnica | con ms | sin ms | ganancia | ruido | draw calls con/sin | triángulos con/sin | GPU ms con/sin | Resultado |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Frustum culling | 9.3 | 9.93 | 0.63 | 0.2 | 126/206 | 595960/868424 | 6.47/6.62 | mejora medida |
| 2 | Occlusion culling | 9.4 | 9.57 | 0.17 | 0.3 | 126/140 | 595960/654326 | 6.31/6.24 | sin diferencia medible |
| 3 | Backface culling | 9.47 | 10.6 | 1.13 | 1.5 | 126/127 | 595960/596877 | 6.44/11.98 | sin diferencia medible |
| 4 | Distance culling | 9.53 | 9.93 | 0.4 | 0.3 | 126/126 | 595960/599284 | 6.34/6.49 | mejora medida |
| 5 | Small object culling | 9.47 | 9.73 | 0.26 | 0.7 | 126/126 | 595960/712288 | 6.36/6.54 | sin diferencia medible |
| 6 | Portal culling | — | — | — | — | — | — | — | NO APLICABLE: El garaje es una escena separada y los túneles son atravesables con la vista; no hay interiores con portales. |
| 7 | GPU instancing | 9.93 | 11.13 | 1.2 | 0.4 | 126/605 | 595960/595960 | 6.41/7.13 | mejora medida |
| 8 | Geometry batching | 9.97 | 9.6 | -0.37 | 0.8 | 126/162 | 595960/595960 | 6.59/6.69 | sin diferencia medible |
| 9 | LOD | 10 | 10.37 | 0.37 | 0.8 | 126/125 | 595960/623300 | 6.95/7.39 | sin diferencia medible |
| 10 | HLOD (malla completa a 900 m) | 10.1 | 10.13 | 0.03 | 0.6 | 126/171 | 595960/661760 | 6.87/6.97 | sin diferencia medible |
| 11 | Clustered lighting | — | — | — | — | — | — | — | NO APLICABLE: Hay como máximo 3 luces dinámicas; las farolas van horneadas en vértices, así que no existe lista de luces que agrupar. |
| 12 | Shadow caching | — | — | — | — | — | — | — | NO APLICABLE: No implementado: las cascadas siguen a la cámara y se redibujan cada fotograma. |
| 13 | Iluminación precalculada (farolas) | 9.9 | 12.23 | 2.33 | 1.2 | 126/126 | 595960/595960 | 9.02/78.35 | mejora medida |
| 14 | Object pooling | — | — | — | — | — | — | — | NO APLICABLE: Partículas, huellas y tráfico usan memoria fija por diseño; no existe variante sin reserva que comparar. |
| 15 | World streaming (región finita de 1200 m cargada) | 10.07 | 10.5 | 0.43 | 0.6 | 126/194 | 595960/696034 | 6.98/6.99 | sin diferencia medible |
| 16 | Physics LOD | 10.13 | 10.27 | 0.14 | 0.3 | 126/126 | 595960/595960 | 6.94/7.05 | sin diferencia medible |
| 17 | AI LOD | — | — | — | — | — | — | — | NO APLICABLE: El tráfico lejano se retira en vez de simplificarse; no hay niveles intermedios de IA. |
| 18 | Dynamic resolution | 10.1 | 10.13 | 0.03 | 0.2 | 126/126 | 595960/595960 | 6.73/6.6 | sin diferencia medible |
| 19 | Optimización de materiales | — | — | — | — | — | — | — | NO APLICABLE: Los cuatro materiales del mundo ya nacen unificados; separarlos exigiría otro motor de generación. |
| 20 | Reflejos optimizados (SSR activado) | 10.17 | 9.03 | -1.14 | 0.7 | 126/126 | 595960/595960 | 6.68/6.07 | cuesta tiempo (calidad o función) |
| 21 | Postprocesamiento | 10.03 | 7.3 | -2.73 | 1.2 | 126/126 | 595960/595960 | 6.48/4.28 | cuesta tiempo (calidad o función) |
| 22 | Precarga predictiva | — | — | — | — | — | — | — | NO APLICABLE: Se mide en ruta con tools/benchmark (sectores tardíos), no en una escena fija. |
| 23 | Shader precompilation | — | — | — | — | — | — | — | NO APLICABLE: Se mide en el arranque con tools/benchmark (peor fotograma al entrar al mundo). |
| 24 | Partículas | 10.17 | 10.17 | 0 | 0.3 | 126/126 | 595960/595960 | 6.52/6.61 | sin diferencia medible |

Errores de consola: 0
