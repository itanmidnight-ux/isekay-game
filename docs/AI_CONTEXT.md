# Contexto breve — ISEKAI

## Objetivo

RPG 3D de mundo abierto en primera persona, TypeScript + Three.js + Vite, con build web de un solo HTML y APK WebView horizontal/táctil. Mantener la visión completa: exploración libre, combate y progresión hasta el Rey Demonio, NPC con rutinas/servicios, reinos, economía, casas, relaciones e interiores transitables. No declarar el juego terminado sin evidencia global y prueba Android.

## Estado confirmado (2026-12-08)

- `npx tsc --noEmit`, `npm run smoke:core`, `npm run validate-data`, `npm run validate-models` y `npm run build` pasan en el estado actual.
- Hay 14 modelos GLB de criaturas, además de guardia, lobo y gremio; usan seis clips en los modelos nuevos. El Señor Demonio tiene modelo propio con cambios visuales en sus tres fases. Variantes que comparten modelo reciben tinte aislado por instancia.
- `ISEKAI.apk` es el nombre del artefacto final; el build se rehace desde `dist/` e incluye exportaciones GLB. Este entorno carece de SDK Android, `adb`, `zipalign` y `apksigner`: el empaquetador usa firma v1/`targetSdk 28`. ZIP/JAR se pueden verificar localmente, pero no hay prueba del instalador Android.
- Estos checks son pruebas de lógica, catálogo y empaquetado; no demuestran que se haya completado toda la historia, IA, contenido 3D, rendimiento ni aceptación del alcance.

## Comandos

`npm run dev -- --host 127.0.0.1 --port 8899`, `npm run smoke:core`, `npm run validate-data`, `npm run validate-models`, `npm run build`, `npm run build:apk`.

## Próximo trabajo

Priorizar verificación jugable de sistemas conectados y mejoras de contenido visibles. Mantener geometría/materiales con alternativas procedurales, medir el rendimiento y actualizar `docs/CHANGELOG.md`. Validar en Android cuando haya dispositivo/herramientas. Consultar `AGENTS.md` antes de editar; no modificarlo.
