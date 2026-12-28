# Revisión técnica independiente (28-12-2026)

Subagente de solo lectura. Sin P0. Todos los hallazgos se corrigieron en la sesión principal.

| # | Grav. | Hallazgo | Comprobación de la corrección |
|---|---|---|---|
| 1 | P1 | En evasión, R devolvía a la salida y el HUD lo sugería | e2e |
| 2 | P1 | Una compra se perdía al cerrar antes de 1.5 s | e2e |
| 3 | P1 | La lluvia solo afectaba al jugador | e2e (patrullas); rivales, por código |
| 4 | P2 | Derrape sin límite dando vueltas en el sitio | por código |
| 5 | P2 | La dificultad del premio se podía cambiar en pausa | por código |
| 6 | P2 | El mapa conservaba la ruta anterior | por código |
| 7 | P2 | Límite de FPS impreciso en pantallas de 75, 144 y 165 Hz | por código: no hay una pantalla así disponible |
| 8 | P2 | Reiniciar tras cruzar la línea hacia atrás quitaba una vuelta | e2e |
| 9 | P2 | El tráfico golpeado parpadeaba lejos del impacto | por código |
| 10 | P2 | Sin corte de revoluciones en cambios manuales | prueba unitaria |
| 11 | P3 | Puntos mostrados como tiempo en Resultados | por código |
| 12 | P3 | Luces y pintura desincronizadas en el garaje | por código |

También se cubrió el caso de importar o borrar la partida durante una carrera: ahora se sale antes al menú.
