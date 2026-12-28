# Render

WebGL2 con `WebGLRenderer`, destino HDR + MSAA y posproceso propio (AO, SSR en mojado y garaje, volumétricos, bloom, desenfoque de movimiento por cámara, FXAA, gradación).

- **Cielo**: dispersión Rayleigh/Mie en LUT; la misma LUT alimenta niebla e iluminación ambiental (PMREM).
- **Sombras**: `SunLight` con dos cascadas.
- **Fachadas**: interior mapping para ventanas y cuatro tipos de vitrina; letreros de marcas ficticias en atlas.
- **Farolas**: luz horneada por vértice (`lampLight`); el auto recibe la farola más cercana como luz analítica.
- **Pintura**: clearcoat físico y escama solo en acabado metálico y a corta distancia.
- **Técnicas de la sección 14**: erosión hidráulica, ruido, normales, Rayleigh, rayos, clearcoat, desenfoque, interior mapping, rugosidad, AO y gradación están presentes. Los reflejos del piso usan SSR en vez de un plano espejo. **No implementadas**: cinemática inversa (no hay conductor visible) y parallax occlusion mapping.
- **KTX2** se descartó: WebP bastó (ver DECISIONS).
