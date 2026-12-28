# APEX — Hypercar Experience

Carreras callejeras en mundo abierto en el navegador: ocho Koenigsegg, la ciudad ficticia de Port Meridian (seis distritos, 65 km de calles), 20 eventos, seis rivales y persecuciones de cinco niveles.

## Jugar
```powershell
.\Iniciar-APEX.ps1            # compila si hace falta, inicia el servidor local y abre Chrome con la gráfica elegida (la dedicada, si hay)
.\Iniciar-APEX.ps1 -Detener   # detiene el servidor
```
Si Windows bloquea el script: `powershell -ExecutionPolicy Bypass -File .\Iniciar-APEX.ps1` (solo afecta esa ejecución).

Requisitos: Node.js 20+, Chrome o Edge con WebGL2.

| Acción | Tecla | Mando |
|---|---|---|
| Acelerar / frenar | W / S o flechas | RT / LT |
| Dirección | A / D o flechas | Stick izquierdo |
| Freno de mano · nitro | Espacio · Mayús | A · X |

**Tarjeta gráfica:** Configuración → Gráficos muestra solo las gráficas que tiene el equipo y permite cambiar entre la dedicada y la integrada. Chrome fija la GPU al arrancar, así que el juego se cierra y se reabre con la elegida. Desde una pestaña normal se abre la ventana de APEX, que guarda su propia partida.

El resto (cámara, mapa, luces, reinicio, cambios, bocina) se ve y se reasigna en Configuración → Controles. F3 abre el diagnóstico.

## Desarrollar
`npm ci`, `npm run dev`. Los modelos optimizados vienen incluidos; `npm run assets:optimize` los regenera desde los GLB originales (`APEX_MODELS_DIR`, por defecto la carpeta indicada en `tools/shared/config.mjs`). Arquitectura en `docs/ARCHITECTURE.md`; estado en `npm run status`.

## Licencias
Los modelos son de Ddiaz Design (Sketchfab); cuatro son **no comerciales**. Lee `docs/LICENSES.md` antes de compartir el juego.
