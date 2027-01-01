# Rivales y progresión

> Tablas generadas por `npx tsx tools/career/docs.mts`. No editar a mano.

Los quince de APEX ELITE, del más accesible al más exigente. Todo se define en `src/gameplay/career/rivals.ts`.

| N.º | Alias | Nombre | Auto | PI | Estilo | Habilidad | Carreras | Retos | Duelos | Reputación | Premio |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 15 | **Lince** | Tomás Arriaga | Volkswagen Golf GTI (Mk1) | 223 | técnico | 0.35 | 2 | 1 | 1 | 110 | 4,900 |
| 14 | **Cobalto** | Renata Solís | Mitsubishi Eclipse GSX | 283 | agresivo | 0.39 | 3 | 1 | 1 | 410 | 5,100 |
| 13 | **Vela** | Ignacio Prado | BMW M3 Sport Evolution | 343 | estratega | 0.43 | 3 | 2 | 1 | 810 | 6,200 |
| 12 | **Índigo** | Mara Quiñones | Mazda RX-7 (FD3S) | 408 | derrape | 0.47 | 4 | 2 | 2 | 1,350 | 5,700 |
| 11 | **Atlas** | Bruno Weiss | Ferrari Testarossa | 463 | rectas | 0.51 | 4 | 2 | 2 | 2,130 | 7,200 |
| 10 | **Reina Meridian** | Aurelia Montt | Nissan Skyline GT-R (R34) | 523 | equilibrado | 0.55 | 5 | 3 | 2 | 3,160 | 8,100 |
| 9 | **Pólvora** | Jacinta Roldán | Ford RS200 Grupo B | 578 | agresivo | 0.59 | 5 | 3 | 2 | 4,300 | 10,600 |
| 8 | **Muralla** | Otto Lindqvist | Audi RS6 Avant (C8) | 633 | defensivo | 0.63 | 6 | 3 | 2 | 5,670 | 12,600 |
| 7 | **Fósforo** | Leandro Paz | Ferrari F40 | 688 | derrape | 0.67 | 6 | 4 | 3 | 7,240 | 13,200 |
| 6 | **Martillo** | Dolores Quiroga | Ford Mustang Shelby GT500 | 738 | agresivo | 0.71 | 7 | 4 | 3 | 9,350 | 13,900 |
| 5 | **Halcón** | Ulises Barragán | Porsche Carrera GT | 783 | estratega | 0.76 | 7 | 4 | 3 | 11,610 | 16,200 |
| 4 | **Sonata** | Hana Ishikawa | Lexus LFA Nürburgring Package | 828 | técnico | 0.81 | 8 | 5 | 3 | 14,290 | 16,800 |
| 3 | **Vértigo** | Iker Salvatierra | Ferrari 488 Pista | 873 | curvas | 0.86 | 8 | 5 | 4 | 17,150 | 17,500 |
| 2 | **Eclipse** | Noa Valcárcel | McLaren P1 MSO | 918 | agresivo | 0.92 | 9 | 6 | 4 | 20,840 | 19,000 |
| 1 | **Cénit** | Gael Ferrán | Koenigsegg Jesko Attack | 968 | estratega | 0.98 | 10 | 7 | 5 | 25,030 | 18,600 |

## Cómo se avanza

1. Cada etapa abre sus pruebas. Hay que ganar las carreras y los retos que pide el rival y llegar a la reputación.
2. La reputación exigida es el 90 % de la que dejan esos mismos requisitos: nunca obliga a repetir.
3. Los duelos se corren en orden. Al ganar el último, el rival cae y se abre la etapa siguiente.
4. Con la corona se abren las Leyendas.

## Cómo corre cada uno

La IA usa estos parámetros (0 a 1). Ninguno toca la potencia ni la punta del auto: un rival gana por cómo conduce y por lo que trae montado.

| Estilo | Curvas | Rectas | Frenada | Agresividad | Adelanta | Defiende | Se recompone | Nervios | Guarda nitro |
|---|---|---|---|---|---|---|---|---|---|
| agresivo | 0.50 | 0.60 | 0.45 | 0.90 | 0.90 | 0.40 | 0.60 | 0.60 | 0.10 |
| técnico | 0.75 | 0.45 | 0.80 | 0.30 | 0.50 | 0.35 | 0.60 | 0.25 | 0.50 |
| defensivo | 0.50 | 0.50 | 0.60 | 0.35 | 0.30 | 0.90 | 0.50 | 0.40 | 0.50 |
| rectas | 0.35 | 0.95 | 0.50 | 0.50 | 0.60 | 0.40 | 0.50 | 0.40 | 0.20 |
| curvas | 0.95 | 0.35 | 0.70 | 0.45 | 0.60 | 0.35 | 0.60 | 0.35 | 0.40 |
| derrape | 0.80 | 0.45 | 0.45 | 0.60 | 0.60 | 0.30 | 0.70 | 0.50 | 0.30 |
| equilibrado | 0.60 | 0.60 | 0.60 | 0.50 | 0.55 | 0.50 | 0.60 | 0.35 | 0.50 |
| estratega | 0.70 | 0.70 | 0.75 | 0.40 | 0.55 | 0.60 | 0.80 | 0.15 | 0.95 |

PI recomendado por etapa (15 a 1, y Leyendas): 215, 275, 335, 400, 455, 515, 570, 625, 680, 730, 775, 820, 865, 910, 960, 985. La curva de dificultad medida en simulación va de 1,20 (n.º 15) a 0,95 (n.º 1): tiempo del rival entre el de un auto igual conducido al ritmo de referencia; menos es más rápido.
