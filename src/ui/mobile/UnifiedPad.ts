// ============================================================================
//  ISEKAI — Cluster de acciones táctiles unificado (ataque + habilidades)
//  Circular, compacto, con ranura de ataque principal + 4-5 habilidades
// ============================================================================

import { el } from './dom';
import { mobileIcon } from './icons';
import type { MobileSkillSlot } from './types';

export interface UnifiedPadOptions {
  onAttack: () => void;
  onHeavy: () => void;
  onSkill: (index: number) => void;
  onSkillPick: (index: number) => void;
  onInteract: () => void;
  onBlock: (hold: boolean) => void;
  onDodge: () => void;
  onJump: () => void;
  /** Callback al mantener pulsado un botón (para info contextual). */
  onLongPress?: (id: string) => void;
  /** Etiqueta contextual del botón de interacción. */
  interactLabel?: () => string;
  /** Habilidades asignadas (para mostrar iconos/enfriamiento). */
  skills?: MobileSkillSlot[];
  /** Ranura de ataque seleccionada (0-3 para habilidades, -1 para ataque básico). */
  selectedSlot?: number;
}

export const UNIFIED_PAD_LAYOUT = {
  centerX: 100, centerY: 102, skillRadius: 70, skillSize: 56, actionSize: 56,
  action: {
    interact: [156, 172] as const,
    block: [216, 34] as const,
    dodge: [228, 94] as const,
    jump: [228, 154] as const,
    heavy: [29, 171] as const,
  },
};

export function responsivePadScale(width: number, height: number) {
  const shortSide = Math.min(Math.max(1, width), Math.max(1, height));
  return Math.max(0.86, Math.min(1, shortSide / 520));
}

export function acceptsTouchRelease(activePointerId: number | undefined, eventPointerId: number) {
  return activePointerId !== undefined && activePointerId === eventPointerId;
}

export class UnifiedPad {
  root: HTMLDivElement;
  private opts: UnifiedPadOptions;
  private buttons = new Map<string, HTMLButtonElement>();
  private skillSlots: HTMLButtonElement[] = [];
  private attackBtn!: HTMLButtonElement;
  private interactBtn!: HTMLButtonElement;
  private held = new Map<string, number>();
  private heldReleases = new Map<string, () => void>();
  private skillCancels: (() => void)[] = [];
  private longPressTimers = new Map<string, number>();

  constructor(opts: UnifiedPadOptions) {
    this.opts = opts;
    this.root = el('div', { class: 'mui-unified-pad', role: 'group', aria: { label: 'Controles de combate y habilidades' } });
    this.build();
  }

