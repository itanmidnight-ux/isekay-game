# ISEKAI — Rebirth of the Eternal World

RPG 3D de mundo abierto estilo anime, hecho en **TypeScript + Three.js + Vite**.
Funciona directamente en **Chrome de Android** (horizontal), también en escritorio,
y se empaqueta en un **APK** (WebView a pantalla completa) con el mismo código.

---

## 1. Cómo jugar (rápido)

### En el navegador (Chrome Android)

```bash
npm ci
npm run dev -- --host 127.0.0.1 --port 8899
# abrir http://127.0.0.1:8899/
```

Versión **autónoma** (un solo archivo, sin servidor ni internet):

```bash
npm run build        # TypeScript y dist/index.html autocontenido
```

`dist/index.html` se puede abrir con doble toque desde el móvil o copiarse a
`Downloads/Buddy` para usarlo sin conexión.

### En APK

```bash
npm run build:apk    # genera ISEKAI.apk en la raíz
```

El APK empaqueta `dist/index.html`, los GLB y un contenedor WebView horizontal.
Consulta [docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md) para requisitos y firma.

---

## 2. Controles (horizontal, móvil)

| Control | Acción |
|---|---|
| Joystick izquierdo | Mover al personaje (relativo a la cámara) |
| Arrastrar en cualquier zona libre | Girar la cámara (respuesta inmediata) |
| ⚔ Atacar | Ataque rápido (se repite al mantener) |
| 💥 Fuerte | Ataque potente, más recuperación |
| 💨 Esquivar | Desplazamiento con invulnerabilidad |
| 🛡 Bloquear | Mantener pulsado |
| 🧪 Poción | Usa la mejor poción |
| ⤴ Saltar | Salto |
| ✋ Usar | Hablar / investigar / entrar |
| 🎯 | Fijar objetivo (lock-on): la cámara encuadra ambos y el ataque se orienta solo |
| 👁 | Cambiar entre 1ª persona (con mano y arma visibles) y 3ª persona |
| 🏃 | Correr (interruptor) |
| ⛶ | Pantalla completa |
| ☰ | Menú: inventario, personaje, habilidades, misiones, mapa, taller, gremio, reputación, ajustes |
| Ranuras 1-4 | Habilidades rápidas (mantener pulsada para reasignar) |

En el **lobby**, en la creación de personaje y en la carga **no** aparece ningún
control de juego: la interfaz de combate solo se muestra en partida.

---

## 3. Estructura del proyecto

```
src/
  main.ts                 Motor: bucle, cámara, combate, guardado, integración
  core/                   Entrada, guardado IndexedDB, bus de eventos, matemáticas
  data/                   Catálogo: ítems, habilidades, enemigos, regiones, NPC,
                          misiones, gremios y facciones
  game/                   Mundo, jugador, enemigos, combate, progresión, cámara,
                          modelos NPC, vida ambiental, vista en 1ª persona
  render/                 Materiales toon y texturas de texto
  systems/                Inventario, economía, misiones, NPC, audio procedural
  ui/mobile/              HUD táctil: joystick, pad de acciones, barra de skills,
                          minimapa, brújula, paneles, mira, aviso de rotación
  world/                  Construcción de geometría (casas, murallas, castillos…)
```

---

## 4. Sistemas implementados

- **Mundo abierto** procedural con 12 regiones, 27 puntos de interés y 8 ciudades
  amuralladas (Aldoria, Kharun, Lythien, Ciudad de Ceniza, Refugio Escarcha,
  Porto Oro, Pueblo Roble, Campamento). Sectores de 120 m que se cargan y
  descargan según te mueves.
- **Ciudades detailed**: calles de adoquín, aceras, plazas, fuentes, farolas con
  luz, mercados con toldos, murallas con almenas, castillos, puentes, Oaks,
  setos, faroles yodecoración por estilo regional.
- **Personaje** con proporciones anime, 5 peinados, capa ondulante, hombreras y
  14 armas distintas; ciclo de caminar/correr, anticipación e impacto de ataque,
  voltereta al esquivar, conjuro y reacción de daño.
- **Enemigos** con silueta propia por cuerpo, ojos emisivos, cuernos/alas, IA de
  persecución con telegrafía del golpe, barra de vida y desvanecido al morir.
- **Combate**: melee, pesado, críticos, resistencias elementales, 40+ habilidades,
  VFX de impacto, bloqueo, esquiva y，喝固定 de objetivo.
- **Progresión**: XP, niveles, 10 atributos, aprendizaje de habilidades, talentos,
  pasivas, bendiciones y dificultad (historia/normal/difícil/pesadilla).
- **RPG**: inventario con 8 Equipment slots, taller de recetas, economía con
  precios por afinidad y stock, misiones con 6 tipos de objetivo, relaciones con
  NPC, synchronize horarios, reputaciones de facción y inertial de gremio con 5
 bran ranks y ventajas desbloqueables.
- **Persistencia** en IndexedDB (slot 1 + ajustes), con autoguardado cada 45 s.
- **Ambiente**: ciclo día/noche, clima por región, audio 100 % procedural
  (música adaptativa por capas + ambiente de viento, lluvia, aves, ciudad, cueva
  y forja + efectos de combate).
- **Vida ambiental**: aldeanos que pasean, lobos amistosos, ciervos, conejos,
  gallinas, gatos y aves que vuelan.

---

## 5. Rendimiento

- Perfiles **Bajo / Medio / Alto** (Ajustes): controlan sombras, resolución de
  render, antialias y densidad de props.
- Geometría fusionada: la mayoría de edificios y props son 1-3 draw calls.
- Drenaje de sectores: solo se mantienen los sectores cercanos.
- Minimapa a 10 Hz, HUD a 5 Hz, IA y VFX con presupuesto fijo por frame.
- Audio procedural: cero ficheros, cero descargas.

---

## 6. Estado y límites verificados

- El mundo, los interiores, las mazmorras, los NPC, la economía y la historia
  tienen sistemas jugables, pero la campaña completa aún requiere una prueba
  prolongada de principio a fin.
- Hay modelos GLB originales para personajes y criaturas seleccionados; el resto
  de las variantes comparte familias visuales o usa generación procedural. No
  equivale a modelos de producción AAA ni se ha verificado rendimiento en una
  gama representativa de móviles.
- El APK se construye con firma local de sideload. Cuando faltan las herramientas
  Android, se usa firma JAR v1 y `targetSdk 28`; se debe probar la instalación en
  un dispositivo antes de distribuirlo.

---

## 7. Comprobaciones disponibles

- `npx tsc --noEmit` — chequeo TypeScript.
- `npm run smoke:core` — smoke de progresión, combate, mundo y guardado.
- `npm run validate-data` y `npm run validate-models` — referencias de catálogos
  y GLB.
- `npm run build` y `npm run build:apk` — empaquetado web y Android. Un build
  correcto no sustituye la prueba real en Android.
