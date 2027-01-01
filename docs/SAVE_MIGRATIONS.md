# Partidas guardadas

Versión actual: **6**. Código en `src/gameplay/progression/profile.ts` y `SaveStore.ts`.

## Cómo se protege

- IndexedDB con suma de comprobación. La partida anterior queda como copia y se usa sola si la principal está dañada.
- Un diario en `localStorage` cubre el cierre de la página a mitad de la escritura.
- Antes de convertir una partida de otra versión se guarda el original intacto (`previa-v5`, por ejemplo), una sola vez. Si ese respaldo falla, no se convierte.
- Cada campo se valida por separado: uno dañado vuelve a su valor inicial sin arrastrar al resto.
- Una partida de una versión más nueva se rechaza en vez de dañarla.

## De la 5 a la 6

| Dato | Qué pasa |
|---|---|
| Dinero, reputación, autos, pintura, ajustes, récords, estadísticas | Igual |
| Mejora «Motor» n | ECU, admisión y escape en n |
| Nitro | Se conserva, un escalón más: antes venía de serie y nadie debe perderlo |
| Turbo de los atmosféricos | Desaparece: era un valor heredado, no una compra |
| Rivales vencidos | Abren la etapa equivalente, sin dar por ganadas pruebas nuevas |
| Autos | Cada uno recibe origen «migrado», fecha y kilometraje |

Los marcadores del mapa (`places`) son un campo opcional: una partida sin ellos empieza con la lista vacía y no necesita otra versión.
