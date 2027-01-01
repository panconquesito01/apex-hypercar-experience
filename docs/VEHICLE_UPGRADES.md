# Mejoras

> Tablas generadas por `npx tsx tools/career/docs.mts`. No editar a mano.

13 familias con escalones STOCK, STREET, SPORT, RACE, ELITE. El precio se escala con el valor del auto.

- **Turbo y nitro son independientes.** El turbo cambia la curva del motor; el nitro es una botella que se compra y se gasta.
- El turbo existe de serie solo donde lo hubo. A un atmosférico se le puede montar un kit; no a los híbridos atmosféricos ni a los que llevan compresor.
- Piezas que piden otras: turbo → ECU (y embrague desde RACE); ECU RACE → escape; aerodinámica RACE → suspensión; nitro RACE → ECU.
- Si el motor empuja más de lo que aguanta el embrague, lo que sobra se pierde.

## Cuánto suma cada familia al PI

Puntos de índice al pasar de STOCK a ELITE solo esa familia. La potencia del nitro no entra en el índice (solo su peso, por eso resta unos puntos). Los frenos apenas lo mueven, pero sí acortan la frenada. El embrague por sí solo apenas cuenta: su papel es aguantar más potencia.

| Familia | Volkswagen Golf GTI (Mk1) (202) | Honda S2000 (AP1) (365) | BMW M3 GTR (E46) (704) | McLaren P1 MSO (859) |
|---|---|---|---|---|
| ECU | +36 | +56 | +20 | +11 |
| Admisión | +21 | +33 | +12 | +4 |
| Escape | +26 | +40 | +15 | +5 |
| Turbo | +73 | +110 | +70 | +24 |
| Transmisión | +10 | +14 | +7 | +4 |
| Embrague | +2 | +3 | +1 | +0 |
| Neumáticos | +17 | +82 | +72 | +50 |
| Frenos | +0 | +0 | +2 | +3 |
| Suspensión | +1 | +2 | +2 | +2 |
| Reducción de peso | +9 | +46 | +55 | +42 |
| Diferencial | +0 | +0 | +7 | +14 |
| Nitro | -2 | -7 | -8 | -5 |
| Aerodinámica | -1 | +45 | +54 | +45 |

## Precio de cada escalón

| Familia | Volkswagen Golf GTI (Mk1) | Honda S2000 (AP1) | BMW M3 GTR (E46) | McLaren P1 MSO |
|---|---|---|---|---|
| ECU | 950 / 2,300 / 5,150 / 10,650 | 1,150 / 2,750 / 6,200 / 12,850 | 2,250 / 5,450 / 12,250 / 25,400 | 4,300 / 10,350 / 23,350 / 48,400 |
| Admisión | 550 / 1,500 / 3,450 / 7,250 | 700 / 1,850 / 4,150 / 8,700 | 1,350 / 3,650 / 8,150 / 17,250 | 2,600 / 6,900 / 15,550 / 32,850 |
| Escape | 750 / 1,900 / 4,200 / 8,750 | 900 / 2,300 / 5,050 / 10,550 | 1,800 / 4,550 / 10,000 / 20,850 | 3,450 / 8,650 / 19,000 / 39,750 |
| Turbo | 2,650 / 5,900 / 11,800 / 22,450 | 3,200 / 7,100 / 14,250 / 27,100 | 6,350 / 14,050 / 28,100 / 53,500 | 12,100 / 26,800 / 53,600 / 102,000 |
| Transmisión | 1,150 / 2,850 / 6,300 / 12,950 | 1,400 / 3,450 / 7,600 / 15,600 | 2,700 / 6,800 / 14,950 / 30,850 | 5,200 / 12,950 / 28,500 / 58,800 |
| Embrague | 650 / 1,700 / 3,800 / 8,000 | 800 / 2,050 / 4,600 / 9,650 | 1,600 / 4,100 / 9,050 / 19,050 | 3,050 / 7,800 / 17,300 / 36,300 |
| Neumáticos | 1,150 / 3,050 / 6,850 / 14,450 | 1,400 / 3,650 / 8,250 / 17,450 | 2,700 / 7,250 / 16,350 / 34,450 | 5,200 / 13,850 / 31,100 / 65,700 |
| Frenos | 950 / 2,300 / 5,150 / 10,650 | 1,150 / 2,750 / 6,200 / 12,850 | 2,250 / 5,450 / 12,250 / 25,400 | 4,300 / 10,350 / 23,350 / 48,400 |
| Suspensión | 950 / 2,500 / 5,500 / 11,450 | 1,150 / 3,000 / 6,650 / 13,750 | 2,250 / 5,900 / 13,150 / 27,200 | 4,300 / 11,250 / 25,050 / 51,850 |
| Reducción de peso | 1,350 / 3,450 / 8,000 / 17,150 | 1,600 / 4,150 / 9,650 / 20,650 | 3,150 / 8,150 / 19,050 / 40,800 | 6,050 / 15,550 / 36,300 / 77,800 |
| Diferencial | 850 / 2,100 / 4,550 / 9,500 | 1,050 / 2,550 / 5,500 / 11,500 | 2,050 / 5,000 / 10,900 / 22,650 | 3,900 / 9,500 / 20,750 / 43,200 |
| Nitro | 1,150 / 2,850 / 6,450 / 13,350 | 1,400 / 3,450 / 7,800 / 16,050 | 2,700 / 6,800 / 15,400 / 31,750 | 5,200 / 12,950 / 29,400 / 60,500 |
| Aerodinámica | 950 / 2,500 / 5,700 / 12,200 | 1,150 / 3,000 / 6,900 / 14,700 | 2,250 / 5,900 / 13,600 / 29,000 | 4,300 / 11,250 / 25,950 / 55,300 |
