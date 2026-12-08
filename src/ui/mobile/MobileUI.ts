import { mobileIcon } from './icons';
// ============================================================================
//  ISEKAI — Orquestador de la interfaz móvil y táctil (HUD estilo Genshin/BDO)
// ============================================================================

import './mobile.css';
import { el, clear, fmtNum, fmtClock, vibrate } from './dom';
import { Joystick } from './Joystick';
import { responsivePadScale, UnifiedPad } from './UnifiedPad';
import { Minimap } from './Minimap';
import { Panels } from './Panels';
import type { Action, Input } from '../../core/Input';
import type { bus } from '../../core/Bus';
import type { MobileA11y, MobileAdapter, MobileTargetEnemy, PanelId, Settings, ToastKind } from './types';
import type { MobileSkillSlot } from './types';

type BusLike = typeof bus;

export interface MobileUIOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  input: Input;
  bus?: BusLike;
  adapter: Partial<MobileAdapter> & Record<string, any>;
  alwaysShowTouch?: boolean;
}

const COMPASS_POINTS = [
  { label: 'N', card: true }, { label: '·', card: false },
  { label: 'NE', card: false }, { label: '·', card: false },
  { label: 'E', card: true }, { label: '·', card: false },
  { label: 'SE', card: false }, { label: '·', card: false },
  { label: 'S', card: true }, { label: '·', card: false },
  { label: 'SO', card: false }, { label: '·', card: false },
  { label: 'O', card: true }, { label: '·', card: false },
  { label: 'NO', card: false }, { label: '·', card: false },
];

export class MobileUI {
  readonly root: HTMLDivElement;
  private host: HTMLElement;
  private canvas: HTMLCanvasElement;
  private input: Input;
  private bus?: BusLike;
  private adapter: Record<string, any>;
  private alwaysShowTouch: boolean;

  // Reticle
  private reticleEl: HTMLDivElement;
  private hitConfirmTimer?: number;

  // Vitals (top-left)
  private vitalsEl: HTMLDivElement;
  private worldStatusEl: HTMLDivElement;
  private avatarEl: HTMLDivElement;
  private lvlEl: HTMLSpanElement;
  private nameEl: HTMLSpanElement;
  private goldEl: HTMLSpanElement;
  private hpBarEl: HTMLDivElement;
  private hpFillEl: HTMLElement;
  private hpTextEl: HTMLSpanElement;
  private mpBarEl: HTMLDivElement;
  private mpFillEl: HTMLElement;
  private hungerFillEl: HTMLElement;
  private hungerBarEl: HTMLDivElement;
  private mpTextEl: HTMLSpanElement;
  private xpBarEl: HTMLDivElement;
  private xpFillEl: HTMLElement;

  // Top center: compass + active quest tracker
  private compassEl: HTMLDivElement;
  private compassStripEl: HTMLDivElement;
  private trackerEl: HTMLDivElement;

  // Top right: buttons only (no minimap)
  private topRightEl: HTMLDivElement;
  private minimap: Minimap;
  private lockBtn: HTMLButtonElement;
  private mapBtn: HTMLButtonElement;
  private fsBtn: HTMLButtonElement;
  private menuBtn: HTMLButtonElement;
  private sprintBtn: HTMLButtonElement;

  // Enemy target bar (center-top, only in combat)
  private targetBarEl: HTMLDivElement;
  private targetNameEl: HTMLDivElement;
  private targetElementEl: HTMLDivElement;
  private targetHpFillEl: HTMLElement;

  // Toasts, dialogue, live region
  private toastsEl: HTMLDivElement;
  private dialogueEl: HTMLDivElement;
  private dialogueNameEl: HTMLDivElement;
  private dialogueTextEl: HTMLDivElement;
  private dialogueChoicesEl: HTMLDivElement;
  private liveEl: HTMLDivElement;

  // Touch layer
  private touchLayerEl: HTMLDivElement;
  private rotateHintEl: HTMLDivElement;

  // Controls
  private joystick: Joystick;
  private unifiedPad: UnifiedPad;
  private panels: Panels;

