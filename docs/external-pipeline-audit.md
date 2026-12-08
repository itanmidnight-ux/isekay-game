# Auditoría de proyectos externos

Fecha: 2026-12-07

## Decisiones de integración

- **GameFactory-3A**: se adopta como referencia de pipeline: manifiesto por asset, procedencia/licencia, adaptadores de engine y pruebas de humo. No se copia su runtime completo.
- **llm-game-engine**: es un motor Go/raylib independiente. No es una dependencia válida para este APK Three.js/Vite; solo se toma su enfoque de escenas declarativas y comandos verificables.
- **HunyuanWorld-1.0**: se reserva para generar escenas/terreno offline en una máquina con GPU y exportar GLB optimizados. No se incluye el modelo ni sus dependencias en Android.
- **VAST-AI-Research/MIDI-3D**: puede producir escenas GLB texturizadas offline, pero su ruta de texturizado requiere una GPU grande. Se usa como opción de producción de assets, no durante el juego.
- **ai-game-devtools**: es un índice de herramientas y recursos, no una librería runtime. Se usa para seleccionar herramientas con licencia explícita.

## Reglas para los assets

Cada GLB nuevo debe registrar fuente, licencia, triángulos, resolución de texturas, animaciones y tamaño. El juego cargará variantes LOD, hará culling por sector y mantendrá un fallback procedural si el asset no está disponible. No se incorporan marcas ni modelos de anime con licencia dudosa.

## Resultado práctico

El mundo seguirá generándose por sectores en Three.js, con el mapa mundial dibujando regiones completas y POI. Los repositorios externos alimentan una fase offline reproducible; no se descargan pesos ni se bloquea el build Android con Python, CUDA o Go.

## Candidato de personajes (7 dic 2026)

- **Quaternius — Characters: Fantasy Races**: la página del autor anuncia 12 personajes riggeados en GLB y la licencia QAL permite uso comercial sin atribución, aunque prohíbe redistribuir los archivos como assets independientes. Es compatible con integrar los modelos dentro del juego; revisar el archivo de licencia incluido al obtener el ZIP.
- No está integrado: la descarga estándar (93 MB) no pudo obtenerse desde este entorno porque `curl` falla con `Could not resolve host: quaternius.com`. No contar este pack en el inventario ni depender de él en runtime hasta incorporarlo y validar su manifest, rigs, escala, texturas y rendimiento.
