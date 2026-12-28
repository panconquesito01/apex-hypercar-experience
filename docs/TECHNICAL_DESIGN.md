# Diseño técnico

- **Paso fijo** 120 Hz, interpolado; determinista para una misma entrada (probado).
- **Física**: cuerpo rígido con cuatro rayos analíticos, curva lateral con pico ~7.5°, elipse de adherencia, carga aerodinámica v², ABS, control de tracción y estabilidad regulables. Sin colisionador de terreno: la altura sale de la red vial.
- **Calles**: polilíneas con peralte. De cada calle solo cuenta el tramo más cercano; antes se tomaba el más alto y aparecían escalones invisibles de hasta 1.6 m.
- **Trazada**: curvatura mínima dentro de la calzada; la velocidad admisible combina curvatura y cambios de rasante, v²(c + μκ) ≤ μg.
- **Carga**: el menú precarga el entorno inicial y compila sombreadores en paralelo.
- **Guardado**: IndexedDB, versión 3, suma de comprobación, copia anterior, migraciones 1→2→3 y saneado de todo valor importado.
- **Seguridad**: sin red externa en ejecución (una prueba falla si aparece una petición a otro host).
