# Catálogo de pruebas

> Tablas generadas por `npx tsx tools/career/docs.mts`. No editar a mano.

**253 pruebas** jugables: 215 abiertas y 38 duelos contra rivales. 43 existían antes; las demás se trazaron sobre las calles reales del mapa (`tools/career/bake-events.mts`) y viven en `src/gameplay/races/catalog.json`.

Cada una se condujo completa en simulación física (`tests/integration/courses*.test.ts`) y se comprobó que sus muros guía no cierren la ruta (`tests/unit/race-walls-*.test.ts`).

## Por tipo

| Tipo | Pruebas |
|---|---|
| Sprint | 71 |
| Circuito | 68 |
| Derrape | 23 |
| Contrarreloj | 21 |
| Radares | 20 |
| Peajes | 18 |
| Eliminación | 14 |
| Evasión | 10 |
| Arrancones | 8 |

## Por etapa

### 15. Lince (9)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Primer Pulso | Sprint | 1:07 | 215 | 4 | — | 1,700 | 50 |
| Vuelta Meridian | Circuito | 3:52 | 215 | 5 | — | 2,450 | 50 |
| Marea Baja | Contrarreloj | 1:15 | 215 | 1 | — | 1,150 | 33 |
| Duelo: Lince | Sprint · duelo | 1:22 | 223 | 2 | — | 4,300 | 110 |
| Sin Barrera | Circuito | 1:13 | 215 | 4 | Clase D | 1,750 | 50 |
| Cortadas | Circuito | 1:26 | 215 | 4 | — | 1,800 | 50 |
| Cable a Tierra | Sprint | 1:06 | 215 | 4 | — | 1,700 | 50 |
| Ancla y Cadena | Radares | 1:02 | 215 | 1 | — | 1,100 | 33 |
| Jardín Ajeno | Derrape | 1:50 | 215 | 1 | — | 1,250 | 33 |

### 14. Cobalto (10)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Óxido Vivo | Circuito | 4:48 | 275 | 5 | — | 2,550 | 61 |
| Un Kilómetro | Arrancones | 0:28 | 275 | 4 | — | 1,650 | 61 |
| Peajes de la Costanera | Peajes | 1:27 | 275 | 1 | — | 1,200 | 40 |
| Duelo: Cobalto | Circuito · duelo | 3:03 | 283 | 2 | — | 4,500 | 134 |
| Fiestas de San Telmo | Circuito | 2:13 | 275 | 5 | — | 2,100 | 61 |
| Torre Norte | Sprint | 0:53 | 275 | 4 | Clase D | 1,700 | 61 |
| Parquímetro | Sprint | 0:54 | 275 | 4 | — | 1,700 | 61 |
| Muelle Seco | Circuito | 1:38 | 275 | 4 | — | 1,950 | 61 |
| Ángulo Recto | Derrape | 1:01 | 275 | 1 | — | 1,150 | 40 |
| Luz Verde | Evasión | 0:18 | 275 | 1 | — | 1,050 | 40 |

### 13. Vela (11)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Radares del Anillo | Radares | 1:43 | 335 | 1 | — | 1,550 | 47 |
| Alto Dorado | Circuito | 4:23 | 335 | 5 | — | 3,100 | 72 |
| Duelo: Vela | Sprint · duelo | 1:21 | 343 | 2 | — | 5,400 | 158 |
| Puente del Estuario | Sprint | 1:14 | 335 | 5 | — | 2,200 | 72 |
| Carga Peligrosa | Circuito | 1:32 | 335 | 4 | Clase C | 2,300 | 72 |
| Salvavidas | Circuito | 1:40 | 335 | 4 | Honda | 2,900 | 72 |
| Turno de Estiba | Sprint | 1:05 | 335 | 4 | — | 2,100 | 72 |
| Bandera Roja | Circuito | 1:41 | 335 | 4 | — | 2,350 | 72 |
| Zigzag | Derrape | 0:59 | 335 | 1 | — | 1,350 | 47 |
| Amarre Corto | Peajes | 1:03 | 335 | 1 | — | 1,350 | 47 |
| Plaza Chica | Contrarreloj | 0:55 | 335 | 1 | — | 1,350 | 47 |