  private gameplayVisible = false;
  private touchVisible = false;
  private sprintActive = false;
  private firstPerson = true;
  private hudTimer = 0;
  private readonly resetTouches = () => {
    this.joystick?.reset();
    this.unifiedPad?.reset();
    this.lookPointerId = null;
  };
  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;

  private settings: Settings = {
    quality: 'high', cameraSens: 1, inversion: false,
    music: 0.55, sfx: 0.8, showDamage: true, autoSave: true,
    showFps: false, language: 'es', uiScale: 1, renderScale: 1,
    leftHanded: false,
  };

  private a11y: MobileA11y = {
    reduceMotion: false, highContrast: false, screenReader: false,
    largeText: false, bigText: false, noMotion: false,
  };

  constructor(
    optsOrRoot: MobileUIOptions | HTMLElement,
    canvas?: HTMLCanvasElement,
    input?: Input,
    bus?: BusLike,
    adapter?: Record<string, any>,
    alwaysShowTouch = false,
  ) {
    const opts: MobileUIOptions = optsOrRoot instanceof HTMLElement
      ? { root: optsOrRoot, canvas: canvas!, input: input!, bus, adapter: adapter || {}, alwaysShowTouch }
      : optsOrRoot;

    this.host = opts.root;
    this.canvas = opts.canvas;
    this.input = opts.input;
    this.bus = opts.bus;
    this.adapter = opts.adapter || {};
    this.alwaysShowTouch = !!opts.alwaysShowTouch;

    const existingSettings = this.adapter.settings?.();
    if (existingSettings) Object.assign(this.settings, existingSettings);

    // El juego es FPS exclusivamente: reflejarlo desde el primer frame evita
    // un destello de HUD de tercera persona durante la carga.
    this.root = el('div', { class: 'mui-root mui-fp' });

    this.buildReticle();
    this.buildVitals();
    this.buildCompass();
    this.buildTopRight();
    this.buildTargetBar();
    this.buildToastsAndDialogue();
    this.buildTouchControls();
    this.buildRotateHint();
    this.buildPanels();

    this.root.appendChild(this.reticleEl);
    this.root.appendChild(this.vitalsEl);
    this.root.appendChild(this.targetBarEl);
    this.root.appendChild(this.compassEl);
    this.root.appendChild(this.topRightEl);
    this.root.appendChild(this.trackerEl);
    this.root.appendChild(this.toastsEl);
    this.root.appendChild(this.dialogueEl);
    this.root.appendChild(this.liveEl);
    this.root.appendChild(this.touchLayerEl);
    this.root.appendChild(this.rotateHintEl);
    for (const sheet of this.panels.sheets.values()) {
      this.root.appendChild(sheet.root);
    }

    this.host.appendChild(this.root);
    this.bindCanvasTouchLook();
    this.applySettings(this.settings);
    this.updateResponsiveScale();
    window.addEventListener('resize', () => this.updateResponsiveScale(), { passive: true });

    const hasTouch = this.alwaysShowTouch || ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this.setTouchVisible(hasTouch);
  }

  /** Escala el lienzo táctil según el viewport real, no según la resolución
   * física del panel. Evita que el pad circular desborde en Android estrecho. */
  private updateResponsiveScale() {
    const width = window.visualViewport?.width ?? window.innerWidth;
    const height = window.visualViewport?.height ?? window.innerHeight;
    this.root.style.setProperty('--mui-pad-scale', String(responsivePadScale(width, height)));
    this.syncControlVisibility();
  }

  private buildReticle() {
    this.reticleEl = el('div', { class: 'mui-reticle', attrs: { 'aria-hidden': 'true' } }, [
      el('span', { class: 'mui-ret-dot' }),
      el('span', { class: 'mui-ret-arm mui-ret-t' }),
      el('span', { class: 'mui-ret-arm mui-ret-b' }),
      el('span', { class: 'mui-ret-arm mui-ret-l' }),
      el('span', { class: 'mui-ret-arm mui-ret-r' }),
    ]);
  }

