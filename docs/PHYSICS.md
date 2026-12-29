# Física

`VehicleBody` calcula por rueda: compresión, carga, deslizamiento y fuerza; Rapier integra y resuelve choques. Superficies: asfalto μ×1, acera ×0.94, terreno ×0.55 con arrastre. Lluvia: hasta −30 % de adherencia. El nitro suma potencia y un empuje directo de 3.2 m/s².

## Dirección, frenos y derrape
- **Dirección**: el volante se limita a lo que el agarre permite y la ayuda de guiñada frena el exceso de giro; al soltar se asienta en unos 0.4 s.
- **Frenos**: el ABS trabaja cerca del límite de agarre (ver abajo). Soltar el acelerador retiene 1.3 m/s². Tras frenar hasta parar, la reversa espera 0.38 s; si se vuelve a pisar, entra enseguida.
- **Derrape**: empieza con freno de mano y volante (o si la cola se va sola más de 14°). Volante y acelerador fijan el ángulo, distinto en cada auto; las ruedas delanteras contravolantean solas. Termina con contravolante o al soltar el volante. No llega a trompo.
- **Freno de mano**: con volante cruza la cola (unos 30° en 0.4 s); en recta detiene al CCX desde 110 km/h en 51 m.
- **Preparación** (`VehicleBuild.handling`): *Agarre* es la de fábrica. *Drift* pasa la tracción atrás, da más giro de ruedas y ángulo (32–55° según auto y velocidad), entra a fondo con volante o tocando el freno, y cambia de lado sin perder el derrape. Cuesta 8 % de agarre y 6 % de punta. Es de juego, inspirada en los arcade callejeros de los 2000; no hay datos internos de ninguno.
- **Carácter por auto** (`src/vehicles/config/character.ts`): dirección, retención, reparto de freno, derrape, suspensión, altura del centro de masa, régimen de par y primera marcha. Son decisiones de juego, no mediciones del auto real.
- **Ajustes del jugador** (`withSetup` en `specs.ts`): nueve controles de -1 a 1 guardados en `VehicleBuild.setup`. `tests/unit/character.test.ts` comprueba que cada uno haga lo que promete su texto; con rendimiento igualado no se aplican.
- **Voz del motor**: el mismo archivo define cilindros, reparto de encendidos, largo de escape, cuerpo, aspereza, petardeo y silbidos. La prueba ejecuta el AudioWorklet real y exige que dos autos cualesquiera difieran al menos el doble de lo que un auto varía contra sí mismo.
- `npx tsx tests/handling.mts [autos]` mide todo esto; `npx tsx tests/drift-events.mts` estima los puntajes de los eventos de derrape.

Los datos reales (potencia, par, masa, marchas) salen de koenigsegg.com; el comportamiento está ajustado para arcade. `tests/unit/vehicle.test.ts` cubre reposo, 0–100, frenado, giro, derrape, mojado, nitro y determinismo de los autos.

## Peso y contacto (28-12-2026)
- Freno: anula el gas en proporción al pedal; el neumático admite hasta 1,85 veces su agarre al frenar (valor de juego, no real) y en curva cede hasta un 20 % del lateral delantero. La rueda desliza de verdad al frenar a fondo: humo, marcas y chillido. Medido: 200→0 km/h en 50–77 m según el auto (antes 88 en el CCX); 320→0 en 113–181 m; mojado desde 200, 60–89 m.
- Suspensión: si el auto ya se separa del suelo, el resorte no pasa de 1,7 veces la carga estática. Las esquinas del chasis solo cancelan la caída (salida ≤1,4 m/s); más de 0,6 m enterradas cuentan como talud y frenan.
- Aire: 1,4 g adicionales de caída y par que endereza. Giro de vuelco limitado a 2 rad/s. Un choque aporta como máximo 0,4 m/s hacia arriba más el 12 % del resto.
- `Car.sway` es solo imagen: cabeceo y balanceo con resorte, sin efecto en la física.
- `tests/unit/feel.test.ts` cubre todo esto, incluida la salida a fondo por puntos al azar del mapa.

## Giro y reversa (29-12-2026)
- `DriveSpec.turn` (1,25 de fábrica): agarre lateral extra al girar, valor de juego. No se aplica al derrapar, con freno de mano ni en reversa, y se reduce entre 160 y 280 km/h. No cambia la aceleración ni el freno en recta.
- `DriveSpec.rough`: cuánto pierde con lluvia y fuera del asfalto; lo mueve la suspensión.
- Medido con `npx tsx tests/steer.mts` (teclado, plano), CCX, giro sostenido: 80 km/h 32→41°/s, 130 km/h 23→30°/s, 280 km/h sin cambio apreciable. Con el ajuste en los extremos, a 80 km/h: 32 y 53°/s (antes 32 en ambos).
- Reversa: empuja con las cuatro ruedas, hasta 0,8 g; tope según la primera marcha. CCX: 56 km/h a los 2 s (antes 35) y 89 de tope (antes 51). Rivales y patrullas retroceden a medio pedal.