### 12. Índigo (13)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Garganta Lateral | Derrape | 0:46 | 400 | 1 | — | 1,200 | 54 |
| Duelo: Índigo | Derrape · duelo | 0:25 | 408 | 1 | — | 5,000 | 183 |
| Vuelta a la Plaza | Circuito | 2:43 | 400 | 5 | — | 2,500 | 83 |
| Media Luna | Circuito | 2:29 | 400 | 5 | — | 2,450 | 83 |
| Índigo: Ensayo General | Sprint · duelo | 1:23 | 408 | 2 | — | 5,000 | 183 |
| Postal | Sprint | 1:37 | 400 | 5 | Clase C | 2,150 | 83 |
| Nido de Halcón | Circuito | 1:34 | 400 | 5 | Nissan | 2,650 | 83 |
| Azulejos | Circuito | 1:39 | 400 | 5 | — | 2,150 | 83 |
| Patio Interior | Sprint | 1:02 | 400 | 5 | — | 1,950 | 83 |
| Mirador | Sprint | 0:57 | 400 | 5 | — | 1,900 | 83 |
| Arena en los Ojos | Peajes | 0:58 | 400 | 1 | — | 1,250 | 54 |
| Balcones | Evasión | 0:26 | 400 | 1 | — | 1,200 | 54 |
| Espuma | Contrarreloj | 0:56 | 400 | 1 | — | 1,250 | 54 |

### 11. Atlas (13)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Peajes del Anillo | Peajes | 1:38 | 455 | 1 | — | 1,750 | 61 |
| Duelo: Atlas | Sprint · duelo | 2:21 | 463 | 2 | — | 6,350 | 207 |
| Pista del Aeródromo | Arrancones | 0:21 | 455 | 4 | — | 2,300 | 94 |
| Interurbana | Sprint | 2:24 | 455 | 5 | — | 3,050 | 94 |
| Atlas: Carga Viva | Arrancones · duelo | 0:22 | 463 | 2 | — | 6,350 | 207 |
| Pan Caliente | Circuito | 3:11 | 455 | 5 | — | 4,950 | 94 |
| Camino de Tierra Firme | Sprint | 0:58 | 455 | 5 | Clase B | 2,450 | 94 |
| Rompeolas | Circuito | 1:54 | 455 | 5 | Mitsubishi | 3,550 | 94 |
| Túnel Largo | Sprint | 1:21 | 455 | 5 | — | 2,600 | 94 |
| Serenata | Circuito | 1:34 | 455 | 5 | — | 2,700 | 94 |
| Línea Continua | Contrarreloj | 1:31 | 455 | 1 | — | 1,750 | 61 |
| Horizonte | Radares | 1:51 | 455 | 1 | — | 1,850 | 61 |
| Paseo Largo | Derrape | 0:55 | 455 | 1 | — | 1,550 | 61 |

### 10. Reina Meridian (15)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Sin Último | Eliminación | 3:29 | 515 | 6 | — | 4,000 | 105 |
| Corte de Luces | Evasión | 0:18 | 515 | 1 | — | 1,700 | 68 |
| Turno de Noche | Circuito | 2:29 | 515 | 6 | — | 3,500 | 105 |
| Final: Reina Meridian | Circuito · duelo | 6:03 | 523 | 2 | — | 7,150 | 231 |
| Reina Meridian: Las Llaves | Sprint · duelo | 1:33 | 523 | 2 | — | 7,150 | 231 |
| Oídos Tapados | Sprint | 3:19 | 515 | 5 | — | 5,650 | 105 |
| Ventana Encendida | Circuito | 1:57 | 515 | 5 | Clase B | 3,250 | 105 |
| Kilómetro Cero | Sprint | 1:12 | 515 | 5 | — | 2,850 | 105 |
| Carril de Nadie | Circuito | 1:56 | 515 | 5 | — | 3,250 | 105 |
| Último Metro | Eliminación | 1:56 | 515 | 6 | — | 3,250 | 105 |
| Hora Pico | Sprint | 1:22 | 515 | 5 | — | 2,950 | 105 |
| Neón Viejo | Contrarreloj | 1:58 | 515 | 1 | — | 2,100 | 68 |
| Vidrio y Acero | Radares | 1:01 | 515 | 1 | — | 1,800 | 68 |
| Ruido Blanco | Derrape | 1:09 | 515 | 1 | — | 1,850 | 68 |
| Asfalto Caliente | Peajes | 1:46 | 515 | 1 | — | 2,050 | 68 |

