# APEX Challenges: retos en la calle

Dentro de una partida abierta, cualquiera puede retar a una persona cercana o a varias (hasta 8 corredores) sin volver al menú.

## Flujo

1. Partida → **Retar a carrera**. En el mapa se marcan A, B y hasta 6 puntos intermedios.
2. Se elige ruta fija o libre, vueltas, clase máxima, y si hay nitro, tráfico y choques entre autos.
3. La otra persona ve la ruta, distancia, premio y auto rival. Acepta (Y), rechaza (N) o propone otra (T). Hay 30 s.
4. Carga, cuenta regresiva común, carrera, resultado y revancha con parrilla invertida.

`INVITED → ACCEPTED → PREPARING → READY → COUNTDOWN → RACING → FINISHED`, o `CANCELLED`, `EXPIRED`, `DISCONNECTED`.

## Quién decide

`src/net/challenge.ts` corre en el servidor. Recibe posiciones, no resultados:

- Cronometra por el cruce de cada control, interpolando entre posiciones, con el reloj del servidor.
- Exige pasar los controles en orden. Un mensaje de «ya llegué» no existe.
- Dos saltos imposibles de posición descalifican.
- Comprueba el PI máximo con las piezas reales de cada auto.
- Calcula el premio. Repetir con las mismas personas paga cada vez menos hasta cero.
- Tope de retos por minuto, mensajes repetidos sin efecto, reconexión y abandono.

Quien recibe la invitación comprueba que la ruta pase por calles reales antes de mostrarla.

## Comprobado

Dos navegadores reales con latencia simulada (`node tools/multiplayer/duel.mjs fixed|free`):

| | Ruta fija | Ruta libre |
|---|---|---|
| Diferencia de salida | 18 ms | 1 ms |
| Tiempos en pantalla | 40,28 y 42,84 s | 39,48 y 46,49 s |
| Tiempos del servidor | 40,34 y 42,92 s | 39,37 y 46,39 s |
| Premios | 2.150 y 850 CR | 2.150 y 850 CR |

Además, 16 pruebas del servidor (retrasos de 180 y 90 ms, trampas, cortes, cinco corredores) y 4 de trazado.

## Límites

- El servidor no tiene el mapa de calles: valida orden, geometría y velocidad. Un cliente modificado que informe posiciones creíbles podría engañarlo.
- Salas y pagos viven en la memoria de cada instancia; si el servidor se reinicia, el reto se pierde.
- Si no se puede calcular el PI de un auto, el límite de clase no se aplica.
- Tras un corte justo en un control, el auto vuelve a ese control.
- Con mando no hay botón directo para aceptar: se hace desde la pausa.
- Falta probarlo con dos equipos y redes distintas.

Tras tocar `src/net/`: `node tools/multiplayer/build-api.mjs`, o la web publicada usaría el servidor viejo (una prueba lo detecta).
