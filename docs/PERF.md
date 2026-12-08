# Rendimiento

## Microbenchmark de colisiones (7 dic 2026)

Medido en Node.js 20.19.2 en el entorno de desarrollo, con semilla fija, 1.800 consultas XZ y cinco muestras después de calentamiento JIT. Se reporta la mediana. Compara el recorrido lineal de AABB con `SpatialGrid`; ambos devuelven el mismo número de impactos. Los tiempos son microbenchmark de CPU, no FPS ni estimación de RAM/GPU de Android.

| Colliders | Lineal | Grilla | Aceleración | Candidatos lineales / grilla |
|---:|---:|---:|---:|---:|
| 1.500 | 24,28 ms | 1,85 ms | 13,15× | 2.699.045 / 110 |
| 8.000 | 143,18 ms | 2,17 ms | 65,91× | 14.297.565 / 557 |
| 24.000 | 605,38 ms | 1,69 ms | 357,99× | 42.706.546 / 1.678 |

Reproducir con `npm run benchmark:spatial`; cambiar el tamaño con `BENCH_ENTITIES=24000 BENCH_QUERIES=1800 BENCH_REPETITIONS=5`. El generador verifica igualdad de impactos y usa la misma semilla para cada ejecución.

## Generación de terreno por sector

La malla reutiliza las muestras de altura de cada esquina compartida por celdas vecinas. Antes, una cuadrícula de `N×N` llamaba a `height()` cuatro veces por celda (`4N²`); ahora evalúa las `(N+1)²` esquinas una sola vez y las reutiliza. Esto reduce las evaluaciones de altura de 1.600 a 441 en un sector llano de calidad alta (`N=20`, −72,4 %) y de 3.136 a 841 en un sector montañoso (`N=28`, −73,2 %). La muestra conserva precisión `Float64`; la geometría resultante mantiene las mismas alturas.

Estos son conteos de trabajo, no milisegundos medidos. No hay una captura de tiempo de carga de sector en Android; queda pendiente medirla con el build actual en un dispositivo.

## Perfiles de dispositivo

## Materiales de mundo (7 dic 2026)

Las superficies combinadas de ciudades, estructuras y terreno usan `MeshStandardMaterial` con colores de vértice, textura de albedo de 256² y un mapa normal de microrelieve 256² compartido por material. La textura de terreno es neutra para no dibujar patrones de madera o mampostería sobre hierba y otros biomas. Esto mejora la respuesta a la luz; el coste GPU todavía no se ha medido en Android.

## Reloj y clima

El reloj avanza a 75 segundos reales por hora del mundo: el arco de luz 06:00–18:00 dura 15 minutos reales y la noche 18:00–06:00 dura otros 15. El sol desaparece bajo el horizonte durante la noche y una luz lunar de bajo coste toma el relevo. El clima se elige de forma seudoaleatoria y reproducible por región en ventanas de cuatro minutos, con transición gradual; nubes instanciadas, lluvia/nieve y relámpagos reutilizan geometría para limitar llamadas de dibujo. La tormenta añade trueno con retardo. La calidad de partículas depende del perfil elegido.

No hay aún mediciones FPS/GPU ni validación visual en Android para estos efectos. Los números de esta sección son presupuesto de implementación, no una afirmación de rendimiento medido.

| Perfil | FPS en ciudad/bosque | p1 low | Draw calls | Memoria | Carga de sector |
|---|---:|---:|---:|---:|---:|
| Bajo / Android gama baja | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |
| Medio / Android gama media | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |
| Alto / PC o móvil gama alta | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |

No se registran valores de dispositivo hasta ejecutar el juego actual con captura/perfilado. En este entorno, Linux x64 con Node 20.19.2, `npm run doctor`, TypeScript, smoke, validación de modelos, validación de datos y `npm run build` pasan con los binarios opcionales exactos de `package-lock.json`. Vite no puede abrir `127.0.0.1:8899` por la restricción del sandbox (`listen EPERM`), así que no hay captura de navegador ni mediciones GPU/FPS Android. No extrapolar el microbenchmark de CPU como rendimiento de juego.

## Vegetación cercana (7 dic 2026)

Pinos y árboles de copa ancha reciben ramas y follaje adicional únicamente en sectores a 36 m del jugador y con perfil Alto; fuera de esa zona se conserva la variante compacta. Las piezas se fusionan con la geometría del sector, y las variantes usan el RNG del sector. TypeScript y el smoke de determinismo pasan; el coste de GPU/FPS no puede medirse aquí porque el servidor Vite falla al enlazar el puerto.

## Criaturas detalladas cercanas (7 dic 2026)

Trece GLB propios (guardia, lobo, goblin, orco, esqueleto, jabalí, águila, elfo, enano, demonio, slime, araña, gólem y dragón) se cargan por proximidad a 34–36 m; el rig original queda visible si la carga falla. Los modelos tienen 8–33 mallas y 1.644–3.616 triángulos. El gólem y dragón están disponibles para sus enemigos de catálogo; los tres modelos de raza se asignan a NPC adultos cercanos; menores y razas sin asset conservan el modelo procedural. `npm run validate-models` verifica escala de mundo, apoyo al suelo, presupuesto de triángulos y los seis clips; el smoke comprueba asignaciones y que todas las rutas del registro existan. Fuera de alcance se conserva el modelo procedural fusionado. No hay medición GPU/FPS real en Android; la distancia y coste total siguen pendientes de medir en dispositivo.
