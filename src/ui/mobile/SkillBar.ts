// ============================================================================
//  ISEKAI — Barra de habilidades rápidas (4 ranuras) con enfriamiento
// ============================================================================

import { el } from './dom';
import type { MobileSkillSlot } from './types';

export interface SkillBarOptions {
  onUse: (index: number) => void;
  onPick: (index: number) => void;
  slots?: number;
}

interface SlotState {
  btn: HTMLButtonElement;
  icon: HTMLElement;
  cd: HTMLElement;
  mana: HTMLElement;
  key: HTMLElement;
  cooldown: number;
  cooldownMax: number;
  lastSecond: number;
  skill: MobileSkillSlot | null;
}

export class SkillBar {
  root: HTMLDivElement;
  private slots: SlotState[] = [];
  private opts: SkillBarOptions;
  private count: number;

  constructor(opts: SkillBarOptions) {
    this.opts = opts;
    this.count = opts.slots ?? 4;
    this.root = el('div', { class: 'mui-skillbar', role: 'group', aria: { label: 'Habilidades rápidas' } });
    this.build();
  }

  private build() {
    this.root.innerHTML = '';
    this.slots = [];
    for (let i = 0; i < this.count; i++) {
      const icon = el('span', { class: 'mui-slot-icon', text: '·', attrs: { 'aria-hidden': 'true' } });
      const cd = el('span', { class: 'mui-slot-cd', attrs: { 'aria-hidden': 'true' } });
      const mana = el('span', { class: 'mui-slot-mana', attrs: { 'aria-hidden': 'true' } });
      const key = el('span', { class: 'mui-slot-key', text: String(i + 1), attrs: { 'aria-hidden': 'true' } });
      const btn = el('button', {
        class: 'mui-slot',
        type: 'button',
        attrs: { 'data-slot': String(i) },
        aria: { label: 'Habilidad ' + (i + 1) + ' vacía', disabled: 'true' },
      }, [key, icon, mana, cd]);
      // Toque corto = lanzar; pulsación larga = cambiar la habilidad asignada.
      let longTimer = 0;
      let longFired = false;
      btn.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        longFired = false;
        window.clearTimeout(longTimer);
        longTimer = window.setTimeout(() => { longFired = true; this.opts.onPick(i); }, 550);
      });
      const endPress = () => {
        window.clearTimeout(longTimer);
        if (!longFired) this.opts.onUse(i);
      };
      btn.addEventListener('pointerup', endPress);
      btn.addEventListener('pointercancel', () => window.clearTimeout(longTimer));
      btn.addEventListener('pointerleave', () => window.clearTimeout(longTimer));
      btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
      // Activación por teclado / lector de pantalla (click sin puntero).
      btn.addEventListener('click', (ev: MouseEvent) => {
        if (ev.detail !== 0) return;
        this.opts.onPick(i);
      });
      this.slots.push({ btn, icon, cd, mana, key, cooldown: 0, cooldownMax: 0, lastSecond: -1, skill: null });
      this.root.appendChild(btn);
    }
    const add = el('button', {
      class: 'mui-slot-add',
      type: 'button',
      text: '＋',
      aria: { label: 'Elegir habilidad para las ranuras' },
    });
    add.addEventListener('click', () => this.opts.onPick(-1));
    this.root.appendChild(add);
  }

  setSkills(skills: MobileSkillSlot[]) {
    for (let i = 0; i < this.slots.length; i++) {
      const st = this.slots[i];
      const s = skills[i] || null;
      st.skill = s;
      if (!s) {
        st.icon.textContent = '·';
        st.cd.textContent = '';
        st.mana.textContent = '';
        st.cooldown = 0;
        st.cooldownMax = 0;
        st.btn.setAttribute('aria-label', 'Habilidad ' + (i + 1) + ' vacía');
        st.btn.setAttribute('aria-disabled', 'true');
        continue;
      }
      st.icon.textContent = s.icon || '✦';
      st.cooldown = Math.max(0, s.cooldown || 0);
      st.cooldownMax = Math.max(st.cooldown, s.cooldownMax || 0);
      st.mana.textContent = s.mana ? String(s.mana) : '';
      const cdTxt = st.cooldown > 0 ? ' (' + Math.ceil(st.cooldown) + ' s)' : '';
      st.btn.setAttribute('aria-label', s.name + cdTxt + (s.disabled ? ', no disponible' : ''));
      st.btn.setAttribute('aria-disabled', s.disabled ? 'true' : 'false');
      st.lastSecond = Math.ceil(st.cooldown);
      this.paint(st);
    }
  }

  private paint(st: SlotState) {
    if (st.cooldown > 0) {
      st.cd.textContent = st.cooldown >= 1 ? String(Math.ceil(st.cooldown)) : st.cooldown.toFixed(1);
      st.cd.style.display = '';
      const frac = st.cooldownMax > 0 ? Math.min(1, st.cooldown / st.cooldownMax) : 0;
      st.cd.style.background = 'rgba(0,0,0,' + (0.45 + frac * 0.35).toFixed(2) + ')';
    } else {
      st.cd.textContent = '';
      st.cd.style.display = 'none';
    }
  }

  update(dt: number) {
    for (const st of this.slots) {
      if (st.cooldown > 0) {
        st.cooldown = Math.max(0, st.cooldown - dt);
        this.paint(st);
        const sec = Math.ceil(st.cooldown);
        if (sec !== st.lastSecond) {
          st.lastSecond = sec;
          const s = st.skill;
          if (s) st.btn.setAttribute('aria-label', s.name + (st.cooldown > 0 ? ' (' + sec + ' s)' : ''));
        }
      }
    }
  }

  setVisible(v: boolean) {
    this.root.style.display = v ? '' : 'none';
  }
}
