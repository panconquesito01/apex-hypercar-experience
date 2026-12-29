# Diseño de juego

Bucle: conducir → evento o persecución → créditos y reputación → auto o mejora → evento más difícil. Se empieza con el Volkswagen Beetle y 6000 créditos (quien ya jugaba conserva el CCX).

Eventos: sprint, circuito, contrarreloj, eliminación, derrape, radares y evasión. La **APEX League** tiene seis rivales; la final exige 2800 de reputación. Repetir un evento ya ganado paga 45 %. La multa por captura nunca pasa del 25 % del saldo. Una prueba verifica que la reputación disponible siempre alcanza para el siguiente umbral.

## Mecánicas de persecución y liga (28-12-2026)

Reglas estudiadas en Most Wanted 2005 (fuentes: Wikibooks, Wikipedia y gamepressure) y escritas de cero, sin copiar mapas, personajes, interfaz ni música. Los números son propios.

| Mecánica | Aquí | Diferencia |
|---|---|---|
| Alerta por auto | 0–5; sube al escapar, baja al repintar o correr con otro auto; desde 2 te persiguen al verte | Cinco niveles, sin nivel exclusivo de historia |
| Oleadas y refuerzos | Grupo limitado, cuenta regresiva de 25–45 s y llega otro completo | — |
| Bloqueos, clavos | Desde nivel 2; clavos desde el 4 | — |
| Embestidores | Camioneta de 2.5–3.6 t de frente, desde nivel 3 | Dos a la vez desde el 4 |
| Helicóptero | Desde nivel 4, 55 s; un túnel lo ciega | No baja a rozarte |
| Enfriamiento y escondites | Estacionamientos marcados; adentro corre 3.5 veces más rápido | — |
| Estructuras derribables | 32 (14 en el norte): andamio, valla y tanque; triángulo en el mapa, vuelven a los 90 s | Tres modelos |
| Faltas, costo y marcas | 8 faltas, 9 marcas; cuentan solo si escapas | — |
| Cámara lenta (Pulso) | X / LB; unos 5 s, más peso y agarre | Desactivada en línea |
| Capturas | Multa; a la tercera se incauta el auto; se recupera con ficha o pago | Nunca se pierde para siempre |
| Requisitos de rival | Eventos, botín y marcas | Seis rivales |
| Fichas al ganar | Seis, tres tapadas; eliges dos; puede salir el auto del rival | — |
| Arrancones y peajes | Dos eventos de cada uno | Arrancones con dirección libre |
| Ajustes | Ocho deslizadores: se suman aerodinámica, nitro y turbo | Se ajustan en el garaje, no en marcha |

Sin hacer: cinemáticas, mensajes de voz de la policía, piezas de carrocería y tiendas en el mapa.

## Desempeño, mejoras y llegada (29-12-2026)

- **Desempeño y clase:** `performanceOf` resume potencia, masa, punta, agarre y freno en 100–999; las clases son D < 390 ≤ C < 500 ≤ B < 640 ≤ A < 760 ≤ S. Ordena precios, reputación (máximo 900) y rivales.
- **Rivales y metas:** los rivales de una carrera se eligen con el desempeño del auto del jugador, con sus mejoras; las metas de tiempo, radar y derrape se escalan igual (`fitTargets`). La policía también se ajusta.
- **Mejoras:** tres etapas por pieza; en autos modestos rinden más y cuestan menos.
- **Derrape:** el medidor suma velocidad por ángulo, multiplica al enlazar, da nitro al cobrar y se pierde con un choque.
- **Alerta:** cinco estrellas en la placa de persecución, en el garaje y al ser capturado.
- **Foto:** al cruzar la meta el mundo se detiene 3 s, destello y foto con puesto, tiempo y velocidad; queda prendida en los resultados. En los radares se toma una copia chica sin detener la carrera. En línea no hay foto.