### 9. Pólvora (15)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Paso del Cóndor | Sprint | 0:56 | 570 | 5 | — | 3,550 | 116 |
| Eco Inverso | Contrarreloj | 0:47 | 570 | 1 | — | 2,250 | 75 |
| Vuelta de los Viñedos | Circuito | 1:24 | 570 | 5 | — | 3,850 | 116 |
| Pólvora: Notas de Copiloto | Sprint · duelo | 1:42 | 578 | 2 | — | 9,300 | 255 |
| Pólvora: Tramo Cronometrado | Contrarreloj · duelo | 2:02 | 578 | 1 | — | 9,300 | 255 |
| Cielo Raso | Circuito | 2:45 | 570 | 5 | — | 6,800 | 116 |
| Vendimia | Circuito | 1:16 | 570 | 5 | Clase B | 3,750 | 116 |
| Lana y Viento | Sprint | 2:01 | 570 | 5 | BMW | 5,300 | 116 |
| Barranco | Circuito | 1:58 | 570 | 5 | — | 4,200 | 116 |
| Cabra Montés | Eliminación | 1:53 | 570 | 6 | — | 4,150 | 116 |
| Cornisa | Sprint | 1:04 | 570 | 5 | — | 3,650 | 116 |
| Lomo de Mula | Radares | 1:10 | 570 | 1 | — | 2,400 | 75 |
| Desfiladero | Derrape | 0:35 | 570 | 1 | — | 2,200 | 75 |
| Aliento Corto | Peajes | 1:46 | 570 | 1 | — | 2,650 | 75 |
| Cable Carril | Evasión | 0:16 | 570 | 1 | — | 2,200 | 75 |

### 8. Muralla (15)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Examen Final | Derrape | 0:32 | 625 | 1 | — | 2,600 | 83 |
| Bruma sin Último | Eliminación | 7:57 | 625 | 6 | — | 6,300 | 127 |
| Muralla: Mudanza | Eliminación · duelo | 2:17 | 633 | 2 | — | 11,050 | 279 |
| Muralla: Carril y Medio | Circuito · duelo | 1:19 | 633 | 2 | — | 11,050 | 279 |
| Corteza | Sprint | 2:49 | 625 | 6 | — | 8,150 | 127 |
| Manzana Cerrada | Circuito | 1:40 | 625 | 6 | Clase A | 4,750 | 127 |
| Siesta Interrumpida | Circuito | 1:16 | 625 | 6 | Audi | 5,600 | 127 |
| Brisa Cruzada | Eliminación | 2:01 | 625 | 6 | — | 5,050 | 127 |
| Peatón Nocturno | Sprint | 1:52 | 625 | 6 | — | 4,900 | 127 |
| Zona Peatonal | Circuito | 1:49 | 625 | 6 | — | 4,900 | 127 |
| Salida Perdida | Arrancones | 0:14 | 625 | 4 | — | 4,000 | 127 |
| Cebra | Contrarreloj | 1:37 | 625 | 1 | — | 3,100 | 83 |
| Adoquín | Radares | 1:52 | 625 | 1 | — | 3,200 | 83 |
| Semáforo Roto | Peajes | 1:23 | 625 | 1 | — | 2,950 | 83 |
| Esquina Rota | Contrarreloj | 1:23 | 625 | 1 | — | 2,950 | 83 |

