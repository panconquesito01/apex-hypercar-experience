# Rendimiento: antes y después

Equipo: GeForce GTX 1650, 1920×1080, calidad media, Chrome con la gráfica dedicada forzada. «Antes» es el commit `30b163f` compilado en otra carpeta; «Ahora», esta versión. Las dos se miden en el mismo equipo, alternadas, con `node tools/benchmark/career-ab.mjs <antes> <ahora> 3`. Datos completos en `reports/performance/carrera-antes-ahora.json`.

## Medianas de tres vueltas

| Medida | Antes | Ahora |
|---|---|---|
| Carga hasta el menú | 9,097 ms | 10,199 ms |
| Descarga inicial | 8.36 MB | 8.41 MB |
| Preparación en segundo plano | 9,071 ms | 9,221 ms |
| Abrir el garaje | 103 ms | 50 ms |
| Cambiar de auto | 179 ms | 162 ms |
| Cambio de auto más lento | 212 ms | 176 ms |
| Peor cuadro en el garaje | 73 ms | 71 ms |
| Entrar al mundo | 762 ms | 737 ms |
| Cuadros por segundo | 59.9 | 60.0 |
| Cuadro p95 | 16.9 ms | 16.8 ms |
| Cuadro p99 | 16.9 ms | 16.9 ms |
| Llamadas de dibujo | 266 | 269 |
| Triángulos | 1,510,512 | 1,503,727 |
| Memoria de GPU | 380 MB | 380 MB |
| Memoria de JavaScript | 36.5 MB | 37.0 MB |

Lectura honesta: los cuadros por segundo ya estaban en el tope de 60 Hz y ahí siguen. Mejora abrir el garaje. La carga no mejoró: en tres tandas distintas dio 8,7 → 9,4 s, 9,8 → 9,0 s y 9,1 → 10,2 s, así que no hay una diferencia clara y, si la hay, es a peor. El resto cabe en la variación entre vueltas. Memoria y descarga suben muy poco por la campaña y el catálogo.

## El tirón de las persecuciones

La versión publicada se congelaba unos 300 ms al empezar una persecución (4 de 4 intentos) y al activar el GPS. Tenía dos causas:

1. Los paneles entraban con `transform` sobre el lienzo 3D, lo que obliga al navegador a crear una capa nueva. Ahora entran solo con opacidad.
2. Una traza de Chrome mostró al proceso de gráfica compilando un sombreador de la interfaz la primera vez que se pintaba cierto estado del medidor. `src/ui/hud/Rehearsal.tsx` pinta esos estados una vez, casi transparentes, durante los primeros 2,5 s del menú.

| Situación | Antes | Ahora |
|---|---|---|
| Persecución de nivel 4 con piloto automático | tirón en 4 de 4 | 0 de 16 |
| Peor cuadro al iniciar persecución (prueba automática) | 326–336 ms | 21 ms |
| Peor cuadro al aparecer el GPS / la barra | — | 22 / 37 ms |

`tests/performance/budget.spec.ts` vigila los dos casos.

El ensayo no elimina la compilación: la traslada al menú, donde no se conduce.

## Lo que no mejoró

- La carga inicial sigue rondando los 9 s en este equipo; casi todo es compilar sombreadores.
- Al entrar al mundo queda un cuadro largo de unos 250–330 ms, igual que antes.
- No se midió en un teléfono real: solo emulación de tamaño y dedos.
