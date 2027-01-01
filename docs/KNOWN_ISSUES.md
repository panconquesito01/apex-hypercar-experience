# Problemas conocidos

| Gravedad | Problema | Estado |
|---|---|---|
| P2 | Campaña de 15 rivales, economía y piezas calibradas con IA y simulación | NOT TESTED con jugadores |
| P2 | Los retos en la calle no se han probado entre dos equipos por internet | NOT TESTED |
| P3 | Al entrar al mundo hay un cuadro largo de unos 250–330 ms (ya existía) | Aceptado |
| P1 | Procedencia y licencia de los modelos sin aclarar; 116 de 165 son no comerciales | BLOCKED: decisión del propietario |
| P2 | Sin límite de cuadros hay 0–26 cuadros de más de 33 ms por muestra; a 60 Hz no aparecen | Causa sin confirmar |
| P3 | Sin https (sala por red local) el navegador no guarda los autos: se descargan en cada visita | Límite del navegador |
| P3 | Subir una loma de pasto a más de 200 km/h todavía termina en salto (sin volcar) | Aceptado |
| P2 | Sensación de freno, dirección y peso ajustada con mediciones, sin comparar lado a lado con otro juego | NOT TESTED |
| P2 | La preparación de drift da puntajes bastante más altos en los eventos de derrape (piloto automático); las metas se ajustan al desempeño del auto, no a la preparación | NOT TESTED con jugadores |
| P2 | Economía desde el Beetle, curva de mejoras y rivales emparejados ajustados con la IA | NOT TESTED con jugadores |
| P3 | El Beetle del juego rinde más que el real (74 hp y 143 km/h contra unos 53 hp) para que las primeras carreras no sean lentas | Aceptado |
| P2 | Metas de derrape y dificultad ajustadas sin jugadores reales | NOT TESTED |
| P2 | Mezcla de audio nunca escuchada; mando físico y lector de pantalla sin probar | NOT TESTED |
| P3 | Hasta 520 draw calls momentáneos en una parrilla de seis autos | Aceptado |
| P3 | Abetos de tarjetas: mejor silueta, pero a menos de unos 5 m aún se notan los planos | Aceptado |
| P3 | El mobiliario urbano nuevo cede al golpearlo; los pórticos de autopista todavía se atraviesan | Aceptado |
| P3 | Las barreras guía solo frenan al jugador: rivales, tráfico y policía las atraviesan. En zonas abiertas se pueden rodear por el pasto; el juego devuelve al auto a la ruta a los 3,5 s | Aceptado |
| P3 | Los motores son síntesis: respetan los órdenes del motor real, pero resonancia y aspereza son ajuste propio, sin comparar con grabaciones. El encendido del V16 del Tourbillon y el cigüeñal del Regera y el Gemera son supuestos | Aceptado |
| P3 | Los objetos derribados son solo visuales: no vuelven a chocar, y ni rivales ni otros jugadores los derriban | Aceptado |
| P3 | El daño es visual (no afecta al rendimiento) y no se ve en los autos de otros jugadores, policías ni tráfico | Aceptado |
| P3 | De noche, las copas de los árboles no reciben la luz de las farolas cercanas | Aceptado |
| P3 | Sin parallax occlusion mapping, volante animado ni puertas móviles (los GLB no separan esas piezas) | Pendiente |
| P2 | En la Intel UHD el juego ronda 30 FPS a 1080p con el auto quieto y baja en marcha; el perfil Bajo no mejoró de forma medible (muestras cortas, una cayó a 15 FPS) | Causa sin confirmar |
| P3 | Chrome abierto sin el lanzador puede usar la gráfica Intel; el menú lo avisa y deja cambiarla | Mitigado |
| P3 | Con dos gráficas dedicadas no se puede elegir cuál: Chrome solo distingue alto rendimiento y bajo consumo | Aceptado |
| P3 | Selector de gráfica en equipos AMD, con Edge o en navegadores que respetan `powerPreference`: solo pruebas simuladas | NOT TESTED |
| P2 | Multijugador probado con 5 juegos a la vez en un solo equipo y red simulada (`tools/multiplayer/crew.mjs`); falta con equipos y redes distintos | NOT TESTED |
| P3 | En un choque o giro repentino, lo que tarda la red (~65 ms) no se puede predecir: el auto ajeno se corrige durante décimas de segundo | Límite del diseño |
| P3 | En línea cada equipo resuelve sus choques: dos jugadores pueden ver un golpe distinto. Sin protección contra trampas | Límite del diseño |
| P3 | Por red local (http) el navegador no permite mando ni el motor de audio principal: se usa teclado y un sonido más simple | Límite del navegador |
| P3 | Helicóptero, embestidores, cámara lenta y estructuras existen solo en un jugador | Límite del diseño |
| P2 | Dificultad de los requisitos de rivales, refuerzos y tiempos de peaje ajustada con la IA, sin jugadores reales | NOT TESTED |
| P2 | Al empezar a conducir hay un tirón de 0,2–0,5 s (más con el equipo ocupado) si se entra antes de que termine la preparación del menú. Ya existía | Pendiente |
| P3 | Los autos ocupan unos 720 MB en total; cada uno se descarga solo al verlo (hasta unos 5 MB) | Aceptado |
| P3 | Manejo, precio y voz de los 134 autos de las dos últimas tandas ajustados por criterio propio, sin una persona jugando | NOT TESTED |
| P1 | Teléfono: controles, sensor de inclinación, memoria, calor y FPS solo probados con emulación de Chrome; ningún Android ni iPhone real | NOT TESTED |
| P3 | iPhone: Safari no permite pantalla completa ni vibración desde la página; a pantalla completa solo instalado con «Agregar a inicio» | Límite del navegador |
| P2 | Los 13 eventos del norte tienen tiempos y premios ajustados con la IA, sin una persona jugando | NOT TESTED |
| P3 | Partida abierta: los rivales de un evento, los clavos y las estructuras derribadas solo los ve quien los provoca; los restos de un choque pueden quedar en sitios algo distintos en cada pantalla | Aceptado |
