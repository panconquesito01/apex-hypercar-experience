# Progreso de «Road to the Crown»

Actualizado el 01-01-2027. Publicado en GitHub y en producción con autorización del propietario. El encargo completo se conserva solo en la copia local.

| Fase | Estado | Dónde mirar |
|---|---|---|
| 0–1 Equipo y auditoría | Hechas | `CAREER_OVERHAUL_AUDIT.md` |
| 2–3 Campaña y rivales | Hechas | `CAREER_SYSTEM.md`, `RIVALS_AND_PROGRESSION.md` |
| 4–6 Carreras, rutas, dificultad e IA | Hechas | `RACE_EVENT_CATALOG.md` |
| 7–10 Catálogo, desempeño, turbo, nitro y clases | Hechas | `VEHICLE_CONFIGURATION_AUDIT.md`, `VEHICLE_UPGRADES.md` |
| 11 Economía | Hecha | `ECONOMY_BALANCE.md` |
| 12–15 Garaje, móvil, HUD y pantalla de carrera | Hechas | `GARAGE_UX.md` |
| 16–18 Retos entre jugadores | Hechas; falta probar entre dos equipos | `MULTIPLAYER_CHALLENGES.md` |
| 19 Mapa | Hecha | `src/ui/screens/MapView.tsx` |
| 20 Guardado | Hecha, con partida real de la versión 5 | `SAVE_MIGRATIONS.md` |
| 21 Rendimiento | Medido antes y después | `PERFORMANCE_REPORT.md` |
| 22–24 Pruebas, aceptación y documentos | Hechas | `QA_REPORT.md` |

## Criterios de aceptación

| Criterio | Cumple | Evidencia |
|---|---|---|
| Campaña original con 15 rivales; el 15 el más accesible y el 1 el más exigente | Sí | `tests/unit/career.test.ts` |
| Progresión calibrada con pruebas | Con IA y simulación; no con personas | `ECONOMY_BALANCE.md` |
| Carreras variadas, rutas válidas y completables por la IA | Sí, 253 | `tests/integration/courses*.test.ts` |
| Configuración propia por auto; turbo y nitro separados; las mejoras cambian el rendimiento | Sí | `tests/unit/career.test.ts` |
| La economía permite terminar | Sí, en los 4 perfiles simulados | `ECONOMY_BALANCE.md` |
| Garaje intuitivo y selección rápida | Cambio de auto medido; «intuitivo» lo debe decir una persona | `PERFORMANCE_REPORT.md` |
| PC y móvil; HUD contextual | Sí, con emulación en 9 tamaños | `reports/career/shots` |
| Retos en la calle con puntos A y B del mapa y resultado validado por el servidor | Sí, entre juegos en este equipo | `MULTIPLAYER_CHALLENGES.md` |
| Partidas anteriores compatibles | Sí | `tests/e2e/save.spec.ts` |
| Sin errores de consola, compila, pruebas corridas y límites documentados | Sí | `QA_REPORT.md`, `KNOWN_ISSUES.md` |

## Para retomar

1. Que el propietario juegue las primeras etapas y pruebe un reto entre dos equipos.
2. Si lo autoriza, commit y push. Cambia el protocolo de salas a la versión 7: las páginas ya abiertas deben recargar.