### 7. Fósforo (18)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Paso de la Niebla | Sprint | 1:21 | 680 | 5 | — | 4,750 | 138 |
| Camino Real | Derrape | 0:38 | 680 | 1 | — | 2,750 | 90 |
| Fósforo: Mecha Corta | Derrape · duelo | 0:33 | 688 | 1 | — | 11,600 | 304 |
| Fósforo: Cohete | Sprint · duelo | 1:14 | 688 | 2 | — | 11,600 | 304 |
| Fósforo: Gran Final | Circuito · duelo | 2:23 | 688 | 2 | — | 11,600 | 304 |
| Escoria | Circuito | 3:36 | 680 | 6 | — | 9,450 | 138 |
| Fogata | Circuito | 2:11 | 680 | 6 | Clase A | 5,400 | 138 |
| Barrica | Sprint | 1:20 | 680 | 6 | Ferrari | 5,900 | 138 |
| Cumbre Falsa | Sprint | 1:19 | 680 | 6 | — | 4,700 | 138 |
| Puente de Piedra | Circuito | 1:20 | 680 | 6 | — | 4,750 | 138 |
| Queso Curado | Sprint | 1:18 | 680 | 6 | — | 4,700 | 138 |
| Ladera | Sprint | 1:13 | 680 | 6 | — | 4,650 | 138 |
| Biblioteca | Circuito | 1:52 | 680 | 6 | — | 5,150 | 138 |
| Remo Roto | Radares | 1:16 | 680 | 1 | — | 3,050 | 90 |
| Rocío | Peajes | 1:22 | 680 | 1 | — | 3,100 | 90 |
| Curva del Ahogado | Evasión | 0:10 | 680 | 1 | — | 2,750 | 90 |
| Orilla Fría | Contrarreloj | 1:39 | 680 | 1 | — | 3,250 | 90 |
| Leña | Radares | 1:41 | 680 | 1 | — | 3,250 | 90 |

### 6. Martillo (18)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Recta Norte | Arrancones | 0:28 | 730 | 4 | — | 4,450 | 149 |
| Anillo Total | Circuito | 2:38 | 730 | 6 | — | 6,100 | 149 |
| Martillo: Demolición | Arrancones · duelo | 0:28 | 738 | 2 | — | 12,200 | 328 |
| Martillo: Turno de Martillo | Circuito · duelo | 2:20 | 738 | 2 | — | 12,200 | 328 |
| Martillo: Última Pared | Sprint · duelo | 1:29 | 738 | 2 | — | 12,200 | 328 |
| Poncho | Sprint | 3:22 | 730 | 6 | — | 9,700 | 149 |
| Grúa Nueve | Circuito | 1:51 | 730 | 6 | Clase A | 5,450 | 149 |
| Pizarrón | Circuito | 1:35 | 730 | 6 | — | 5,200 | 149 |
| Faros Altos | Sprint | 2:16 | 730 | 6 | — | 5,800 | 149 |
| Bodega Once | Circuito | 1:37 | 730 | 6 | — | 5,250 | 149 |
| Quinta Planta | Eliminación | 2:12 | 730 | 6 | — | 5,700 | 149 |
| Motor Frío | Sprint | 1:17 | 730 | 6 | — | 4,950 | 149 |
| Calado Máximo | Radares | 1:13 | 730 | 1 | — | 3,200 | 97 |
| Abrigo Largo | Derrape | 0:58 | 730 | 1 | — | 3,050 | 97 |
| Autopista Vacía | Peajes | 1:53 | 730 | 1 | — | 3,550 | 97 |
| Ruta de Cabotaje | Contrarreloj | 1:44 | 730 | 1 | — | 3,450 | 97 |
| Casco Herido | Radares | 1:17 | 730 | 1 | — | 3,200 | 97 |
| Puente de Hierro | Derrape | 1:09 | 730 | 1 | — | 3,150 | 97 |