  private build() {
    this.root.innerHTML = '';
    this.buttons.clear();
    this.skillSlots = [];

    // Layout circular: centro = ataque principal, alrededor = habilidades 1-4, interact/block/dodge/jump en posiciones cardinales
    // Zonas separadas: combate a la izquierda y acciones auxiliares a la
    // derecha. Nunca se pisan aunque el viewport aplique escala móvil.
    const { centerX, centerY, skillRadius } = UNIFIED_PAD_LAYOUT;

    // Botón de ATAQUE PRINCIPAL (centro, grande)
    this.attackBtn = this.createButton('attack', 'Atacar', centerX, centerY, true, () => this.opts.onAttack());
    this.root.appendChild(this.attackBtn);
    this.root.appendChild(this.createButton('heavy', 'Fuerte', ...UNIFIED_PAD_LAYOUT.action.heavy, false, this.opts.onHeavy));

    // 4 ranuras de HABILIDADES alrededor del ataque (posición 1-4)
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI / 2) - Math.PI / 2; // arriba, derecha, abajo, izquierda
      const x = centerX + skillRadius * Math.cos(angle);
      const y = centerY + skillRadius * Math.sin(angle);
      const btn = this.createSkillSlot(i, x, y);
      this.skillSlots.push(btn);
      this.root.appendChild(btn);
    }

    // Botones de ACCIÓN en posiciones cardinales externas
    // Interactuar solo aparece cuando existe un objetivo cercano.
    this.interactBtn = this.createButton('interact', 'Interactuar', ...UNIFIED_PAD_LAYOUT.action.interact, false, () => this.opts.onInteract());
    this.interactBtn.style.display = 'none'; // Solo visible cuando hay interacción
    this.root.appendChild(this.interactBtn);

    // Bloquear (izquierda - hold)
    const blockBtn = this.createButton('block', 'Bloquear', ...UNIFIED_PAD_LAYOUT.action.block, false, (hold) => this.opts.onBlock(hold), true);
    this.root.appendChild(blockBtn);

    // Esquivar (abajo)
    const dodgeBtn = this.createButton('dodge', 'Esquivar', ...UNIFIED_PAD_LAYOUT.action.dodge, false, () => this.opts.onDodge());
    this.root.appendChild(dodgeBtn);

    // Saltar (derecha)
    const jumpBtn = this.createButton('jump', 'Saltar', ...UNIFIED_PAD_LAYOUT.action.jump, false, () => this.opts.onJump());
    this.root.appendChild(jumpBtn);

    // Aplicar habilidades si existen
    if (this.opts.skills) this.setSkills(this.opts.skills);
  }

  private createButton(
    id: string,
    label: string,
    cx: number,
    cy: number,
    primary: boolean,
    onAction: (hold?: boolean) => void,
    hold = false
  ): HTMLButtonElement {
    const size = primary ? 80 : UNIFIED_PAD_LAYOUT.actionSize;
    const iconSize = primary ? 2.2 : 1.3;
    const btn = el('button', {
      class: `mui-upad-btn${primary ? ' primary' : ''}${hold ? ' hold' : ''}`,
      type: 'button',
      attrs: { 'data-upad-id': id, title: label },
      style: {
        left: (cx - size / 2) + 'px',
        top: (cy - size / 2) + 'px',
        width: size + 'px',
        height: size + 'px',
        fontSize: iconSize + 'em',
      },
      aria: { label, pressed: 'false' },
    }, [
      mobileIcon(id),
    ]);

    btn.addEventListener('pointerdown', (ev) => this.onDown(id, btn, ev, onAction, hold));
    btn.addEventListener('pointerup', (ev) => this.onUp(id, btn, ev));
    btn.addEventListener('pointercancel', (ev) => this.onUp(id, btn, ev));
    btn.addEventListener('lostpointercapture', (ev) => this.onUp(id, btn, ev));
    btn.addEventListener('contextmenu', (ev) => ev.preventDefault());

    // Click sin puntero (teclado/accesibilidad)
    btn.addEventListener('click', (ev: MouseEvent) => {
      if (ev.detail !== 0) return;
      if (hold) { onAction(true); onAction(false); }
      else onAction(false);
    });

    this.buttons.set(id, btn);
    return btn;
  }

  private createSkillSlot(index: number, cx: number, cy: number): HTMLButtonElement {
    const size = UNIFIED_PAD_LAYOUT.skillSize;
    const btn = el('button', {
      class: 'mui-upad-skill',
      type: 'button',
      attrs: { 'data-skill-index': String(index) },
      style: {
        left: (cx - size / 2) + 'px',
        top: (cy - size / 2) + 'px',
        width: size + 'px',
        height: size + 'px',
      },
      aria: { label: 'Habilidad ' + (index + 1) + ' vacía', disabled: 'true' },
    }, [
      el('span', { class: 'mui-upad-skill-icon', attrs: { 'aria-hidden': 'true' }, text: '·' }),
      el('span', { class: 'mui-upad-skill-cd', attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'mui-upad-skill-mana', attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'mui-upad-skill-key', attrs: { 'aria-hidden': 'true' }, text: String(index + 1) }),
    ]);

    let longTimer = 0;
    let pointerId: number | undefined;
    let longFired = false;
    const cancel = () => { window.clearTimeout(longTimer); pointerId = undefined; };
    this.skillCancels.push(cancel);
    btn.addEventListener('pointerdown', (ev) => {
      if (pointerId !== undefined) return;
      ev.preventDefault(); ev.stopPropagation();
      pointerId = ev.pointerId;
      longFired = false;
      try { btn.setPointerCapture(ev.pointerId); } catch {}
      longTimer = window.setTimeout(() => {
        longFired = true;
        this.opts.onSkillPick(index);
      }, 550);
    });
    btn.addEventListener('pointerup', (ev) => {
      if (!acceptsTouchRelease(pointerId, ev.pointerId)) return;
      ev.stopPropagation();
      const bounds = btn.getBoundingClientRect();
      const inside = ev.clientX >= bounds.left && ev.clientX <= bounds.right && ev.clientY >= bounds.top && ev.clientY <= bounds.bottom;
      cancel();
      if (!longFired && inside) {
        if (this.opts.skills?.[index]) this.opts.onSkill(index);
        else this.opts.onSkillPick(index);
      }
    });
    for (const event of ['pointercancel', 'lostpointercapture']) {
      btn.addEventListener(event, (ev: PointerEvent) => { if (acceptsTouchRelease(pointerId, ev.pointerId)) cancel(); });
    }
    btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
    btn.addEventListener('click', (ev: MouseEvent) => {
      if (ev.detail !== 0) return;
      if (this.opts.skills?.[index]) this.opts.onSkill(index);
      else this.opts.onSkillPick(index);
    });

    return btn;
  }

  private onDown(id: string, btn: HTMLButtonElement, ev: PointerEvent, onAction: (hold?: boolean) => void, hold: boolean) {
    ev.preventDefault(); ev.stopPropagation();
    if (this.held.has(id)) return;
    try { btn.setPointerCapture(ev.pointerId); } catch { }
    btn.classList.add('pressed');
    btn.setAttribute('aria-pressed', 'true');
    this.held.set(id, ev.pointerId);
    onAction(hold);
    if (hold) {
      this.heldReleases.set(id, () => onAction(false));
      const t = window.setTimeout(() => this.opts.onLongPress?.(id), 650);
      this.longPressTimers.set(id, t);
    }
  }

  private onUp(id: string, btn: HTMLButtonElement, ev: PointerEvent) {
    ev.preventDefault(); ev.stopPropagation();
    if (!acceptsTouchRelease(this.held.get(id), ev.pointerId)) return;
    btn.classList.remove('pressed');
    btn.setAttribute('aria-pressed', 'false');
    this.held.delete(id);
    const lp = this.longPressTimers.get(id);
    if (lp) { window.clearTimeout(lp); this.longPressTimers.delete(id); }
    const release = this.heldReleases.get(id);
    if (release) { this.heldReleases.delete(id); release(); }
  }

  /** Actualiza las habilidades mostradas en las ranuras 1-4. */
  setSkills(skills: MobileSkillSlot[]) {
    this.opts.skills = skills;
    for (let i = 0; i < this.skillSlots.length; i++) {
      const btn = this.skillSlots[i];
      const iconEl = btn.querySelector('.mui-upad-skill-icon') as HTMLElement;
      const manaEl = btn.querySelector('.mui-upad-skill-mana') as HTMLElement;
      const s = skills[i];
      btn.toggleAttribute('data-empty', !s);
      if (!s) {
        iconEl.textContent = '+';
        this.updateSkillCooldown(i, 0, 0);
        manaEl.textContent = '';
        btn.setAttribute('aria-label', 'Equipar habilidad ' + (i + 1));
        btn.removeAttribute('aria-disabled');
        continue;
      }
      iconEl.textContent = s.icon || '✦';
      manaEl.textContent = s.mana ? String(s.mana) : '';
      btn.setAttribute('aria-label', s.name + (s.cooldown ? ' (' + Math.ceil(s.cooldown) + 's)' : '') + (s.disabled ? ', no disponible' : ''));
      btn.setAttribute('aria-disabled', s.disabled ? 'true' : 'false');
      this.updateSkillCooldown(i, s.cooldown || 0, s.cooldownMax || 0);
    }
  }

  private updateSkillCooldown(index: number, cooldown: number, cooldownMax: number) {
    const btn = this.skillSlots[index];
    const cdEl = btn.querySelector('.mui-upad-skill-cd') as HTMLElement;
    if (cooldown > 0) {
      cdEl.textContent = cooldown >= 1 ? String(Math.ceil(cooldown)) : cooldown.toFixed(1);
      cdEl.style.display = '';
      const frac = cooldownMax > 0 ? Math.min(1, cooldown / cooldownMax) : 0;
      cdEl.style.background = 'rgba(0,0,0,' + (0.45 + frac * 0.35).toFixed(2) + ')';
    } else {
      cdEl.textContent = '';
      cdEl.style.display = 'none';
    }
  }

  /** Actualiza enfriamientos (llamar cada frame). */
  update(dt: number) {
    const skills = this.opts.skills;
    if (!skills) return;
    for (let i = 0; i < Math.min(skills.length, this.skillSlots.length); i++) {
      const s = skills[i];
      if (s && s.cooldown > 0) {
        s.cooldown = Math.max(0, s.cooldown - dt);
        this.updateSkillCooldown(i, s.cooldown, s.cooldownMax || 0);
      }
    }
  }

  /** Muestra/oculta el botón de interacción contextual. */
  setInteractVisible(visible: boolean, label?: string) {
    if (this.interactBtn) {
      this.interactBtn.style.display = visible ? '' : 'none';
      const name = label || 'Interactuar';
      if (visible && this.interactBtn.getAttribute('aria-label') !== name) {
        const icon = /^Hablar/.test(name) ? 'talk' : /puerta|^Entrar|^Salir/.test(name) ? 'door' : 'interact';
        this.interactBtn.replaceChildren(mobileIcon(icon));
        this.interactBtn.setAttribute('aria-label', name);
        this.interactBtn.title = name;
      }
    }
  }

  /** Resalta la ranura seleccionada. */
  setSelectedSlot(slot: number) {
    this.skillSlots.forEach((btn, i) => {
      btn.classList.toggle('selected', i === slot);
    });
    if (slot === -1) this.attackBtn.classList.add('selected');
    else this.attackBtn.classList.remove('selected');
  }

  setVisible(v: boolean) {
    this.root.style.display = v ? '' : 'none';
    if (!v) this.reset();
  }

  reset() {
    for (const btn of this.buttons.values()) {
      btn.classList.remove('pressed');
      btn.setAttribute('aria-pressed', 'false');
    }
    for (const release of this.heldReleases.values()) release();
    this.heldReleases.clear();
    this.held.clear();
    for (const timer of this.longPressTimers.values()) window.clearTimeout(timer);
    this.longPressTimers.clear();
    for (const cancel of this.skillCancels) cancel();
  }

  destroy() {
    this.reset();
    this.root.remove();
  }
}
