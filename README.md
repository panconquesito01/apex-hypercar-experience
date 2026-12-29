# APEX — Hypercar Experience

Carreras callejeras en mundo abierto en el navegador: 163 autos de 22 marcas (Koenigsegg, Ferrari, Lamborghini, Porsche, Aston Martin, Mercedes-Benz, Ford, Chevrolet, Mazda, Mitsubishi y Subaru, entre otras), la ciudad ficticia de Port Meridian (ocho distritos, 93 km de calles), 30 eventos, seis rivales y persecuciones de cinco niveles. Con salas para competir o pasear entre hasta ocho jugadores.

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

**Derrapar:** gira y toca el freno de mano; sigue girando con el acelerador a fondo para sostenerlo y gira al lado contrario para salir.

**Ajustar un auto:** Garaje → Ajustes. Cada auto guarda los suyos.

**Tarjeta gráfica:** Configuración → Gráficos muestra solo las gráficas que tiene el equipo y permite cambiar entre la dedicada y la integrada. Chrome fija la GPU al arrancar, así que el juego se cierra y se reabre con la elegida. Desde una pestaña normal se abre la ventana de APEX, que guarda su propia partida.

El resto (cámara, mapa, luces, reinicio, cambios, bocina) se ve y se reasigna en Configuración → Controles. F3 abre el diagnóstico.

En un teléfono o tableta los controles aparecen en pantalla: se juega en horizontal y en Configuración → Táctil se elige girar deslizando, con botones o inclinando el equipo.

## Multijugador
En la [web publicada](https://apex-hypercar-experience-lake.vercel.app): Multijugador → escribe tu nombre → **Crear sala** y comparte el enlace o el código. Las salas las atiende la función `api/salas.js` en Vercel.

En tu red local, sin internet:
```powershell
.\Iniciar-APEX.ps1 -Multijugador
```
1. En tu equipo: Multijugador → escribe tu nombre → **Crear sala**. Elige carrera o paseo libre, trazado, hora y clima.
2. Los demás, en la misma red, abren la dirección que muestra la sala (Chrome o Edge; no necesitan instalar nada) o escriben el código de cinco letras.
3. Cada jugador marca «Listo» y el anfitrión inicia.

Tu equipo es el servidor: no hay cuentas ni servicios externos, y la sala existe mientras el servidor esté abierto. Si Windows pregunta por Node.js, permite solo redes privadas. Sin `-Multijugador` las salas funcionan solo entre ventanas del mismo equipo. Para jugar por internet usa la web publicada; no abras el puerto en el router.

## Desarrollar
`npm ci`, `npm run dev`. Los modelos optimizados vienen incluidos; `npm run assets:optimize` los regenera desde los GLB originales (`APEX_MODELS_DIR`, por defecto la carpeta indicada en `tools/shared/config.mjs`). Arquitectura en `docs/ARCHITECTURE.md`; estado en `npm run status`.

## Licencias
Los modelos son de Ddiaz Design (Sketchfab); 20 son **no comerciales**. Lee `docs/LICENSES.md` antes de compartir el juego.