### 5. Halcón (18)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Ruta 9 sin Escalas | Sprint | 1:55 | 775 | 6 | — | 6,400 | 160 |
| Hasta el Faro | Contrarreloj | 0:53 | 775 | 1 | — | 3,500 | 104 |
| Halcón: Espacio Aéreo | Radares · duelo | 1:44 | 783 | 1 | — | 14,250 | 352 |
| Halcón: Aproximación | Sprint · duelo | 1:14 | 783 | 2 | — | 14,250 | 352 |
| Halcón: Torre de Control | Circuito · duelo | 2:19 | 783 | 2 | — | 14,250 | 352 |
| Puente Blanco | Circuito | 4:05 | 775 | 6 | — | 11,750 | 160 |
| Resaca | Circuito | 1:28 | 775 | 6 | Clase S | 5,950 | 160 |
| Lancha Hundida | Sprint | 1:36 | 775 | 6 | Porsche | 7,600 | 160 |
| Neblina | Sprint | 1:57 | 775 | 6 | — | 6,450 | 160 |
| Juncos | Sprint | 1:31 | 775 | 6 | — | 6,000 | 160 |
| Invierno | Circuito | 2:15 | 775 | 6 | — | 6,700 | 160 |
| Medianoche en Punto | Eliminación | 2:08 | 775 | 6 | — | 6,600 | 160 |
| Embarcadero | Sprint | 1:51 | 775 | 6 | — | 6,350 | 160 |
| Sótano | Derrape | 0:29 | 775 | 1 | — | 3,350 | 104 |
| Carril Izquierdo | Peajes | 1:33 | 775 | 1 | — | 3,950 | 104 |
| Galería Cubierta | Evasión | 0:15 | 775 | 1 | — | 3,350 | 104 |
| Distancia Segura | Radares | 2:21 | 775 | 1 | — | 4,450 | 104 |
| Sendero | Derrape | 0:58 | 775 | 1 | — | 3,550 | 104 |

### 4. Sonata (20)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Radares del Lago | Radares | 0:31 | 820 | 1 | — | 3,500 | 111 |
| Circunvalación Total | Circuito | 3:44 | 820 | 6 | — | 8,400 | 171 |
| Sonata: Adagio | Contrarreloj · duelo | 1:04 | 828 | 1 | — | 14,800 | 376 |
| Sonata: Andante | Sprint · duelo | 1:11 | 828 | 2 | — | 14,800 | 376 |
| Sonata: Presto | Circuito · duelo | 2:00 | 828 | 2 | — | 14,800 | 376 |
| Pedregal | Sprint | 3:01 | 820 | 6 | — | 11,250 | 171 |
| Mar de Fondo | Circuito | 1:40 | 820 | 6 | Clase S | 6,400 | 171 |
| Sol de Frente | Circuito | 2:17 | 820 | 6 | Lamborghini | 8,750 | 171 |
| Liebre | Sprint | 1:18 | 820 | 6 | — | 6,000 | 171 |
| Martinete | Circuito | 2:19 | 820 | 6 | — | 7,050 | 171 |
| Cal y Canto | Eliminación | 2:17 | 820 | 6 | — | 7,000 | 171 |
| Mojón | Sprint | 1:43 | 820 | 6 | — | 6,450 | 171 |
| Faroles Viejos | Circuito | 1:47 | 820 | 6 | — | 6,500 | 171 |
| Campana de San Telmo | Sprint | 2:07 | 820 | 6 | — | 6,850 | 171 |
| Sombrillas | Derrape | 0:29 | 820 | 1 | — | 3,500 | 111 |
| Uva Negra | Peajes | 1:45 | 820 | 1 | — | 4,200 | 111 |
| Espejo de Agua | Contrarreloj | 1:23 | 820 | 1 | — | 3,950 | 111 |
| Marea Alta | Derrape | 0:33 | 820 | 1 | — | 3,500 | 111 |
| Bosque Mudo | Peajes | 1:18 | 820 | 1 | — | 3,900 | 111 |
| Vapor | Evasión | 0:16 | 820 | 1 | — | 3,500 | 111 |

