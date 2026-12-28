# Física

`VehicleBody` calcula por rueda: compresión, carga, deslizamiento y fuerza; Rapier integra y resuelve choques. Superficies: asfalto μ×1, acera ×0.94, terreno ×0.55 con arrastre. Lluvia: hasta −30 % de adherencia. El nitro suma potencia y un empuje directo de 3.2 m/s².

## Dirección, frenos y derrape
- **Dirección**: el volante se limita a lo que el agarre permite y la ayuda de guiñada frena el exceso de giro; al soltar se asienta en unos 0.4 s.
- **Frenos**: el ABS trabaja al 96 % del agarre. Soltar el acelerador retiene 1.3 m/s². Tras frenar hasta parar, la reversa espera 0.5 s; si se vuelve a pisar, entra enseguida.
- **Derrape**: empieza con freno de mano y volante (o si la cola se va sola más de 14°). Volante y acelerador fijan el ángulo, distinto en cada auto; las ruedas delanteras contravolantean solas. Termina con contravolante o al soltar el volante. No llega a trompo.
- **Carácter por auto** (`src/vehicles/config/character.ts`): dirección, retención, reparto de freno, derrape, suspensión, altura del centro de masa, régimen de par y primera marcha. Son decisiones de juego, no mediciones del auto real.
- **Ajustes del jugador** (`withSetup` en `specs.ts`): cinco controles de -1 a 1 guardados en `VehicleBuild.setup`. `tests/unit/character.test.ts` comprueba que cada uno haga lo que promete su texto; con rendimiento igualado no se aplican.
- **Voz del motor**: el mismo archivo define cilindros, reparto de encendidos, largo de escape, cuerpo, aspereza, petardeo y silbidos. La prueba ejecuta el AudioWorklet real y exige que dos autos cualesquiera difieran al menos el doble de lo que un auto varía contra sí mismo.
- `npx tsx tests/handling.mts [autos]` mide todo esto; `npx tsx tests/drift-events.mts` estima los puntajes de los eventos de derrape.

Los datos reales (potencia, par, masa, marchas) salen de koenigsegg.com; el comportamiento está ajustado para arcade. `tests/unit/vehicle.test.ts` cubre reposo, 0–100, frenado, giro, derrape, mojado, nitro y determinismo de los autos.