  private buildVitals() {
    // Avatar circular
    this.avatarEl = el('div', { class: 'mui-avatar', attrs: { 'aria-hidden': 'true' } });

    this.lvlEl = el('span', { class: 'mui-lvl', text: 'Nv.1' });
    this.nameEl = el('span', { class: 'mui-name', text: 'Aventurero' });
    this.goldEl = el('span', { class: 'mui-gold', text: '0 🪙' });

    this.hpFillEl = el('i');
    this.hpTextEl = el('span', { text: '100 / 100', class: 'mui-bar-text' });
    this.hpBarEl = el('div', {
      class: 'mui-bar mui-bar-hp', role: 'progressbar',
      aria: { label: 'Vida', valuemin: 0, valuemax: 100, valuenow: 100 },
    }, [this.hpFillEl, this.hpTextEl]);

    this.mpFillEl = el('i');
    this.mpTextEl = el('span', { text: '50 / 50', class: 'mui-bar-text' });
    this.mpBarEl = el('div', {
      class: 'mui-bar mui-bar-mp', role: 'progressbar',
      aria: { label: 'Maná', valuemin: 0, valuemax: 50, valuenow: 50 },
    }, [this.mpFillEl, this.mpTextEl]);

    this.hungerFillEl = el('i');
    this.hungerBarEl = el('div', {
      class: 'mui-bar mui-bar-hunger', role: 'progressbar',
      aria: { label: 'Saciedad', valuemin: 0, valuemax: 100, valuenow: 100 },
    }, [this.hungerFillEl, el('span', { text: '🍲', class: 'mui-bar-text', aria: { hidden: true } })]);

    this.xpFillEl = el('i');
    this.xpBarEl = el('div', {
      class: 'mui-bar mui-bar-xp', role: 'progressbar',
      aria: { label: 'Experiencia', valuemin: 0, valuemax: 100, valuenow: 0 },
    }, [this.xpFillEl]);

    const topRow = el('div', { class: 'mui-vitals-top' }, [
      this.avatarEl,
      el('div', { class: 'mui-vitals-info' }, [
        el('div', { class: 'mui-vitals-name-row' }, [this.lvlEl, this.nameEl, this.goldEl]),
        this.hpBarEl,
        this.mpBarEl,
        this.hungerBarEl,
        this.xpBarEl,
      ]),
    ]);

    this.worldStatusEl = el('div', { class: 'mui-world-status' });
    this.vitalsEl = el('div', { class: 'mui-vitals' }, [topRow, this.worldStatusEl]);
  }

  private buildCompass() {
    this.compassStripEl = el('div', { class: 'mui-compass-strip' });
    for (let rep = 0; rep < 3; rep++) {
      for (const p of COMPASS_POINTS) {
        this.compassStripEl.appendChild(el('span', { class: p.card ? 'card' : '', text: p.label }));
      }
    }
    this.compassEl = el('div', { class: 'mui-compass', attrs: { 'aria-hidden': 'true' } }, [this.compassStripEl]);

    this.trackerEl = el('div', { class: 'mui-tracker' });
  }

  private buildTopRight() {
    this.lockBtn = el('button', {
      class: 'mui-icon-btn mui-lock-btn', type: 'button',
      aria: { label: 'Fijar objetivo', pressed: 'false' },
      on: { click: () => this.toggleLock() },
    }, [mobileIcon('lock')]);

    this.mapBtn = el('button', {
      class: 'mui-icon-btn mui-map-btn', type: 'button',
      aria: { label: 'Abrir mapa mundial' },
      on: { click: () => this.togglePanel('map') },
    }, [mobileIcon('map')]);

    this.fsBtn = el('button', {
      class: 'mui-icon-btn', type: 'button',
      aria: { label: 'Pantalla completa' },
      on: { click: () => this.toggleFullscreen() },
    }, [mobileIcon('fullscreen')]);

    this.menuBtn = el('button', {
      class: 'mui-icon-btn', type: 'button',
      aria: { label: 'Abrir menú' },
      on: { click: () => this.togglePanel('pause') },
    }, [mobileIcon('menu')]);

    this.sprintBtn = el('button', {
      class: 'mui-icon-btn mui-sprint-btn', type: 'button',
      aria: { label: 'Correr', pressed: 'false' },
      on: { click: () => this.toggleSprint() },
    }, [mobileIcon('sprint')]);

    this.minimap = new Minimap(104);

    this.topRightEl = el('div', { class: 'mui-topright' }, [
      // Minimap removed from HUD per requirements
      el('div', { class: 'mui-btnrow' }, [this.lockBtn, this.mapBtn, ...(document.fullscreenEnabled ? [this.fsBtn] : []), this.menuBtn]),
      this.sprintBtn,
    ]);
  }

