# Streaming y visibilidad

Sectores de 128 m. Estados: UNLOADED → pedido → recibido → ACTIVE. La prioridad usa distancia y posición prevista según la velocidad. Tres detalles: malla completa cerca, `BatchedMesh` lejano para toda la ciudad (HLOD) e impostores de árbol. La subida a GPU tiene presupuesto de 2.5 ms por fotograma.

Visibilidad por sector en CPU: distancia, frustum y horizonte de oclusión de 720 azimuts con edificios como oclusores conservadores. Objetos pequeños con distancia máxima por tipo. **Portales**: no aplican (no hay interiores conectados).
