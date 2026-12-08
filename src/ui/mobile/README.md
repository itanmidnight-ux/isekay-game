# Interfaz móvil (ISEKAI)

Implementación de la interfaz táctil y accesible del juego. Vive en
`src/ui/mobile/` y **no depende de `main.ts`**: todo lo que necesita el motor
entra por el `adapter` (opcional) y por `Input`/`Bus`.

## Archivos propios

| Fichero | Contenido |
|---|---|
| `MobileUI.ts` | Orquestador: HUD, avisos, brújula, diálogo, atajos, ciclo `update(dt)`. |
| `Panels.ts` | Hojas modales accesibles (inventario, personaje, habilidades, misiones, mapa, taller, ajustes, menú, ayuda, selector de habilidad). |
| `ActionPad.ts` | Cluster de 7 botones de acción alrededor del pulgar. |
| `SkillBar.ts` | 4 ranuras de habilidad con enfriamiento y selector de asignación. |
| `Joystick.ts` | Joystick virtual (multitáctil + flechas del teclado). |
| `dom.ts` | Utilidades DOM (sin innerHTML). |
| `types.ts` | Contrato de datos: `MobileAdapter`, `MobileInputLike`, vistas. |
| `mobile.css` | Estilos, safe-areas, modo zurdo, alto contraste, texto grande, reduced-motion. |

## Integración

```ts
import { MobileUI } from './ui/mobile/MobileUI';

this.mobile = new MobileUI({
  root: uiRoot, canvas, input: this.input, bus,
  adapter: { /* ver abajo */ },
});

// En el bucle principal:
this.mobile.update(dt);

// Al cambiar los ajustes:
this.mobile.applySettings(settings);
```

### API exportada

- `new MobileUI(options)` / `createMobileUI(options)`
- `update(dt)`, `destroy()`
- `setVitals(v)`, `setSkills(slots)`
- `notify(text, kind?)`, `announce(text, assertive?)`
- `openPanel(id)`, `closePanel()`, `togglePanel(id)`, `panelOpen`
- `setDialogue(speaker, text, choices?)`, `hideDialogue()`
- `setTouchVisible(v)`, `isTouchMode`
- `applySettings(settings)`, `setA11y(patch)`, `accessibility`
- `toggleSprint(v?)`, `setSprintActive(v)`
- `handleBack(): boolean` → devuelve `true` si había un panel abierto (para el
  botón «atrás» de Android).

### Adaptador (`MobileAdapter`)

Todo es opcional; si un método no existe la UI muestra un estado vacío.

Lectura: `vitals()`, `skills()`, `learnedSkills()`, `allSkills()`,
`inventory()`, `quests()`, `recipes()`, `character()`, `map()`, `settings()`,
`interactLabel()`, `compass()`.

Acciones: `useSkill(slot)`, `assignSkill(slot, skillId)`, `useItem(id)`,
`equip(id)`, `unequip(slot)`, `dropItem(id)`, `craft(id)`, `learnSkill(id)`,
`acceptQuest(id)`, `abandonQuest(id)`, `trackQuest(id)`, `setSetting(key, value)`,
`saveGame()`, `loadGame()`, `quitToMenu()`.

## Accesibilidad

- Todos los controles son `<button>`/`<input>` reales con nombre accesible
  (`aria-label`), estados (`aria-pressed`, `aria-checked`, `aria-disabled`) y
  `role="progressbar"` en las barras de vida/maná/experiencia.
- Los paneles son diálogos modales con foco atrapado, cierre con Escape y
  restauración del foco.
- Región `aria-live` para avisos y estado crítico; el HUD no canta cada
  cambio de vida (sólo cuando cambia el valor leído).
- Objetivos táctiles ≥ 48 px, modo zurdo, texto grande, alto contraste,
  reducción de animaciones y `prefers-reduced-motion`.
- El joystick funciona también con flechas/WASD y las habilidades se pueden
  lanzar con teclado desde los paneles.

## Supuestos

- En modo táctil se añade `body.mui-touch-mode` y el CSS oculta el HUD de
  escritorio (`#core-hud`, `#game-toast`) para no duplicar información.
- `sprint` es un interruptor visible en la esquina superior derecha (no un
  botón del cluster) para dejar libre el centro del cluster; caminar es el
  ritmo normal y correr consume resistencia.
- La UI no importa datos de `src/data`: los nombres e iconos llegan por el
  adaptador, así que no depende del estado de los ficheros de los demás.