  private buildTargetBar() {
    this.targetHpFillEl = el('i');
    this.targetNameEl = el('div', { class: 'mui-targetbar-name' });
    this.targetElementEl = el('div', { class: 'mui-targetbar-element' });
    this.targetBarEl = el('div', { class: 'mui-targetbar', attrs: { 'aria-hidden': 'true' } }, [
      this.targetNameEl,
      this.targetElementEl,
      el('div', { class: 'mui-targetbar-hp' }, [this.targetHpFillEl]),
    ]);
  }

  private buildToastsAndDialogue() {
    this.toastsEl = el('div', { class: 'mui-toasts', attrs: { 'aria-live': 'polite' } });
    this.liveEl = el('div', { class: 'mui-sr', attrs: { 'aria-live': 'polite' } });

    this.dialogueNameEl = el('div', { class: 'mui-dialogue-name' });
    this.dialogueTextEl = el('div', { class: 'mui-dialogue-text' });
    this.dialogueChoicesEl = el('div', { class: 'mui-dialogue-choices' });
    this.dialogueEl = el('div', { class: 'mui-dialogue', style: { display: 'none' } }, [
      this.dialogueNameEl, this.dialogueTextEl, this.dialogueChoicesEl,
    ]);
  }

  private buildTouchControls() {
    this.joystick = new Joystick({
      size: 128,
      onChange: (x, y) => this.input.setJoystick(x, y),
      onEnd: () => this.input.setJoystick(0, 0),
    });

    this.unifiedPad = new UnifiedPad({
      onAttack: () => { vibrate(10); this.input.press('attack'); },
      onHeavy: () => { vibrate(14); this.input.press('heavy'); },
      onSkill: (index) => { if (!this.controlsBlocked) { vibrate(10); this.adapter.useSkill?.(index); } },
      onSkillPick: (index) => this.openSkillPicker(index < 0 ? 0 : index),
      onInteract: () => { vibrate(10); this.input.press('interact'); },
      onBlock: (hold) => { if (hold) this.input.press('block'); else this.input.down.delete('block'); },
      onDodge: () => { vibrate(10); this.input.press('dodge'); },
      onJump: () => { vibrate(10); this.input.press('jump'); },
      interactLabel: () => this.adapter.interactLabel?.() || 'Interactuar',
      skills: this.adapter.skills?.(),
    });

    this.touchLayerEl = el('div', { class: 'mui-touch' }, [
      this.joystick.root,
      this.unifiedPad.root,
    ]);
  }

  private buildRotateHint() {
    const dismissRotate = el('button', {
      class: 'mui-btn', type: 'button', text: 'Seguir en vertical',
      on: { click: () => { this.rotateHintEl.classList.add('dismissed'); this.syncControlVisibility(); } },
    });
    this.rotateHintEl = el('div', { class: 'mui-rotate-hint', role: 'dialog', aria: { label: 'Orientación de pantalla' }, attrs: { hidden: '' } }, [
      el('div', { class: 'mui-rotate-icon', text: '📱' }),
      el('div', { class: 'mui-rotate-text', text: 'Gira el dispositivo a horizontal para jugar cómodamente' }),
      dismissRotate,
    ]);
  }

  private buildPanels() {
    this.panels = new Panels({
      adapter: this.adapter as any,
      catalog: { items: [], skills: [], quests: [], recipes: [] },
      settings: this.settings,
      a11y: this.a11y,
      notify: (text, kind) => this.notify(text, kind),
      applySettings: (s) => this.applySettings(s),
      setA11y: (patch) => this.setA11y(patch),
      openSkillPicker: (target) => this.openPanel('skillpicker', target),
      onVisibilityChange: () => this.syncControlVisibility(),
    });
  }

