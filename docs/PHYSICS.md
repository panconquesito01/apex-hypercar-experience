# Física

`VehicleBody` calcula por rueda: compresión, carga, deslizamiento y fuerza; Rapier integra y resuelve choques. Superficies: asfalto μ×1, acera ×0.94, terreno ×0.55 con arrastre. Lluvia: hasta −30 % de adherencia. El nitro suma potencia y un empuje directo de 3.2 m/s².

Los datos reales (potencia, par, masa, marchas) salen de koenigsegg.com; el comportamiento está ajustado para arcade. `tests/unit/vehicle.test.ts` cubre reposo, 0–100, frenado, giro, derrape, mojado, nitro y determinismo de los autos.
