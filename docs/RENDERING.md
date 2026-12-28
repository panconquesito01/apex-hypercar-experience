# Render

WebGL2 con `WebGLRenderer`, destino HDR + MSAA y posproceso propio (AO, SSR en mojado y garaje, volumétricos, bloom, desenfoque de movimiento por cámara, FXAA, gradación).

- **Cielo**: dispersión Rayleigh/Mie en LUT; la misma LUT alimenta niebla e iluminación ambiental (PMREM).
- **Suelo**: `groundTextures.ts` dibuja en la GPU, al arrancar, alturas y normales teselables de césped, roca, grava y hojarasca. `NATURE` (worldMaterials) las combina con proyección triplanar y nieve por altitud; la comparten el terreno cercano y el lejano.
- **Pasto**: `GrassField` coloca matas de triángulos en casillas de 16 m alrededor de la cámara (28–56 m según «Vegetación»); solo sube la casilla que cambia.
- **Follaje**: tarjetas con alfa reforzado por mip y desvanecidas al verlas de canto; los impostores se hornean de la misma geometría.
- **Sombras**: `SunLight` con dos cascadas.
- **Relieve de fachadas**: el sombreador traza el rayo contra las jambas (`FACADE`) y calcula la sombra del dintel; `relief` (buildingMesh) añade el volumen real.
- **Abolladuras**: `dents.ts` hunde vértices en el sombreador, hasta ocho golpes por auto; la sombra proyectada no se deforma.
- **Fachadas**: interior mapping para ventanas y cuatro tipos de vitrina; letreros de marcas ficticias en atlas.
- **Farolas**: luz horneada por vértice (`lampLight`); el auto recibe la farola más cercana como luz analítica.
- **Pintura**: clearcoat físico y escama solo en acabado metálico y a corta distancia.
- **Técnicas de la sección 14**: erosión hidráulica, ruido, normales, Rayleigh, rayos, clearcoat, desenfoque, interior mapping, rugosidad, AO y gradación están presentes. Los reflejos del piso usan SSR en vez de un plano espejo. **No implementadas**: cinemática inversa (no hay conductor visible) y parallax occlusion mapping.
- **KTX2** se descartó: WebP bastó (ver DECISIONS).
