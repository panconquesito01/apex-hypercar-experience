# Rendimiento

Equipo: GTX 1650 4 GB, i5-10300H, 1920×1080, calidad media, resolución dinámica desactivada. Datos completos en `reports/benchmarks/`.

- **A 60 Hz**: los diez escenarios promedian 60 FPS; P99 entre 17.4 y 18.7 ms, un tirón en total, CPU ≈4 ms, GPU ≈6–7 ms.
- **Sin límite**: 114–160 FPS de promedio, pero con 0–26 cuadros de más de 33 ms por muestra. A 60 Hz no aparecen; la causa no está confirmada. Por eso no se anuncia una cifra «estable» por encima de 60.
- **Memoria de GPU**: ≈250 MB, estimada sumando texturas y geometría. WebGL no permite medirla.

## Comparación A/B
Mediana del coste de un cuadro sincronizado, tres pares por técnica (`ab.md`).

| Técnica | Con | Sin | Veredicto |
|---|---|---|---|
| Farolas precalculadas | 9.90 ms | 12.23 ms | mejora medida |
| Instancias en GPU | 9.93 ms | 11.13 ms | mejora medida (126 frente a 605 draw calls) |
| Frustum culling | 9.30 ms | 9.93 ms | mejora medida |
| Distance culling | 9.53 ms | 9.93 ms | mejora medida |
| Oclusión, LOD, HLOD, backface, lotes, objetos pequeños, streaming | — | — | sin diferencia medible en esta escena; reducen draw calls o triángulos |
| Precompilación | 1.2 s de entrada | 5.1 s | mejora medida |
| Precarga predictiva | 0.05 % de sectores tarde | 0.05 % | sin diferencia medible |
| Posproceso / SSR | 10.03 / 10.17 ms | 7.30 / 9.03 ms | cuestan 2.7 y 1.1 ms; se conservan por calidad |

`npm run benchmark` repite todo. El diagnóstico F3 muestra los mismos valores en vivo.

## Congelamiento al anochecer (corregido)
La prueba prolongada promedió 48 y 54 FPS en dos muestras pese a un P99 de 17 ms. Midiendo cuadro a cuadro aparecieron pausas de 2.0 a 3.6 s: al ocultarse el sol se desactivaba `castShadow` y three.js recompilaba 23 programas. Ahora se congela el mapa de sombras sin cambiar el estado de la luz; el peor cuadro al cruzar el ocaso es de 20 ms. `tests/performance` lo vigila.

## Cambio de auto en el garaje (28-12-2026)
El 95 % de la espera era compilar shaders dentro del cuadro (`getProgramInfoLog`), no la descarga: los GLB traían 34 combinaciones de material. `canon()` en `VehicleVisual.ts` las reduce y `swatches()` las compila al inicio.

| GTX 1650, Chrome sin caché previa | Antes | Ahora |
|---|---|---|
| Mediana hasta ver el auto | 3491 ms (9 autos, web publicada) | 70 ms (29 autos, local) |
| Mediana del peor cuadro | 3331 ms | 35 ms |
| GPU por cuadro en la calle | 5.7 ms | 5.8 ms |

## Arranque y viñedos (29-12-2026)
Local, GTX 1650, hasta ver el menú: 7,8–8,8 s antes y 6,1–6,2 s ahora (tres pasadas). El mundo y el auto se cargan a la vez y los shaders del posproceso se compilan en paralelo.

| GPU por cuadro a 1080p | Sin vides | Con vides |
|---|---|---|
| Vuelta de los Viñedos | 8,2 ms | 9,8 ms |
| Ruta 16 | 8,3 ms | 9,5 ms |
| Bodega | 9,4 ms | 10,9 ms |
