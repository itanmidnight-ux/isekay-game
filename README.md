# ISEKAI — Rebirth of the Eternal World

RPG 3D de mundo abierto para navegador y Android WebView, construido con TypeScript, Three.js 0.187 y Vite. El jugador puede explorar, combatir, progresar por su cuenta y prepararse para enfrentarse al Rey Demonio.

## Desarrollo

```bash
npm ci
npm run dev -- --host 127.0.0.1 --port 8899
```

Abre `http://127.0.0.1:8899/`. La compilación web crea `dist/index.html` autocontenido:

```bash
npm run build
```

## Verificación y Android

```bash
npx tsc --noEmit
npm run smoke:core
npm run validate-data
npm run validate-models
npm run build:apk
```

`build:apk` genera `ISEKAI.apk` en la raíz. Consulta [docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md) antes de firmar o distribuirlo. La instalación y el rendimiento deben verificarse en un dispositivo Android; el build local de este entorno usa firma de sideload cuando faltan las herramientas del SDK.

## Organización

- `src/core/`: bucle, entrada, ECS inicial, persistencia y utilidades.
- `src/data/`: catálogos tipados de regiones, objetos, enemigos, habilidades, NPC y misiones.
- `src/game/`, `src/systems/`, `src/world/`: mundo, combate, progresión, economía, IA, ciudades e interiores.
- `src/ui/mobile/`: controles táctiles, HUD, menús y paneles.
- `assets/`: modelos fuente y GLB de personajes, criaturas y edificios; scripts y manifiestos de assets.
- `scripts/`: build de assets/APK, validadores y smoke tests.

El proyecto contiene streaming por sectores, día/noche, clima, mazmorras con pisos, puertas e interiores transitables, gremios, contratos, crafting, mercado, hogares, acompañantes y desenlaces. La historia puede jugarse libremente y aún necesita una prueba integral prolongada.

Los GLB destacados tienen animaciones verificadas; algunas variantes reutilizan una familia de modelo con paletas distintas y otras conservan su fallback procedural. El aspecto sigue siendo estilizado y no equivale a una producción AAA. No subir `node_modules`, `dist`, APKs, claves de firma ni datos locales; los modelos GLB usados en runtime sí son parte del repositorio.
