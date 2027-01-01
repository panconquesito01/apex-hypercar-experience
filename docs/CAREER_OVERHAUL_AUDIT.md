# Auditoría previa a «Road to the Crown»

Estado del juego en el commit `30b163f`, antes de cambiar nada. Cada punto enlaza con lo que se hizo.

## Línea base

- Tipos sin errores y 1.902 pruebas de Vitest correctas en 104,5 s.
- La suite de navegador no se corrió antes de empezar. Para comparar se compiló después esa misma versión en una carpeta aparte (`docs/PERFORMANCE_REPORT.md`).

## Hallazgos

| Área | Qué había | Qué se hizo |
|---|---|---|
| Carreras | 43 pruebas; varias compartían salida | 253 pruebas validadas (`RACE_EVENT_CATALOG.md`) |
| Duración | Sin duración estimada visible | Cada prueba muestra duración, PI recomendado y dificultad para tu auto |
| Dificultad | Los rivales se igualaban al PI del jugador y además tenían goma elástica: hasta +9 % o −18 % de ritmo | PI fijo por etapa y estilos de conducción; la IA ya no altera potencia ni punta |
| Rivales | 6, todos con el mismo comportamiento: `aggression` existía pero nadie la leía. Si se atascaban, se teletransportaban | 15 con personalidad y parámetros propios; se recuperan conduciendo |
| Economía | Un auto inicial fuerte y 6.000 CR; sin venta ni confirmación de compra | Tres autos modestos, 3.500 CR, venta y confirmaciones (`ECONOMY_BALANCE.md`) |
| Autos iniciales | Beetle con 84 hp (53 reales) | 74 hp y 143 km/h: por encima del real para que sea jugable |
| Mecánica | Empuje de turbo en todos los autos, también los atmosféricos | Aspiración real por auto (`VEHICLE_CONFIGURATION_AUDIT.md`) |
| Nitro | De serie en todos | Pieza que se compra; el HUD y el botón táctil desaparecen si no hay |
| Mejoras | 6 familias × 3 escalones | 13 × 4, con dependencias e incompatibilidades (`VEHICLE_UPGRADES.md`) |
| Garaje | Una lista larga, sin favoritos, filtros, comparación ni confirmaciones | Seis secciones (`GARAGE_UX.md`) |
| Móvil | Menús pensados para horizontal de escritorio | Nueve tamaños revisados, áreas táctiles de 44 px |
| Multijugador | Carreras solo desde la sala; la llegada la declaraba cada cliente | Retos en la calle, cronometrados por el servidor (`MULTIPLAYER_CHALLENGES.md`) |
| Guardado | Un solo ejemplar por modelo; sin respaldo antes de migrar | Ejemplares con clave propia, versión 6 y copia previa (`SAVE_MIGRATIONS.md`) |
| Rendimiento | 60 FPS a 1080p en GTX 1650, pero con un tirón de unos 300 ms al empezar una persecución o activar el GPS | Localizado en la animación de esos paneles y corregido |
| Arranque | Todos los trazados se construían al iniciar | Solo se construye el que se corre o se mira en el mapa |

## Lo que se conservó

Motor, física, mundo, persecuciones, salas, radio policial, fotos de radar y telemetría siguen siendo los mismos sistemas. Las 43 pruebas antiguas conservan id y récords.
