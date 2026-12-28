# IA

- **Pilotos** (`PathDriver`): persecución pura con frenado anticipado, esquiva, control de derrape y recuperación. La habilidad cambia el tiempo por vuelta ≈12 % entre 0.45 y 0.99 (`tests/perf-skill.mts`). Si van delante esperan hasta 18/12/6 % (fácil/normal/difícil); si van detrás aprietan 3/6/9 %.
- **Tráfico**: carriles, semáforos coherentes con las luces visibles, distancia de seguridad; al chocar pasa a física completa.
- **Policía**: PATROL, CHASE, INTERCEPT, BLOCK, SEARCH, DISABLED. Cinco niveles por recompensa acumulada; bloqueos desde nivel 3 y clavos desde nivel 4. Solo se puede evadir tras haber sido visto (o 30 s).