### 3. Vértigo (21)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Halcón de Lado | Derrape | 0:33 | 865 | 1 | — | 3,650 | 118 |
| Gran Vuelta del Valle | Circuito | 1:58 | 865 | 6 | — | 6,950 | 182 |
| Vértigo: Primera Cuerda | Sprint · duelo | 1:59 | 873 | 2 | — | 15,350 | 400 |
| Vértigo: Sin Magnesio | Contrarreloj · duelo | 1:15 | 873 | 1 | — | 15,350 | 400 |
| Vértigo: Horquilla Ciega | Circuito · duelo | 2:13 | 873 | 2 | — | 15,350 | 400 |
| Vértigo: La Rodilla | Sprint · duelo | 2:16 | 873 | 2 | — | 15,350 | 400 |
| Portón Eléctrico | Circuito | 4:04 | 865 | 6 | — | 12,650 | 182 |
| Agua Quieta | Circuito | 1:58 | 865 | 6 | Clase S+ | 6,950 | 182 |
| Musgo | Sprint | 1:27 | 865 | 6 | McLaren | 8,000 | 182 |
| Campana Rota | Circuito | 2:27 | 865 | 6 | — | 7,450 | 182 |
| Cuesta del Santo | Eliminación | 2:05 | 865 | 6 | — | 7,050 | 182 |
| Cabaña | Sprint | 1:33 | 865 | 6 | — | 6,500 | 182 |
| Gran Vía | Circuito | 1:30 | 865 | 6 | — | 6,450 | 182 |
| Sin Fondo | Arrancones | 0:11 | 865 | 4 | — | 5,600 | 182 |
| Eco Largo | Sprint | 2:01 | 865 | 6 | — | 7,000 | 182 |
| Altiplano | Peajes | 2:24 | 865 | 1 | — | 4,800 | 118 |
| Piscina Vacía | Evasión | 0:15 | 865 | 1 | — | 3,650 | 118 |
| Trucha | Contrarreloj | 1:25 | 865 | 1 | — | 4,150 | 118 |
| Ermita | Radares | 2:27 | 865 | 1 | — | 4,850 | 118 |
| Piedra Suelta | Peajes | 2:27 | 865 | 1 | — | 4,850 | 118 |
| Romería | Contrarreloj | 1:27 | 865 | 1 | — | 4,150 | 118 |

### 2. Eclipse (23)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Contra los Vientos | Contrarreloj | 1:07 | 910 | 1 | — | 4,300 | 125 |
| Dos Ciudades | Sprint | 2:44 | 910 | 6 | — | 8,450 | 193 |
| Eclipse: Prototipo | Radares · duelo | 2:17 | 918 | 1 | — | 16,750 | 425 |
| Eclipse: Una Décima | Sprint · duelo | 1:58 | 918 | 2 | — | 16,750 | 425 |
| Eclipse: Sombra Parcial | Circuito · duelo | 1:33 | 918 | 2 | — | 16,750 | 425 |
| Eclipse: Totalidad | Sprint · duelo | 2:06 | 918 | 2 | — | 16,750 | 425 |
| Espejo Retrovisor | Sprint | 3:48 | 910 | 6 | — | 13,800 | 193 |
| Ópera | Sprint | 1:22 | 910 | 6 | Clase S+ | 6,900 | 193 |
| Sombra de Pino | Sprint | 2:33 | 910 | 6 | Bugatti | 10,300 | 193 |
| Cuadra y Media | Eliminación | 2:30 | 910 | 6 | — | 8,150 | 193 |
| Peaje Fantasma | Sprint | 2:07 | 910 | 6 | — | 7,750 | 193 |
| Yunque | Circuito | 1:47 | 910 | 6 | — | 7,350 | 193 |
| Triple Carril | Sprint | 2:33 | 910 | 6 | — | 8,250 | 193 |
| Sin Retorno | Sprint | 1:47 | 910 | 6 | — | 7,350 | 193 |
| Río Lento | Circuito | 1:56 | 910 | 6 | — | 7,550 | 193 |
| Doble Fila | Eliminación | 2:00 | 910 | 6 | — | 7,600 | 193 |
| Andén Dos | Peajes | 1:37 | 910 | 1 | — | 4,650 | 125 |
| Azotea | Radares | 2:18 | 910 | 1 | — | 5,150 | 125 |
| Ochava | Derrape | 0:59 | 910 | 1 | — | 4,200 | 125 |
| Turno Doble | Peajes | 1:27 | 910 | 1 | — | 4,550 | 125 |
| Reloj de Estación | Evasión | 0:20 | 910 | 1 | — | 3,950 | 125 |
| Aguja Clavada | Radares | 2:21 | 910 | 1 | — | 5,200 | 125 |
| Aula Magna | Derrape | 0:23 | 910 | 1 | — | 3,950 | 125 |