  private bindCanvasTouchLook() {
    this.canvas.addEventListener('pointerdown', this.onCanvasPointerDown, { passive: false });
    window.addEventListener('pointermove', this.onCanvasPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onCanvasPointerUp);
    window.addEventListener('pointercancel', this.onCanvasPointerUp);
    window.addEventListener('blur', this.resetTouches);
    document.addEventListener('visibilitychange', this.resetTouches);
  }

  private onCanvasPointerDown = (ev: PointerEvent) => {
    if (ev.pointerType === 'mouse' || !this.gameplayVisible || this.controlsBlocked) return;
    if (this.lookPointerId !== null) return;
    // Ignorar si el toque cae en joystick o unified pad
    const target = ev.target as HTMLElement;
    if (target.closest('.mui-joy, .mui-unified-pad, .mui-icon-btn')) return;
    this.lookPointerId = ev.pointerId;
    this.lookLastX = ev.clientX;
    this.lookLastY = ev.clientY;
    if (!this.touchVisible) this.setTouchVisible(true);
  };

  private onCanvasPointerMove = (ev: PointerEvent) => {
    if (ev.pointerId !== this.lookPointerId) return;
    if (!this.gameplayVisible || this.controlsBlocked) return;
    ev.preventDefault();
    const dx = ev.clientX - this.lookLastX;
    const dy = ev.clientY - this.lookLastY;
    this.lookLastX = ev.clientX;
    this.lookLastY = ev.clientY;
    this.handleLook(ev, dx * 1.35, dy * 1.35);
  };

  private onCanvasPointerUp = (ev: PointerEvent) => {
    if (ev.pointerId === this.lookPointerId) this.lookPointerId = null;
  };

  handleLook(_ev: any, dx: number, dy: number) {
    const sens = this.settings.cameraSens || 1;
    const inv = this.settings.inversion ? -1 : 1;
    this.input.addLook(dx * sens, dy * sens * inv);
  }

  update(dt: number) {
    if (!this.gameplayVisible) return;
    this.unifiedPad.update(dt);
    // Minimap no se muestra en HUD, solo en panel de mapa

    this.hudTimer += dt;
    if (this.hudTimer < 0.1) return;
    this.hudTimer = 0;

    const v = this.adapter.vitals?.();
    if (v) this.setVitals(v);

    const slots = this.adapter.skills?.();
    if (Array.isArray(slots)) this.setSkills(slots);

    const interact = this.adapter.interactLabel?.();
    this.unifiedPad.setInteractVisible(!!interact, interact);

    const locked = !!this.adapter.isLocked?.();
    this.lockBtn.classList.toggle('pressed', locked);
    this.lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false');
    this.root.classList.toggle('mui-lock', locked);

    // First person is fixed (no camera toggle)

    // Enemy target bar
    const target = this.adapter.targetEnemy?.();
    if (target) {
      this.targetBarEl.classList.add('visible');
      this.targetBarEl.classList.toggle('is-boss', target.isBoss);
      this.targetNameEl.innerHTML = target.name + (target.level ? ` <span class="level">Nv.${target.level}</span>` : '') + (target.isBoss ? ` <span class="boss-badge">👑 JEFE</span>` : '');
      this.targetElementEl.textContent = target.element;
      const hpPct = target.maxHp > 0 ? Math.max(0, Math.min(1, target.hp / target.maxHp)) : 0;
      this.targetHpFillEl.style.transform = `scaleX(${hpPct})`;
    } else {
      this.targetBarEl.classList.remove('visible', 'is-boss');
    }

    this.updateCompass(v?.heading ?? this.adapter.compass?.() ?? 0);
    this.updateTracker();
  }

  private fmtCoins(copper: number): string {
    const c = Math.max(0, Math.floor(copper));
    const gold = Math.floor(c / 10000);
    const silver = Math.floor((c % 10000) / 100);
    const copperRem = c % 100;
    const parts: string[] = [];
    if (gold) parts.push(`${gold} 🪙`);
    if (silver || gold) parts.push(`${silver} 🥈`);
    if (!gold && !silver) parts.push(`${copperRem} 🥉`);
    return parts.join(' ');
  }

