// ============================================================================
//  ISEKAI — Cluster de acciones táctiles
// ============================================================================

import { el } from './dom';
import type { Action } from '../../core/Input';

export interface PadButtonDef {
  id: string;
  label: string;
  icon: string;
  action: Action;
  /** Se mantiene pulsado (bloqueo, sprint...). */
  hold?: boolean;
  primary?: boolean;
  /** Posición relativa dentro del bloque (px). */
  x: number;
  y: number;
}

/**
 * Botones del cluster. Las posiciones son píxeles dentro de un bloque de
 * 168×168 (compacto, pensado para no tapar la visión en horizontal).
 * El botón de ATAQUE es el más grande y cae justo bajo el pulgar derecho.
 */
export const DEFAULT_PAD: PadButtonDef[] = [
  { id: 'attack', label: 'Atacar', icon: '⚔', action: 'attack', primary: true, x: 130, y: 130 },
  { id: 'block', label: 'Bloquear', icon: '🛡', action: 'block', hold: true, x: 40, y: 130 },
  { id: 'dodge', label: 'Esquivar', icon: '💨', action: 'dodge', x: 20, y: 86 },
  { id: 'use', label: 'Poción', icon: '🧪', action: 'use', x: 40, y: 40 },
  { id: 'jump', label: 'Saltar', icon: '⤴', action: 'jump', x: 130, y: 40 },
  { id: 'interact', label: 'Usar', icon: '✋', action: 'interact', x: 150, y: 86 },
];

export interface ActionPadOptions {
  onPress: (action: Action, id: string) => void;
  onRelease: (action: Action, id: string) => void;
  onLongPress?: (id: string) => void;
  /** Etiqueta contextual del botón de interacción. */
  interactLabel?: () => string;
}

const REPEAT_IDS = new Set(['attack', 'heavy']);
/** Botones que muestran información al mantener pulsados. */
const INFO_IDS = new Set(['interact', 'use', 'block', 'jump', 'dodge', 'lock']);
const REPEAT_DELAY = 0.28;

export class ActionPad {
  root: HTMLDivElement;
  buttons = new Map<string, HTMLButtonElement>();
  private defs: PadButtonDef[];
  private opts: ActionPadOptions;
  private held = new Map<string, number>();
  private timers = new Map<string, number>();

  constructor(opts: ActionPadOptions) {
    this.opts = opts;
    this.defs = DEFAULT_PAD.map((d) => ({ ...d }));
    this.root = el('div', { class: 'mui-pad', role: 'group', aria: { label: 'Controles de combate táctiles' } });
    this.build();
  }

  private build() {
    this.root.innerHTML = '';
    this.buttons.clear();
    for (const def of this.defs) {
      const icon = el('span', { text: def.icon, attrs: { 'aria-hidden': 'true' } });
      const label = el('small', { text: def.label });
      const btn = el('button', {
        class: 'mui-pad-btn' + (def.primary ? ' primary' : '') + (def.hold ? ' hold' : ''),
        type: 'button',
        attrs: { 'data-pad-id': def.id },
        style: { left: def.x + 'px', top: def.y + 'px' },
        aria: { label: def.label, pressed: 'false' },
      }, [icon, label]);
      btn.addEventListener('pointerdown', (ev) => this.onDown(def, btn, ev));
      btn.addEventListener('pointerup', (ev) => this.onUp(def, btn, ev));
      btn.addEventListener('pointercancel', (ev) => this.onUp(def, btn, ev));
      btn.addEventListener('lostpointercapture', (ev) => this.onUp(def, btn, ev));
      btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
      // Activación por teclado / lector de pantalla (click sin puntero).
      btn.addEventListener('click', (ev: MouseEvent) => {
        if (ev.detail !== 0) return;
        this.opts.onPress(def.action, def.id);
        this.opts.onRelease(def.action, def.id);
      });
      this.buttons.set(def.id, btn);
      this.root.appendChild(btn);
    }
  }

  private onDown(def: PadButtonDef, btn: HTMLButtonElement, ev: PointerEvent) {
    ev.preventDefault();
    ev.stopPropagation();
    try { btn.setPointerCapture(ev.pointerId); } catch { /* ignore */ }
    btn.classList.add('pressed');
    btn.setAttribute('aria-pressed', 'true');
    this.held.set(def.id, 0);
    this.opts.onPress(def.action, def.id);
    if (REPEAT_IDS.has(def.id)) {
      const t = window.setTimeout(() => {
        this.timers.set(def.id, window.setInterval(() => this.opts.onPress(def.action, def.id), REPEAT_DELAY * 1000));
      }, REPEAT_DELAY * 1000);
      this.timers.set(def.id + ':delay', t);
    }
    if (this.opts.onLongPress && INFO_IDS.has(def.id)) {
      const t = window.setTimeout(() => this.opts.onLongPress!(def.id), 650);
      this.timers.set(def.id + ':long', t);
    }
  }

  private onUp(def: PadButtonDef, btn: HTMLButtonElement, ev: PointerEvent) {
    ev.preventDefault();
    ev.stopPropagation();
    btn.classList.remove('pressed');
    btn.setAttribute('aria-pressed', 'false');
    this.held.delete(def.id);
    const interval = this.timers.get(def.id);
    if (interval) { window.clearInterval(interval); this.timers.delete(def.id); }
    const delay = this.timers.get(def.id + ':delay');
    if (delay) { window.clearTimeout(delay); this.timers.delete(def.id + ':delay'); }
    const long = this.timers.get(def.id + ':long');
    if (long) { window.clearTimeout(long); this.timers.delete(def.id + ':long'); }
    this.opts.onRelease(def.action, def.id);
  }

  /** Interacción contextual: actualiza la etiqueta del botón "Usar". */
  setInteractLabel(text: string) {
    const btn = this.buttons.get('interact');
    if (!btn) return;
    const small = btn.querySelector('small');
    if (small && small.textContent !== text) small.textContent = text;
    btn.setAttribute('aria-label', text);
  }

  setVisible(v: boolean) {
    this.root.style.display = v ? '' : 'none';
    if (!v) {
      for (const btn of this.buttons.values()) btn.classList.remove('pressed');
      this.held.clear();
    }
  }

  /** Reordena los botones (ids) para adaptación al jugador. */
  setOrder(order: string[]) {
    const pos = new Map(order.map((id, i) => [id, i]));
    const sorted = this.defs.slice().sort((a, b) => (pos.get(a.id) ?? 99) - (pos.get(b.id) ?? 99));
    this.defs = sorted;
    this.build();
  }

  getOrder(): string[] { return this.defs.map((d) => d.id); }

  destroy() {
    for (const t of this.timers.values()) {
      window.clearTimeout(t);
      window.clearInterval(t);
    }
    this.timers.clear();
    this.root.remove();
  }
}
