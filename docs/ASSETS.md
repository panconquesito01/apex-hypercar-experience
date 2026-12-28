# Recursos

Los GLB originales solo se leen. `assets:scan` audita (`reports/assets/*.json`), `assets:optimize` escribe en `public/assets/vehicles/<id>` cuatro niveles (original limpio, ≈72k, ≈25k y ≈6k triángulos) y un `manifest.json` con SHA-256 del origen, ruedas, cabina, luces y licencia. `assets:validate` compara hashes y comprueba niveles. Herramientas: gltf-transform, meshoptimizer, sharp. Blender no se usó.

Todo lo demás (ciudad, tráfico, policía, vegetación, audio, letreros) es procedural y propio.

Patrullas: `node tools/asset-optimizer/police.mjs <patrulla.glb> <camioneta.glb>` genera `public/assets/police` (una malla por auto, atlas WebP y tres niveles de detalle). Los originales no están en el repositorio.