  setVitals(v: {
    name: string; level: number; hp: number; maxHp: number; mp: number; maxMp: number;
    xp: number; xpNext: number; gold: number; region?: string; day?: number; hour?: number; weather?: string;
    hunger?: number;
    avatarColor?: string; avatarElement?: string;
  }) {
    this.lvlEl.textContent = 'Nv.' + v.level;
    this.nameEl.textContent = v.name;
    this.goldEl.innerHTML = this.fmtCoins(v.gold);
    const time = Math.floor((v.hour ?? 0) * 60) % 1440;
    const clock = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
    const conditions = [v.day === undefined ? '' : `Día ${v.day}`, clock, v.weather].filter(Boolean).join(' · ');
    if (this.worldStatusEl.textContent !== conditions) this.worldStatusEl.textContent = conditions;

    const hpPct = v.maxHp > 0 ? Math.max(0, Math.min(1, v.hp / v.maxHp)) : 0;
    this.hpFillEl.style.width = (hpPct * 100).toFixed(1) + '%';
    this.hpTextEl.textContent = `${Math.ceil(v.hp)} / ${Math.ceil(v.maxHp)}`;
    this.hpBarEl.setAttribute('aria-valuemax', String(Math.ceil(v.maxHp)));
    this.hpBarEl.setAttribute('aria-valuenow', String(Math.ceil(v.hp)));

    const mpPct = v.maxMp > 0 ? Math.max(0, Math.min(1, v.mp / v.maxMp)) : 0;
    this.mpFillEl.style.width = (mpPct * 100).toFixed(1) + '%';
    this.mpTextEl.textContent = `${Math.ceil(v.mp)} / ${Math.ceil(v.maxMp)}`;
    this.mpBarEl.setAttribute('aria-valuemax', String(Math.ceil(v.maxMp)));
    this.mpBarEl.setAttribute('aria-valuenow', String(Math.ceil(v.mp)));

    const hunger = Math.max(0, Math.min(100, v.hunger ?? 100));
    this.hungerFillEl.style.width = `${hunger.toFixed(1)}%`;
    this.hungerBarEl.setAttribute('aria-valuenow', String(Math.round(hunger)));
    this.hungerBarEl.title = `Saciedad ${Math.round(hunger)}%`;
    this.hungerBarEl.classList.toggle('low', hunger <= 20);

    const xpPct = v.xpNext > 0 ? Math.max(0, Math.min(1, v.xp / v.xpNext)) : 0;
    this.xpFillEl.style.width = (xpPct * 100).toFixed(1) + '%';
    this.xpBarEl.setAttribute('aria-valuemax', String(Math.ceil(v.xpNext)));
    this.xpBarEl.setAttribute('aria-valuenow', String(Math.ceil(v.xp)));

    // Avatar color por elemento
    if (v.avatarElement) {
      const colors: Record<string, string> = {
        fire: '#ff5a2a', water: '#2f9dff', ice: '#9fe8ff', wind: '#8fffc4',
        earth: '#c08a4a', lightning: '#ffe14a', light: '#fff4b8', dark: '#8a4dff',
        space: '#59b6ff', time: '#d9a2ff', gravity: '#9a8cff', nature: '#6fd85a',
        spirit: '#a8ffe0', physical: '#cfd8e6',
      };
      this.avatarEl.style.background = `radial-gradient(circle at 30% 30%, ${colors[v.avatarElement] ?? '#e8c37a'}, ${colors[v.avatarElement] ?? '#e8c37a'}80)`;
    }
  }

  setSkills(slots: MobileSkillSlot[]) {
    this.unifiedPad.setSkills(slots);
  }