### 1. Cénit (26)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Tormenta Central | Circuito | 3:54 | 960 | 6 | — | 9,300 | 204 |
| Cénit: Silencio | Arrancones · duelo | 0:13 | 968 | 2 | — | 16,350 | 449 |
| Cénit: La Maniobra de Mila | Derrape · duelo | 0:34 | 968 | 1 | — | 16,350 | 449 |
| Cénit: Las Dos Ciudades | Sprint · duelo | 2:39 | 968 | 2 | — | 16,350 | 449 |
| Cénit: Nadie Más | Eliminación · duelo | 2:46 | 968 | 2 | — | 16,350 | 449 |
| Cénit: Road to the Crown | Circuito · duelo | 4:45 | 968 | 2 | — | 16,350 | 449 |
| Piedra Gris | Circuito | 4:42 | 960 | 6 | — | 13,500 | 204 |
| Peralte | Sprint | 1:23 | 960 | 6 | Clase X | 6,750 | 204 |
| Tres Horquillas | Sprint | 2:03 | 960 | 6 | Koenigsegg | 9,350 | 204 |
| Última Gasolinera | Sprint | 1:49 | 960 | 6 | — | 7,250 | 204 |
| Archivo Central | Circuito | 2:31 | 960 | 6 | — | 8,000 | 204 |
| Trashumancia | Sprint | 2:19 | 960 | 6 | — | 7,800 | 204 |
| Doble Tráiler | Circuito | 1:48 | 960 | 6 | — | 7,200 | 204 |
| Crucero | Eliminación | 2:00 | 960 | 6 | — | 7,450 | 204 |
| Sexta a Fondo | Sprint | 1:29 | 960 | 6 | — | 6,850 | 204 |
| Carga Aérea | Circuito | 2:05 | 960 | 6 | — | 7,550 | 204 |
| Ribera Sur | Sprint | 2:09 | 960 | 6 | — | 7,600 | 204 |
| Estatua Ecuestre | Evasión | 0:46 | 960 | 1 | — | 3,950 | 133 |
| Cúpula | Contrarreloj | 1:39 | 960 | 1 | — | 4,600 | 133 |
| Gárgolas | Radares | 2:33 | 960 | 1 | — | 5,250 | 133 |
| Paraguas | Derrape | 0:35 | 960 | 1 | — | 3,850 | 133 |
| Tranvía Muerto | Peajes | 1:23 | 960 | 1 | — | 4,400 | 133 |
| Contrapendiente | Contrarreloj | 1:42 | 960 | 1 | — | 4,600 | 133 |
| Café Cerrado | Radares | 1:58 | 960 | 1 | — | 4,800 | 133 |
| Niebla Baja | Derrape | 0:42 | 960 | 1 | — | 3,900 | 133 |
| Bulevar | Peajes | 1:51 | 960 | 1 | — | 4,700 | 133 |

### Leyendas (8)

| Prueba | Tipo | Duración | PI | Corredores | Límite | Premio | Rep. |
|---|---|---|---|---|---|---|---|
| Vitral | Sprint | 4:02 | 985 | 6 | — | 39,000 | 300 |
| Gaviotas | Circuito | 4:19 | 985 | 6 | — | 39,000 | 300 |
| Campanario | Circuito | 1:48 | 985 | 6 | — | 23,300 | 300 |
| Viento en Contra | Sprint | 2:07 | 985 | 6 | — | 24,400 | 300 |
| Mula Terca | Sprint | 1:49 | 985 | 6 | — | 23,350 | 300 |
| Páramo | Circuito | 2:26 | 985 | 6 | — | 25,550 | 300 |
| Nube Baja | Contrarreloj | 1:47 | 985 | 1 | — | 15,100 | 195 |
| Beca Perdida | Radares | 1:36 | 985 | 1 | — | 14,650 | 195 |