  private updateCompass(headingRad: number) {
    const stepW = window.matchMedia('(orientation: landscape)').matches ? 38 : 44;
    const oneLoop = COMPASS_POINTS.length * stepW;
    const norm = (((headingRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
    const center = this.compassEl.clientWidth / 2;
    const x = center - oneLoop - norm * oneLoop;
    this.compassStripEl.style.transform = `translateX(${x.toFixed(1)}px)`;
  }

  private updateTracker() {
    const quests = this.adapter.quests?.() || [];
    const tracked = quests.find((q: any) => q.tracked && !q.completed) || quests.find((q: any) => !q.completed);
    clear(this.trackerEl);
    if (!tracked) return;
    const item = el('div', { class: 'mui-tracker-item' }, [
      el('b', { text: tracked.name || tracked.title }),
    ]);
    for (const o of (tracked.objectives || []).slice(0, 2)) {
      item.appendChild(el('div', { class: 'mui-tracker-obj', text: `${o.label || o.text}: ${o.done}/${o.count ?? 1}` }));
    }
    this.trackerEl.appendChild(item);
  }

  notify(text: string, kind: ToastKind = 'info') {
    const toast = el('div', { class: 'mui-toast ' + kind, text });
    this.toastsEl.appendChild(toast);
    while (this.toastsEl.children.length > 3) this.toastsEl.firstElementChild?.remove();
    window.setTimeout(() => toast.remove(), 3200);
    this.announce(text);
  }

  announce(text: string, assertive = false) {
    this.liveEl.setAttribute('aria-live', assertive ? 'assertive' : 'polite');
    this.liveEl.textContent = text;
  }

  openPanel(id: PanelId, target = 0) {
    if (this.gameplayVisible) this.panels.open(id, target);
  }
  openSkillPicker(target = 0) { this.openPanel('skillpicker', target); }
  closePanel() { this.panels.close(); }
  togglePanel(id: PanelId) { if (this.panels.openId === id) this.panels.close(); else this.openPanel(id); }
  get panelOpen(): boolean { return this.panels.isOpen; }
  get controlsBlocked(): boolean {
    return this.panelOpen || this.dialogueEl.style.display !== 'none' || !this.rotateHintEl.hidden;
  }

  handleBack(): boolean {
    if (!this.rotateHintEl.hidden) {
      this.rotateHintEl.classList.add('dismissed');
      this.syncControlVisibility();
      return true;
    }
    if (this.dialogueEl.style.display !== 'none') { this.hideDialogue(); return true; }
    return this.panels.handleBack();
  }

  setDialogue(speaker: string, text: string, choices: { text: string; onPick?: () => void }[] = []) {
    this.resetTouches();
    this.dialogueNameEl.textContent = speaker;
    this.dialogueTextEl.textContent = text;
    clear(this.dialogueChoicesEl);
    for (const c of choices) {
      const b = el('button', { class: 'mui-btn', type: 'button', text: c.text });
      b.addEventListener('click', () => c.onPick?.());
      this.dialogueChoicesEl.appendChild(b);
    }
    this.dialogueEl.style.display = '';
    this.syncControlVisibility();
  }

  hideDialogue() {
    this.dialogueEl.style.display = 'none';
    clear(this.dialogueChoicesEl);
    this.syncControlVisibility();
  }

  private syncControlVisibility() {
    this.rotateHintEl.hidden = !this.gameplayVisible || !this.touchVisible || this.panelOpen ||
      this.dialogueEl.style.display !== 'none' || !window.matchMedia('(orientation: portrait)').matches ||
      this.rotateHintEl.classList.contains('dismissed');
    const active = this.gameplayVisible && !this.controlsBlocked;
    const visible = active && this.touchVisible;
    if (!active && !this.root.classList.contains('mui-overlay-open')) {
      this.resetTouches();
      this.input.clearPresses();
      if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    }
    this.root.classList.toggle('mui-hud-hidden', !this.gameplayVisible);
    this.root.classList.toggle('mui-overlay-open', !active);
    this.touchLayerEl.hidden = !visible;
    this.touchLayerEl.inert = !visible;
    this.touchLayerEl.setAttribute('aria-hidden', String(!visible));
    this.sprintBtn.disabled = !active;
    if (!active) {
      this.setSprintActive(false);
      this.input.takeLook();
    }
  }

  setGameplayVisible(visible: boolean) {
    this.gameplayVisible = visible;
    if (!visible) {
      this.resetTouches();
      this.panels.close();
      this.hideDialogue();
    }
    this.syncControlVisibility();
  }
  isGameplayVisible(): boolean { return this.gameplayVisible; }

  setTouchVisible(visible: boolean) {
    this.touchVisible = visible;
    document.body.classList.toggle('mui-touch-mode', visible);
    this.syncControlVisibility();
    this.joystick.setVisible(visible);
    this.unifiedPad.setVisible?.(visible);
  }
  isTouchMode(): boolean { return this.touchVisible; }

  toggleSprint(force?: boolean) { this.setSprintActive(typeof force === 'boolean' ? force : !this.sprintActive); }
  setSprintActive(active: boolean) {
    this.sprintActive = active;
    if (active) this.input.down.add('sprint'); else this.input.down.delete('sprint');
    this.sprintBtn.classList.toggle('pressed', active);
    this.sprintBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    this.sprintBtn.setAttribute('aria-label', active ? 'Dejar de correr' : 'Correr');
  }

  toggleLock() { const locked = !!this.adapter.toggleLock?.(); this.lockBtn.classList.toggle('pressed', locked); this.lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false'); this.root.classList.toggle('mui-lock', locked); }
  toggleCameraMode() { this.adapter.toggleCameraMode?.(); this.firstPerson = true; this.root.classList.add('mui-fp'); }

  /** Brief crosshair confirmation for a registered combat hit. */
  hitConfirm(critical = false) {
    this.reticleEl.classList.remove('mui-hit', 'mui-hit-crit', 'mui-hit-reduced');
    if (this.hitConfirmTimer !== undefined) window.clearTimeout(this.hitConfirmTimer);
    const reduced = !!(this.a11y.noMotion ?? this.a11y.reduceMotion);
    this.reticleEl.classList.add(reduced ? 'mui-hit-reduced' : critical ? 'mui-hit-crit' : 'mui-hit');
    this.hitConfirmTimer = window.setTimeout(() => {
      this.reticleEl.classList.remove('mui-hit', 'mui-hit-crit', 'mui-hit-reduced');
      this.hitConfirmTimer = undefined;
    }, 180);
  }

  setCameraSens(sens: number) { this.settings.cameraSens = sens; }
  setInversion(invert: boolean) { this.settings.inversion = invert; }
  setTouchSens(_sens: number) {}

  applySettings(s: Settings) {
    Object.assign(this.settings, s);
    this.root.style.setProperty('--mui-base-scale', String(s.uiScale || 1));
    this.root.style.setProperty('--mui-scale', String(s.uiScale || 1));
    this.root.classList.toggle('mui-lefty', !!s.leftHanded);
  }

  setA11y(patch: Partial<MobileA11y>) {
    Object.assign(this.a11y, patch);
    const big = !!(this.a11y.bigText ?? this.a11y.largeText);
    const noMotion = !!(this.a11y.noMotion ?? this.a11y.reduceMotion);
    this.root.classList.toggle('mui-hc', !!this.a11y.highContrast);
    this.root.classList.toggle('mui-big', big);
    this.root.classList.toggle('mui-nomotion', noMotion);
  }

  private toggleFullscreen() {
    const request = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
    request?.catch(() => this.notify('Pantalla completa no disponible', 'warn'));
  }

  destroy() {
    if (this.hitConfirmTimer !== undefined) window.clearTimeout(this.hitConfirmTimer);
    this.canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    window.removeEventListener('pointermove', this.onCanvasPointerMove);
    window.removeEventListener('pointerup', this.onCanvasPointerUp);
    window.removeEventListener('pointercancel', this.onCanvasPointerUp);
    window.removeEventListener('blur', this.resetTouches);
    document.removeEventListener('visibilitychange', this.resetTouches);
    this.unifiedPad.destroy();
    this.minimap.destroy();
    this.panels.destroy();
    this.root.remove();
    document.body.classList.remove('mui-touch-mode');
  }
}

export function createMobileUI(opts: MobileUIOptions): MobileUI { return new MobileUI(opts); }
export default MobileUI;
