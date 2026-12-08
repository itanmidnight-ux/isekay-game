// ============================================================================
//  ISEKAI — Paneles (hojas modales) de la interfaz móvil
//  Todos son accesibles: diálogo modal, foco atrapado, cierre con Escape,
//  textos visibles además de iconos y confirmaciones en dos pasos.
// ============================================================================

import { clear, el, fmtNum, rarityClass } from './dom';
import { RARITY } from '../../data/types';
import { SCHOOL_NAMES, elemIcon } from './types';
import { SKILLS, SCHOOLS } from '../../data/skills';

/** Formatea cobre a Oro/Plata/Cobre (100c = 1s, 100s = 1o). */
function fmtCoins(copper: number): string {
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

/** Obtiene el color de la escuela de una habilidad. */
function schoolColor(skillId: string): string {
  const sk = SKILLS.find(s => s.id === skillId);
  if (!sk) return '#a78bfa';
  const school = SCHOOLS.find(s => s.key === sk.school);
  return school?.color ?? '#a78bfa';
}
import type {
  MobileAdapter, MobileCatalog, MobileCharacterView, MobileItemView, MobileMapView,
  MobileQuestView, MobileRecipeView, MobileSkillSlot, MobileA11y, PanelId, Settings, ToastKind,
} from './types';

export interface PanelContext {
  adapter: MobileAdapter;
  catalog: MobileCatalog;
  settings: Settings;
  a11y: MobileA11y;
  notify(text: string, kind?: ToastKind): void;
  applySettings(s: Settings): void;
  setA11y(patch: Partial<MobileA11y>): void;
  openSkillPicker(target: number): void;
  onVisibilityChange(): void;
}

export interface SheetOptions {
  id: string;
  title: string;
  showClose?: boolean;
  onClose?: () => void;
}

/** Hoja modal accesible. */
export class Sheet {
  root: HTMLDivElement;
  sheetEl: HTMLDivElement;
  head: HTMLDivElement;
  body: HTMLDivElement;
  titleEl: HTMLHeadingElement;
  id: string;
  onClose?: () => void;
  private lastFocus: HTMLElement | null = null;
  private opened = false;

  constructor(opts: SheetOptions) {
    this.id = opts.id;
    this.onClose = opts.onClose;
    const titleId = 'mui-title-' + opts.id;
    this.titleEl = el('h2', { id: titleId, text: opts.title });
    this.head = el('div', { class: 'mui-sheet-head' }, [this.titleEl]);
    if (opts.showClose !== false) {
      const close = el('button', {
        class: 'mui-icon-btn', type: 'button', text: '✕',
        aria: { label: 'Cerrar ' + opts.title },
      });
      close.addEventListener('click', () => this.close());
      this.head.appendChild(close);
    }
    this.body = el('div', { class: 'mui-sheet-body' });
    this.sheetEl = el('div', {
      class: 'mui-sheet',
      role: 'dialog',
      attrs: { 'aria-modal': 'true', 'aria-labelledby': titleId },
      tabIndex: -1,
    }, [this.head, this.body]);
    this.root = el('div', { class: 'mui-scrim', style: { display: 'none' } }, [this.sheetEl]);
    this.root.addEventListener('pointerdown', (ev) => {
      if (ev.target === this.root) this.close();
    });
    this.root.addEventListener('keydown', this.onKeyDown);
  }

  private onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); this.close(); return; }
    if (ev.key !== 'Tab') return;
    const items = this.focusables();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement;
    if (ev.shiftKey && (active === first || !this.sheetEl.contains(active))) {
      ev.preventDefault(); last.focus();
    } else if (!ev.shiftKey && active === last) {
      ev.preventDefault(); first.focus();
    }
  };

  private focusables(): HTMLElement[] {
    const list = Array.from(this.sheetEl.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ));
    return list.filter((n) => !n.hasAttribute('disabled') && n.getAttribute('aria-disabled') !== 'true');
  }

  setTitle(t: string) { this.titleEl.textContent = t; }

  setBody(node: Node) {
    // Conserva el foco si el elemento enfocado sigue existiendo tras el refresco.
    const active = document.activeElement as HTMLElement | null;
    const focusKey = active && this.sheetEl.contains(active)
      ? (active.getAttribute('aria-label') || active.textContent || '')
      : '';
    clear(this.body);
    this.body.appendChild(node);
    if (focusKey) {
      const candidates = Array.from(this.body.querySelectorAll<HTMLElement>('button, [tabindex]'));
      const match = candidates.find((n) => (n.getAttribute('aria-label') || n.textContent || '') === focusKey);
      if (match) { try { match.focus(); } catch { /* ignore */ } }
    }
  }

  open() {
    if (this.opened) return;
    this.opened = true;
    this.lastFocus = document.activeElement as HTMLElement;
    this.root.style.display = '';
    const f = this.focusables();
    (f[0] || this.sheetEl).focus();
  }

  close() {
    if (!this.opened) return;
    this.opened = false;
    this.root.style.display = 'none';
    clear(this.body);
    if (this.lastFocus && document.contains(this.lastFocus)) {
      try { this.lastFocus.focus(); } catch { /* ignore */ }
    }
    this.lastFocus = null;
    if (this.onClose) this.onClose();
  }

  get isOpen() { return this.opened; }

  destroy() { this.root.remove(); }
}

// ---------------------------------------------------------------------------

function card(icon: string, title: string, sub: string, actions: HTMLElement[] = [], extraClass = '') {
  const main = el('div', { class: 'mui-card-main' }, [
    el('div', { class: 'mui-card-title', text: title }),
    sub ? el('div', { class: 'mui-card-sub', text: sub }) : null,
  ]);
  const node = el('div', { class: 'mui-card ' + extraClass }, [
    el('div', { class: 'mui-card-icon', text: icon, attrs: { 'aria-hidden': 'true' } }),
    main,
  ]);
  if (actions.length) {
    const wrap = el('div', { class: 'mui-card-actions' }, actions);
    node.appendChild(wrap);
  }
  return node;
}

function btn(label: string, cls = '', onClick?: () => void) {
  const b = el('button', { class: 'mui-btn ' + cls, type: 'button', text: label });
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

function emptyState(text: string) {
  return el('div', { class: 'mui-empty', text });
}

/** Confirmación en dos pasos dentro del propio panel. */
function confirmRow(host: HTMLElement, message: string, onYes: () => void) {
  const row = el('div', { class: 'mui-confirm' }, [
    el('span', { text: message, style: { flex: '1' } }),
    btn('Sí', 'danger', () => { onYes(); }),
    btn('No', 'ghost', () => host.remove()),
  ]);
  host.appendChild(row);
  const yes = row.querySelectorAll('button')[0] as HTMLElement;
  if (yes) yes.focus();
}

export class Panels {
  sheets = new Map<PanelId, Sheet>();
  private ctx: PanelContext;
  private current: PanelId | null = null;
  private skillPickerTarget = 0;
  private mapZoom = 1;
  private mapFocus: { x: number; z: number } | null = null;

  constructor(ctx: PanelContext) {
    this.ctx = ctx;
    for (const id of ['inventory', 'character', 'skills', 'quests', 'map', 'craft', 'settings', 'pause', 'help', 'skillpicker', 'shop', 'guild', 'reputation'] as PanelId[]) {
      const sheet = new Sheet({
        id,
        title: this.titleFor(id),
        onClose: () => {
          if (this.current !== id) return;
          this.current = null;
          this.ctx.onVisibilityChange();
        },
      });
      this.sheets.set(id, sheet);
    }
  }

  private titleFor(id: PanelId): string {
    switch (id) {
      case 'inventory': return 'Inventario';
      case 'character': return 'Manual del personaje';
      case 'skills': return 'Habilidades';
      case 'quests': return 'Misiones';
      case 'map': return 'Mapa';
      case 'craft': return 'Taller';
      case 'settings': return 'Ajustes';
      case 'pause': return 'Menú';
      case 'help': return 'Cómo jugar en móvil';
      case 'skillpicker': return 'Elegir habilidad';
      case 'shop': return 'Tienda';
      case 'guild': return 'Gremio de Aventureros';
      case 'reputation': return 'Reputación';
      default: return 'Panel';
    }
  }

  get openId(): PanelId | null { return this.current; }
  get isOpen() { return this.current !== null; }

  open(id: PanelId, target = 0) {
    if (id === 'skillpicker') this.skillPickerTarget = Math.max(0, target);
    const sheet = this.sheets.get(id);
    if (!sheet) return;
    const previous = this.current;
    this.current = id;
    if (previous && previous !== id) this.sheets.get(previous)?.close();
    this.ctx.onVisibilityChange();
    sheet.setTitle(this.titleFor(id));
    sheet.setBody(this.render(id));
    sheet.open();
  }

  close() {
    const sheet = this.current ? this.sheets.get(this.current) : null;
    if (sheet) sheet.close();
    this.current = null;
  }

  /** Devuelve true si había un panel abierto (para el botón "atrás"). */
  handleBack(): boolean {
    if (!this.current) return false;
    this.close();
    return true;
  }

  /** Reconstruye el contenido del panel abierto. */
  refresh() {
    if (!this.current) return;
    const sheet = this.sheets.get(this.current);
    if (!sheet || !sheet.isOpen) return;
    sheet.setBody(this.render(this.current));
  }

  // -------------------------------------------------------------------------

  private render(id: PanelId): HTMLElement {
    switch (id) {
      case 'inventory': return this.renderInventory();
      case 'character': return this.renderCharacter();
      case 'skills': return this.renderSkills();
      case 'quests': return this.renderQuests();
      case 'map': return this.renderMap();
      case 'craft': return this.renderCraft();
      case 'settings': return this.renderSettings();
      case 'pause': return this.renderPause();
      case 'help': return this.renderHelp();
      case 'skillpicker': return this.renderSkillPicker();
      case 'shop': return this.renderShop();
      case 'guild': return this.renderGuild();
      case 'reputation': return this.renderReputation();
      default: return emptyState('Panel no disponible.');
    }
  }

  // --- Inventario ----------------------------------------------------------
  private renderInventory(): HTMLElement {
    const items = this.ctx.adapter.inventory?.() || [];
    const wrap = el('div');
    if (!items.length) return emptyState('No llevas nada todavía.');

    const list = el('div', { class: 'mui-list' });
    for (const it of items) list.appendChild(this.itemCard(it));
    wrap.appendChild(list);
    return wrap;
  }

  private itemCard(it: MobileItemView): HTMLElement {
    const subParts: string[] = [];
    if (it.rarity) subParts.push(RARITY[it.rarity]?.name || it.rarity);
    if (it.level) subParts.push('Niv. ' + it.level);
    if (it.equipped) subParts.push('equipado');
    const node = card(it.icon || '📦', it.name, subParts.join(' · '), [], rarityClass(it.rarity));

    const actions: HTMLElement[] = [];
    const canUse = it.kind === 'potion' || it.kind === 'food' || !!it.effect;
    if (canUse && this.ctx.adapter.useItem) {
      actions.push(btn('Usar', 'primary', () => this.ctx.adapter.useItem!(it.id)));
    }
    if (it.slot && this.ctx.adapter.equip) {
      actions.push(btn(it.equipped ? 'Quitar' : 'Equipar', '', () => {
        if (it.equipped) this.ctx.adapter.unequip?.(it.slot!);
        else this.ctx.adapter.equip!(it.id);
        this.refresh();
      }));
    }
    if (this.ctx.adapter.dropItem) {
      const drop = btn('Desechar', 'danger');
      drop.addEventListener('click', () => {
        const host = el('div');
        const actions2 = node.querySelector('.mui-card-actions');
        if (actions2) actions2.replaceWith(host);
        confirmRow(host, '¿Desechar ' + it.name + '?', () => {
          this.ctx.adapter.dropItem!(it.id);
          this.ctx.notify(it.name + ' desechado', 'warn');
          this.refresh();
        });
      });
      actions.push(drop);
    }
    const act = node.querySelector('.mui-card-actions') as HTMLElement | null;
    if (act) {
      for (const a of actions) act.appendChild(a);
    } else if (actions.length) {
      node.appendChild(el('div', { class: 'mui-card-actions' }, actions));
    }
    const qty = el('div', { class: 'mui-qty', text: '×' + it.qty, attrs: { 'aria-label': it.qty + ' unidades' } });
    node.appendChild(qty);
    if (it.desc) node.setAttribute('title', it.desc);
    return node;
  }

  // --- Personaje -----------------------------------------------------------
  private renderCharacter(): HTMLElement {
    const ch: MobileCharacterView = this.ctx.adapter.character?.() || {};
    const wrap = el('div');

    wrap.appendChild(el('div', { class: 'mui-manual-banner' }, [
      el('span', { class: 'mui-manual-seal', text: '✦', attrs: { 'aria-hidden': 'true' } }),
      el('div', {}, [
        el('div', { class: 'mui-card-title', text: 'Registro de reencarnación' }),
        el('div', { class: 'mui-card-sub', text: 'Datos, progreso y equipo del héroe' }),
      ]),
    ]));

    const head = el('div', { class: 'mui-card' }, [
      el('div', { class: 'mui-card-icon', text: '🧝', attrs: { 'aria-hidden': 'true' } }),
      el('div', { class: 'mui-card-main' }, [
        el('div', { class: 'mui-card-title', text: ch.name || 'Aventurero' }),
        el('div', {
          class: 'mui-card-sub',
          text: [ch.affinity ? 'Afinidad: ' + ch.affinity : '', ch.difficulty ? 'Dificultad: ' + ch.difficulty : '']
            .filter(Boolean).join(' · '),
        }),
      ]),
    ]);
    wrap.appendChild(head);

    if (ch.stats && ch.stats.length) {
      const grid = el('div', { class: 'mui-list' });
      for (const s of ch.stats) {
        const row = el('div', { class: 'mui-field' }, [
          el('label', { text: s.key.toUpperCase() + ' · ' + s.value }),
        ]);
        grid.appendChild(row);
      }
      wrap.appendChild(el('h3', { text: 'Atributos', style: { margin: '14px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      wrap.appendChild(grid);
    }

    if (ch.equipment && ch.equipment.length) {
      wrap.appendChild(el('h3', { text: 'Equipo', style: { margin: '14px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      const list = el('div', { class: 'mui-list' });
      for (const eq of ch.equipment) {
        list.appendChild(card(eq.icon || '🛡', eq.name, eq.slot));
      }
      wrap.appendChild(list);
    }

    if (ch.freePoints || ch.skillPoints) {
      const info = el('div', { class: 'mui-card' }, [
        el('div', { class: 'mui-card-main' }, [
          el('div', { class: 'mui-card-title', text: 'Puntos disponibles' }),
          el('div', { class: 'mui-card-sub', text: (ch.freePoints || 0) + ' de atributo · ' + (ch.skillPoints || 0) + ' de habilidad' }),
        ]),
      ]);
      wrap.appendChild(info);
    }
    wrap.appendChild(el('h3', { text: 'Lectura rápida', style: { margin: '16px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
    wrap.appendChild(el('div', { class: 'mui-manual-note', text: 'Usa el joystick para moverte, arrastra una zona libre para mirar y abre el menú para revisar habilidades, mapa, misiones y ajustes. Las habilidades mejoran al usarlas y los enemigos cambian según la región.' }));
    return wrap;
  }

  // --- Habilidades ---------------------------------------------------------
  private renderSkills(): HTMLElement {
    const learned = this.ctx.adapter.learnedSkills?.() || this.ctx.adapter.skills?.() || [];
    const wrap = el('div');
    if (!learned.length) return emptyState('Aún no has aprendido habilidades.');

    // Agrupar por escuela
    const bySchool = new Map<string, typeof learned>();
    for (const s of learned) {
      const def = SKILLS.find(sk => sk.id === s.id);
      const school = def?.school ?? 'unknown';
      if (!bySchool.has(school)) bySchool.set(school, []);
      bySchool.get(school)!.push(s);
    }

    for (const [school, skills] of bySchool) {
      const schoolDef = SCHOOL_NAMES[school] ?? school;
      const firstSkill = SKILLS.find(sk => sk.school === school);
      const schoolCol = firstSkill ? schoolColor(firstSkill.id) : '#a78bfa';
      wrap.appendChild(el('h3', {
        text: schoolDef, style: { margin: '14px 0 6px', color: schoolCol, fontSize: '0.95em' }
      }));
      const list = el('div', { class: 'mui-list' });
      for (const s of skills) {
        const def = SKILLS.find(sk => sk.id === s.id);
        const elem = def ? elemIcon(def.element) : '✦';
        const actions: HTMLElement[] = [];
        if (this.ctx.adapter.learnSkill) {
          const up = btn(s.rank ? 'Subir rango' : 'Aprender', 'primary', () => {
            this.ctx.adapter.learnSkill!(s.id);
            this.ctx.notify('Habilidad ' + s.name + ' mejorada', 'good');
            this.refresh();
          });
          actions.push(up);
        }

        const masteryParts: string[] = [];
        if (s.rank !== undefined) masteryParts.push('Rango ' + s.rank);
        if (s.masteryXp !== undefined && s.masteryXpNext !== undefined) {
          const pct = s.masteryXpNext > 0 ? Math.min(100, Math.floor((s.masteryXp / s.masteryXpNext) * 100)) : 0;
          masteryParts.push(`Maestría ${pct}% (${s.masteryXp}/${s.masteryXpNext})`);
        }
        if (s.powerMult && s.powerMult > 1) masteryParts.push(`Daño ×${s.powerMult.toFixed(2)}`);
        if (s.cdReduction && s.cdReduction > 0) masteryParts.push(`Enfriamiento -${(s.cdReduction * 100).toFixed(0)}%`);
        if (s.mana) masteryParts.unshift(`${s.mana} maná`);
        if (def) masteryParts.unshift(`${def.cooldown.toFixed(1)}s cd`, `${elem} ${def.element}`);

        const sub = masteryParts.join(' · ');
        const node = card(s.icon || '✦', s.name, sub, actions);
        list.appendChild(node);
      }
      wrap.appendChild(list);
    }
    return wrap;
  }

  // --- Misiones ------------------------------------------------------------
  private renderQuests(): HTMLElement {
    const quests = this.ctx.adapter.quests?.() || [];
    const wrap = el('div');
    if (!quests.length) return emptyState('No tienes misiones activas.');
    const active = quests.filter((q) => !q.completed);
    const done = quests.filter((q) => q.completed);

    if (active.length) {
      const list = el('div', { class: 'mui-list' });
      for (const q of active) list.appendChild(this.questCard(q));
      wrap.appendChild(list);
    }
    if (done.length) {
      wrap.appendChild(el('h3', { text: 'Completadas', style: { margin: '14px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      const list = el('div', { class: 'mui-list' });
      for (const q of done) list.appendChild(this.questCard(q));
      wrap.appendChild(list);
    }
    return wrap;
  }

  private questCard(q: MobileQuestView): HTMLElement {
    const objs = q.objectives.map((o) => o.label + ' (' + o.done + '/' + o.count + ')').join(' · ');
    const rew: string[] = [];
    if (q.rewards?.gold) rew.push(fmtNum(q.rewards.gold) + ' oro');
    if (q.rewards?.xp) rew.push(fmtNum(q.rewards.xp) + ' exp');
    const sub = [q.desc || '', objs, rew.join(' · ')].filter(Boolean).join(' — ');
    const actions: HTMLElement[] = [];
    if (this.ctx.adapter.trackQuest && !q.completed) {
      actions.push(btn(q.tracked ? 'Rastreada' : 'Rastrear', '', () => {
        this.ctx.adapter.trackQuest!(q.id);
        this.refresh();
      }));
    }
    if (this.ctx.adapter.abandonQuest && !q.completed) {
      const ab = btn('Abandonar', 'danger');
      ab.addEventListener('click', () => {
        const host = el('div');
        const act = node.querySelector('.mui-card-actions');
        if (act) act.replaceWith(host);
        confirmRow(host, '¿Abandonar "' + q.name + '"?', () => {
          this.ctx.adapter.abandonQuest!(q.id);
          this.refresh();
        });
      });
      actions.push(ab);
    }
    const node = card('📜', q.name, sub, actions);
    return node;
  }

  // --- Mapa ----------------------------------------------------------------
  private renderMap(): HTMLElement {
    const map: MobileMapView = this.ctx.adapter.map?.() || {};
    const wrap = el('div', { class: 'mui-map-wrap' });
    const canvas = el('canvas', { class: 'mui-map-canvas', width: 400, height: 400, attrs: { role: 'img', 'aria-label': 'Mapa del mundo con zoom y marcadores' } }) as HTMLCanvasElement;
    wrap.appendChild(canvas);

    // Controles de zoom y botones
    const controls = el('div', { class: 'mui-map-controls' });
    const zoomOut = el('button', { class: 'mui-map-zoom-btn', type: 'button', text: '−', aria: { label: 'Alejar' }, on: { click: () => this.adjustZoom(canvas, map, -0.25) } });
    const zoomIn = el('button', { class: 'mui-map-zoom-btn', type: 'button', text: '+', aria: { label: 'Acercar' }, on: { click: () => this.adjustZoom(canvas, map, 0.25) } });
    const zoomReset = el('button', { class: 'mui-map-zoom-btn', type: 'button', text: '⌂', aria: { label: 'Ver todo el mundo' }, on: { click: () => { this.mapZoom = 1; this.mapFocus = null; this.drawMap(canvas, map); } } });
    const zoomLabel = el('span', { class: 'mui-map-zoom-value', text: Math.round(this.mapZoom * 100) + '%' });
    controls.appendChild(zoomOut);
    controls.appendChild(zoomIn);
    controls.appendChild(zoomReset);
    controls.appendChild(el('button', { class: 'mui-map-zoom-btn', type: 'button', text: '◎', aria: { label: 'Centrar en jugador' }, on: { click: () => {
      const player = this.playerXY(map);
      if (player) { this.mapFocus = { x: player[0], z: player[1] }; this.mapZoom = 2; this.drawMap(canvas, map); }
    } } }));
    controls.appendChild(zoomLabel);
    wrap.appendChild(controls);

    // Leyenda
    const legend = el('div', { class: 'mui-map-legend' }, [
      this.createLegendItem('🏘', '#e8c37a', 'Pueblo'),
      this.createLegendItem('▲', '#c56bff', 'Mazmorra'),
      this.createLegendItem('◆', '#ff4d6d', 'Jefe/Boss'),
      this.createLegendItem('●', '#5ddc7a', 'Jugador')
    ]);
    wrap.appendChild(legend);

    // Lista de regiones
    const list = el('div', { class: 'mui-map-list' });
    const regions = map.regions || [];
    if (!regions.length) list.appendChild(emptyState('Sin regiones descubiertas.'));
    for (const r of regions) {
      const row = el('div', { class: 'mui-card' }, [
        el('div', { class: 'mui-card-main' }, [
          el('div', { class: 'mui-card-title', text: r.name }),
          el('div', {
            class: 'mui-card-sub',
            text: r.level ? 'Niv. ' + r.level[0] + '-' + r.level[1] : (r.discovered ? 'Descubierta' : 'Sin explorar'),
          }),
        ]),
      ]);
      list.appendChild(row);
    }
    wrap.appendChild(list);

    let drag: { id: number; x: number; y: number; moved: boolean } | undefined;
    canvas.addEventListener('pointerdown', event => {
      if (drag) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag = { id: drag.id, x: event.clientX, y: event.clientY, moved: true };
      const rect = canvas.getBoundingClientRect();
      const { scale, offX, offZ } = this.mapTransform(canvas, map);
      this.mapFocus = {
        x: (canvas.width / 2 - offX - dx * canvas.width / rect.width) / scale,
        z: (canvas.height / 2 - offZ - dy * canvas.height / rect.height) / scale,
      };
      this.drawMap(canvas, map);
    });
    canvas.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved) {
        const rect = canvas.getBoundingClientRect();
        this.handleMapClick(canvas, map, (event.clientX - rect.left) * canvas.width / rect.width,
          (event.clientY - rect.top) * canvas.height / rect.height);
      }
      drag = undefined;
    });
    canvas.addEventListener('lostpointercapture', event => { if (drag?.id === event.pointerId) drag = undefined; });

    requestAnimationFrame(() => this.drawMap(canvas, map));
    return wrap;
  }

  private createLegendItem(symbol: string, color: string, label: string): HTMLElement {
    return el('div', { class: 'mui-map-legend-item' }, [
      el('span', { class: 'mui-map-legend-symbol', text: symbol, style: { color } }),
      el('span', { text: label }),
    ]);
  }

  private adjustZoom(canvas: HTMLCanvasElement, map: MobileMapView, delta: number) {
    this.mapZoom = Math.max(0.5, Math.min(8, this.mapZoom + delta));
    this.drawMap(canvas, map);
  }

  private mapTransform(canvas: HTMLCanvasElement, map: MobileMapView) {
    const { width: w, height: h } = canvas;
    const { minX = -1500, maxX = 1500, minZ = -1500, maxZ = 1500 } = map.terrain ?? {};
    const scale = Math.min((w - 48) / (maxX - minX), (h - 48) / (maxZ - minZ)) * this.mapZoom;
    const focusX = this.mapFocus?.x ?? (minX + maxX) / 2;
    const focusZ = this.mapFocus?.z ?? (minZ + maxZ) / 2;
    return { scale, offX: w / 2 - focusX * scale, offZ: h / 2 - focusZ * scale };
  }

  private handleMapClick(canvas: HTMLCanvasElement, map: MobileMapView, clickX: number, clickY: number) {
    const { scale, offX, offZ } = this.mapTransform(canvas, map);
    this.mapFocus = { x: (clickX - offX) / scale, z: (clickY - offZ) / scale };
    this.drawMap(canvas, map);
  }

  private drawMap(canvas: HTMLCanvasElement, map: MobileMapView) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height, pad = 24;
    ctx.fillStyle = '#132328';
    ctx.fillRect(0, 0, w, h);
    const { scale, offX, offZ } = this.mapTransform(canvas, map);
    const px = (x: number) => x * scale + offX;
    const pz = (z: number) => z * scale + offZ;
    const terrain = map.terrain;
    if (terrain) {
      ctx.drawImage(terrain.image, px(terrain.minX), pz(terrain.minZ),
        (terrain.maxX - terrain.minX) * scale, (terrain.maxZ - terrain.minZ) * scale);
      ctx.strokeStyle = '#e5c998';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const { a, b } of terrain.roads) {
        ctx.moveTo(px(a.x), pz(a.y));
        ctx.lineTo(px(b.x), pz(b.y));
      }
      ctx.stroke();
    }
    const pois = map.pois ?? [];
    const player = this.playerXY(map);
    ctx.strokeStyle = 'rgba(214,186,128,0.18)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gx = pad + (w - pad * 2) * (i / 4);
      const gz = pad + (h - pad * 2) * (i / 4);
      ctx.beginPath(); ctx.moveTo(gx, pad); ctx.lineTo(gx, h - pad); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad, gz); ctx.lineTo(w - pad, gz); ctx.stroke();
    }

    const labelBoxes: { x: number; y: number; half: number }[] = [];
    const priority = (kind: string) => kind === 'town' ? 0 : kind === 'dungeon' ? 1 : kind === 'boss' ? 2 : 3;
    ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
    for (const p of [...pois].sort((a, b) => priority(a.kind ?? '') - priority(b.kind ?? ''))) {
      const x = px(p.x), y = pz(p.z);
      if (x < 5 || x > w - 5 || y < 5 || y > h - 5) continue;
      ctx.fillStyle = p.kind === 'town' ? '#f3cd84' : p.kind === 'dungeon' ? '#c78dff' : p.kind === 'boss' ? '#ff6782' : '#98cffa';
      ctx.beginPath();
      if (p.kind === 'dungeon') {
        ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y + 3); ctx.lineTo(x - 4, y + 3);
      } else if (p.kind === 'boss') {
        ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y);
      } else ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
      const half = ctx.measureText(p.name).width / 2 + 3;
      if (x - half < 0 || x + half > w || y < 15 || labelBoxes.some(label =>
        Math.abs(label.y - y) < 12 && Math.abs(label.x - x) < label.half + half)) continue;
      labelBoxes.push({ x, y, half });
      ctx.strokeStyle = '#132328'; ctx.lineWidth = 2.5;
      ctx.strokeText(p.name, x, y - 7);
      ctx.fillStyle = '#f9ead5';
      ctx.fillText(p.name, x, y - 7);
    }

    const zoomValue = canvas.parentElement?.querySelector('.mui-map-zoom-value');
    if (zoomValue) zoomValue.textContent = Math.round(this.mapZoom * 100) + '%';
    const bar = Math.max(20, Math.round(80 / scale / 100) * 100);
    const barX = 18, barY = h - 18;
    ctx.fillStyle = '#fff0d7'; ctx.font = '10px sans-serif'; ctx.textAlign = 'left';
    ctx.fillRect(barX, barY, bar * scale, 2);
    ctx.fillText(bar >= 1000 ? `${bar / 1000} km` : `${bar} m`, barX, barY - 4);
    ctx.textAlign = 'center'; ctx.fillText('N', w - 18, 20);
    if (player) {
      ctx.fillStyle = '#5ddc7a';
      ctx.beginPath();
      ctx.arc(px(player[0]), pz(player[1]), 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private playerXY(map: MobileMapView): [number, number] | undefined {
    if (!map.player) return undefined;
    return Array.isArray(map.player) ? map.player : [map.player.x, map.player.z];
  }

  // --- Taller --------------------------------------------------------------
  private renderCraft(): HTMLElement {
    const recipes: MobileRecipeView[] = this.ctx.adapter.recipes?.() || [];
    const wrap = el('div');
    const weapon = this.ctx.adapter.weaponCondition?.();
    if (weapon) {
      const actions: HTMLElement[] = [];
      if (this.ctx.adapter.repairWeapon && weapon.condition < 100) {
        const button = btn(weapon.canRepair ? `Reparar · ${weapon.repairCost} monedas` : 'Reparar en la forja',
          weapon.canRepair ? 'primary' : '', () => {
            if (!weapon.canRepair) return;
            this.ctx.adapter.repairWeapon?.();
            this.refresh();
          });
        if (!weapon.canRepair) { button.setAttribute('aria-disabled', 'true'); button.setAttribute('disabled', ''); }
        actions.push(button);
      }
      wrap.appendChild(card('⚒', `${weapon.name} · ${Math.floor(weapon.condition)}%`,
        weapon.condition > 0 ? `Estado del arma · Reparación: ${weapon.repairCost} monedas` : `Rota · Daño reducido · Reparación: ${weapon.repairCost} monedas`, actions));
    }
    const orders = this.ctx.adapter.forgeOrders?.().filter(order => order.status !== 'claimed') ?? [];
    if (orders.length) {
      wrap.appendChild(el('h3', { text: 'Encargos del taller', style: { color: '#e8c37a', fontSize: '0.95em' } }));
      const orderList = el('div', { class: 'mui-list' });
      for (const order of orders) {
        const ready = order.status === 'ready';
        const state = ready ? 'Listo para recoger' : `En trabajo · ${order.hoursRemaining} h`;
        const actions = this.ctx.adapter.claimForgeOrder && ready
          ? [btn(order.canClaim ? 'Recoger' : 'Volver al taller', 'primary', () => {
            if (!order.canClaim) return;
            this.ctx.adapter.claimForgeOrder!(order.id);
            this.refresh();
          })]
          : [];
        if (actions.length && !order.canClaim) actions[0].setAttribute('aria-disabled', 'true');
        orderList.appendChild(card('⚒', `${order.itemName} ×${order.quantity}`, state, actions));
      }
      wrap.appendChild(orderList);
    }
    if (!recipes.length) return emptyState('No conoces ninguna receta todavía.');
    const list = el('div', { class: 'mui-list' });
    for (const r of recipes) {
      const mats = r.mats.map((m) => m.name + ' ' + m.have + '/' + m.qty).join(' · ');
      const can = !!r.canCraft && r.mats.every((m) => m.have >= m.qty);
      const actions: HTMLElement[] = [];
      if (this.ctx.adapter.craft) {
        const label = r.stationReady
          ? `Encargar · ${r.laborCost ?? 0} monedas · ${r.workHours ?? 1} h`
          : `Requiere estación: ${r.stationName ?? r.station ?? 'taller'}`;
        const c = btn(label, can ? 'primary' : '', () => {
          this.ctx.adapter.craft!(r.id);
          this.refresh();
        });
        if (!can) { c.setAttribute('aria-disabled', 'true'); c.setAttribute('disabled', ''); }
        actions.push(c);
      }
      list.appendChild(card(r.result?.icon || '🛠', `${r.result?.name ?? r.name} ×${r.result?.qty ?? r.outputCount}`, `${mats} · Mano de obra: ${r.laborCost ?? 0} monedas`, actions));
    }
    wrap.appendChild(list);
    return wrap;
  }

  // --- Ajustes -------------------------------------------------------------
  private renderSettings(): HTMLElement {
    const s = this.ctx.settings;
    const wrap = el('div');
    const list = el('div');

    const switchRow = (label: string, value: boolean, onChange: (v: boolean) => void) => {
      const sw = el('button', {
        class: 'mui-switch', type: 'button',
        role: 'switch',
        aria: { checked: value ? 'true' : 'false', label },
      });
      sw.addEventListener('click', () => {
        const next = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', next ? 'true' : 'false');
        onChange(next);
      });
      return el('div', { class: 'mui-field' }, [el('label', { text: label, attrs: { for: '' } }), sw]);
    };

    const rangeRow = (label: string, value: number, min: number, max: number, step: number, fmt: (v: number) => string, onChange: (v: number) => void) => {
      const out = el('span', { class: 'mui-value', text: fmt(value) });
      const input = el('input', {
        type: 'range', min: String(min), max: String(max), step: String(step), value: String(value),
        aria: { label, valuenow: String(value) },
      }) as HTMLInputElement;
      input.addEventListener('input', () => {
        const v = parseFloat(input.value);
        out.textContent = fmt(v);
        input.setAttribute('aria-valuenow', String(v));
        onChange(v);
      });
      return el('div', { class: 'mui-field' }, [el('label', { text: label }), input, out]);
    };

    const selectRow = (label: string, value: string, options: string[], onChange: (v: string) => void) => {
      const sel = el('select', { aria: { label } }) as HTMLSelectElement;
      for (const o of options) {
        const opt = el('option', { value: o, text: o });
        if (o === value) opt.setAttribute('selected', '');
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => onChange(sel.value));
      return el('div', { class: 'mui-field' }, [el('label', { text: label }), sel]);
    };

    const set = (key: keyof Settings, value: any) => {
      (this.ctx.settings as any)[key] = value;
      this.ctx.applySettings(this.ctx.settings);
      this.ctx.adapter.setSetting?.(key, value);
    };

    list.appendChild(el('h3', { text: 'Juego', style: { margin: '4px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
    list.appendChild(selectRow('Calidad gráfica', s.quality, ['low', 'medium', 'high', 'ultra'], (v) => set('quality', v)));
    list.appendChild(rangeRow('Sensibilidad de cámara', s.cameraSens, 0.2, 3, 0.05, (v) => v.toFixed(2), (v) => set('cameraSens', v)));
    list.appendChild(switchRow('Invertir eje Y', s.inversion, (v) => set('inversion', v)));
    list.appendChild(rangeRow('Música', s.music, 0, 1, 0.05, (v) => Math.round(v * 100) + '%', (v) => set('music', v)));
    list.appendChild(rangeRow('Efectos de sonido', s.sfx, 0, 1, 0.05, (v) => Math.round(v * 100) + '%', (v) => set('sfx', v)));
    list.appendChild(switchRow('Mostrar números de daño', s.showDamage, (v) => set('showDamage', v)));
    list.appendChild(switchRow('Guardado automático', s.autoSave, (v) => set('autoSave', v)));
    list.appendChild(switchRow('Mostrar FPS', s.showFps, (v) => set('showFps', v)));
    list.appendChild(selectRow('Idioma', s.language, ['es', 'en'], (v) => set('language', v)));

    list.appendChild(el('h3', { text: 'Interfaz', style: { margin: '16px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
    list.appendChild(rangeRow('Escala de la interfaz', s.uiScale, 0.8, 1.6, 0.05, (v) => Math.round(v * 100) + '%', (v) => set('uiScale', v)));
    list.appendChild(rangeRow('Escala de render', s.renderScale, 0.5, 1, 0.05, (v) => Math.round(v * 100) + '%', (v) => set('renderScale', v)));
    list.appendChild(switchRow('Controles para zurdos', s.leftHanded, (v) => set('leftHanded', v)));

    list.appendChild(el('h3', { text: 'Accesibilidad', style: { margin: '16px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
    list.appendChild(switchRow('Alto contraste', this.ctx.a11y.highContrast, (v) => this.ctx.setA11y({ highContrast: v })));
    list.appendChild(switchRow('Texto grande', this.ctx.a11y.bigText, (v) => this.ctx.setA11y({ bigText: v })));
    list.appendChild(switchRow('Reducir animaciones', this.ctx.a11y.noMotion, (v) => this.ctx.setA11y({ noMotion: v })));

    const actions = el('div', { class: 'mui-card-actions', style: { marginTop: '14px' } }, [
      btn('Guardar', 'primary', () => { this.ctx.adapter.saveGame?.(); this.ctx.notify('Partida guardada', 'good'); }),
      btn('Cargar', '', () => { this.ctx.adapter.loadGame?.(); this.ctx.notify('Partida cargada', 'good'); }),
    ]);
    list.appendChild(actions);
    wrap.appendChild(list);
    return wrap;
  }

  // --- Menú ----------------------------------------------------------------
  private renderPause(): HTMLElement {
    const wrap = el('div');
    const list = el('div', { class: 'mui-list' });
    const entry = (label: string, icon: string, id: PanelId) => {
      const b = el('button', { class: 'mui-card', type: 'button', style: { width: '100%', textAlign: 'left' } }, [
        el('div', { class: 'mui-card-icon', text: icon, attrs: { 'aria-hidden': 'true' } }),
        el('div', { class: 'mui-card-main' }, [el('div', { class: 'mui-card-title', text: label })]),
      ]);
      b.addEventListener('click', () => this.open(id));
      return b;
    };
    list.appendChild(entry('Inventario', '🎒', 'inventory'));
    list.appendChild(entry('Manual del personaje', '📘', 'character'));
    list.appendChild(entry('Habilidades', '📖', 'skills'));
    list.appendChild(entry('Misiones', '📜', 'quests'));
    list.appendChild(entry('Mapa', '🗺', 'map'));
    list.appendChild(entry('Taller', '🛠', 'craft'));
    list.appendChild(entry('Gremio', '🛡', 'guild'));
    list.appendChild(entry('Reputación', '🏵', 'reputation'));
    list.appendChild(entry('Ajustes', '⚙', 'settings'));
    list.appendChild(entry('Ayuda', '❓', 'help'));
    wrap.appendChild(list);

    const row = el('div', { class: 'mui-card-actions', style: { marginTop: '14px' } }, [
      btn('Reanudar', 'primary', () => this.close()),
      btn('Guardar partida', '', () => { this.ctx.adapter.saveGame?.(); this.ctx.notify('Partida guardada', 'good'); }),
      btn('Cargar partida', '', () => { this.ctx.adapter.loadGame?.(); }),
      btn('Salir al título', 'danger', () => this.ctx.adapter.quitToMenu?.()),
    ]);
    wrap.appendChild(row);
    return wrap;
  }

  // --- Ayuda ---------------------------------------------------------------
  private renderHelp(): HTMLElement {
    const wrap = el('div', { class: 'mui-help' });
    const dl = el('dl');
    const pairs: [string, string][] = [
      ['Joystick izquierdo', 'Mueve a tu personaje. En teclado: flechas o WASD.'],
      ['Arrastrar la pantalla', 'Gira la cámara.'],
      ['⚔ Atacar', 'Ataque rápido. Mantén pulsado para repetir.'],
      ['💥 Fuerte', 'Ataque potente con más recuperación.'],
      ['💨 Esquivar', 'Desplazamiento rápido e invulnerable.'],
      ['🛡 Bloquear', 'Mantén pulsado para cubrirte.'],
      ['🏃 Correr', 'Interruptor junto al menú: activa o desactiva la carrera.'],
      ['✋ Usar', 'Interactúa con NPC y objetos cercanos.'],
      ['🧪 Poción', 'Usa una poción de la mochila.'],
      ['Ranuras 1-4', 'Lanza habilidades. Mantén pulsada para cambiar la habilidad.'],
      ['☰ Menú', 'Inventario, misiones, mapa, ajustes y guardado.'],
    ];
    for (const [k, v] of pairs) {
      dl.appendChild(el('dt', { text: k }));
      dl.appendChild(el('dd', { text: v }));
    }
    wrap.appendChild(dl);
    wrap.appendChild(el('p', {
      class: 'mui-card-sub',
      text: 'Consejo de accesibilidad: activa "Texto grande" y "Alto contraste" en Ajustes si juegas con poca luz.',
      style: { marginTop: '14px' },
    }));
    return wrap;
  }

  // --- Selector de habilidad (por fases: básicas primero, avanzadas después) ---
  private renderSkillPicker(): HTMLElement {
    const all = (this.ctx.adapter.allSkills?.() || this.ctx.adapter.learnedSkills?.() || []) as Array<{ id: string; name: string; icon: string; rank?: number }>;
    const wrap = el('div');
    if (!all.length) return emptyState('No hay habilidades disponibles.');

    // Fase actual (persistida en sessionStorage para sobrevivir a recargas)
    const phaseKey = 'skillPickerPhase_' + this.skillPickerTarget;
    const savedPhase = sessionStorage.getItem(phaseKey);
    const phase = savedPhase ? parseInt(savedPhase, 10) : 1; // 1 = básicas, 2 = avanzadas

    const isPhase1 = phase === 1;

    // Separar habilidades en básicas y avanzadas
    const basicSkills: typeof all = [];
    const advancedSkills: typeof all = [];
    for (const s of all) {
      const def = SKILLS.find(sk => sk.id === s.id);
      if (!def) { basicSkills.push(s); continue; }
      const isAdvanced = def.reqLevel > 10 || def.tags?.some(t => ['advanced', 'ultimate', 'powerful'].includes(t)) || false;
      if (isAdvanced) advancedSkills.push(s);
      else basicSkills.push(s);
    }

    const currentSkills = isPhase1 ? basicSkills : advancedSkills;
    const otherPhaseLabel = isPhase1 ? 'Ver avanzadas' : 'Ver básicas';

    wrap.appendChild(el('div', { class: 'mui-skill-picker-header' }, [
      el('p', {
        class: 'mui-card-sub',
        text: 'Elige la habilidad para la ranura ' + (this.skillPickerTarget + 1) + '.',
        style: { margin: '0 0 10px' },
      }),
      el('div', { class: 'mui-phase-toggle' }, [
        el('button', {
          class: 'mui-tab' + (isPhase1 ? ' active' : ''), type: 'button', text: '⭐ Básicas (' + basicSkills.length + ')',
          on: { click: () => { sessionStorage.setItem(phaseKey, '1'); this.refresh(); } }
        }),
        el('button', {
          class: 'mui-tab' + (!isPhase1 ? ' active' : ''), type: 'button', text: '⚡ Avanzadas (' + advancedSkills.length + ')',
          on: { click: () => { sessionStorage.setItem(phaseKey, '2'); this.refresh(); } }
        }),
      ]),
    ]));

    if (currentSkills.length === 0) {
      wrap.appendChild(emptyState(isPhase1 ? 'No hay habilidades básicas disponibles.' : 'No hay habilidades avanzadas disponibles.'));
      return wrap;
    }

    // Agrupar por escuela
    const bySchool = new Map<string, typeof currentSkills>();
    for (const s of currentSkills) {
      const def = SKILLS.find(sk => sk.id === s.id);
      const school = def?.school ?? 'unknown';
      if (!bySchool.has(school)) bySchool.set(school, []);
      bySchool.get(school)!.push(s);
    }

    for (const [school, skills] of bySchool) {
      const schoolDef = SCHOOL_NAMES[school] ?? school;
      const firstSkill = SKILLS.find(sk => sk.school === school);
      const schoolCol = firstSkill ? schoolColor(firstSkill.id) : '#a78bfa';
      wrap.appendChild(el('h3', {
        text: schoolDef, style: { margin: '14px 0 6px', color: schoolCol, fontSize: '0.95em' }
      }));
      const list = el('div', { class: 'mui-list' });
      for (const s of skills) {
        const def = SKILLS.find(sk => sk.id === s.id);
        const elem = def ? elemIcon(def.element) : '✦';
        const mana = def ? `${def.mana} maná · ${def.cooldown.toFixed(1)}s cd` : '';
        const actions = [btn('Asignar', 'primary', () => {
          if (this.ctx.adapter.assignSkill) {
            this.ctx.adapter.assignSkill(this.skillPickerTarget, s.id);
            this.ctx.notify(s.name + ' asignada a la ranura ' + (this.skillPickerTarget + 1), 'good');
          } else {
            this.ctx.notify('Asigna ' + s.name + ' a la ranura ' + (this.skillPickerTarget + 1), 'info');
          }
          this.ctx.openSkillPicker(-1);
        })];
        const sub = [mana, def ? `${elem} ${def.element}` : '', s.rank ? 'Rango ' + s.rank : 'Nueva'].filter(Boolean).join(' · ');
        list.appendChild(card(s.icon || '✦', s.name, sub, actions));
      }
      wrap.appendChild(list);
    }
    return wrap;
  }

  // --- Tienda ---------------------------------------------------------------
  private renderShop(): HTMLElement {
    const shop = this.ctx.adapter.shop?.();
    const wrap = el('div');
    if (!shop || (!shop.items.length && !shop.sellOnly)) {
      wrap.appendChild(emptyState('Este mercader no tiene nada a la venta ahora mismo.'));
      return wrap;
    }

    // Pestañas Comprar / Vender
    const tabs = el('div', { class: 'mui-tabs' });
    const tabBuy = el('button', { class: 'mui-tab', type: 'button', text: '🛒 Comprar', attrs: { role: 'tab', 'aria-selected': 'true' } });
    const tabSell = el('button', { class: 'mui-tab', type: 'button', text: '💰 Vender', attrs: { role: 'tab', 'aria-selected': 'false' } });
    tabs.appendChild(tabBuy);
    tabs.appendChild(tabSell);

    const content = el('div', { class: 'mui-sheet-body' });

    // Panel Comprar
    const buyPanel = el('div');
    buyPanel.appendChild(el('div', { class: 'mui-card', style: { marginBottom: '10px' } }, [
      el('div', { class: 'mui-card-icon', text: '🏪', attrs: { 'aria-hidden': 'true' } }),
      el('div', { class: 'mui-card-main' }, [
        el('div', { class: 'mui-card-title', text: shop.npcName }),
        el('div', { class: 'mui-card-sub', text: `Tu bolsa: ${fmtCoins(shop.gold ?? 0)} · Mercado: ${shop.marketType || 'general'}` }),
      ]),
    ]));
    const buyList = el('div', { class: 'mui-list' });
    for (const it of shop.items) {
      const sub: string[] = [];
      if (it.rarity) sub.push(RARITY[it.rarity as keyof typeof RARITY]?.name || it.rarity);
      if (it.level) sub.push('Niv. ' + it.level);
      if (it.stock !== undefined) sub.push('Stock: ' + it.stock);
      const affordable = (shop.gold ?? 0) >= it.price;
      const actions: HTMLElement[] = [];
      if (this.ctx.adapter.buyItem) {
        const buy = btn(fmtCoins(it.price), affordable ? 'primary' : '', () => {
          this.ctx.adapter.buyItem!(it.id);
          this.refresh();
        });
        if (!affordable) buy.setAttribute('aria-disabled', 'true');
        actions.push(buy);
      }
      buyList.appendChild(card(it.icon || '📦', it.name, sub.join(' · '), actions, rarityClass(it.rarity as any)));
    }
    buyPanel.appendChild(buyList);

    // Panel Vender
    const sellPanel = el('div');
    sellPanel.style.display = 'none';
    const inventory = this.ctx.adapter.inventory?.() || [];
    const sellable = inventory.filter((it: any) => it.price && it.price > 0);
    if (!sellable.length) {
      sellPanel.appendChild(emptyState('No tienes objetos vendibles en tu inventario.'));
    } else {
      sellPanel.appendChild(el('div', { class: 'mui-card', style: { marginBottom: '10px' } }, [
        el('div', { class: 'mui-card-icon', text: '💰', attrs: { 'aria-hidden': 'true' } }),
        el('div', { class: 'mui-card-main' }, [
          el('div', { class: 'mui-card-title', text: 'Vender objetos' }),
          el('div', { class: 'mui-card-sub', text: `Mercado: ${shop.marketType || 'general'} · Precios ajustados` }),
        ]),
      ]));
      const sellList = el('div', { class: 'mui-list' });
      for (const it of sellable) {
        const sub: string[] = [];
        if (it.rarity) sub.push(RARITY[it.rarity as keyof typeof RARITY]?.name || it.rarity);
        if (it.level) sub.push('Niv. ' + it.level);
        const sellPrice = shop.sellPrices?.[it.id] ?? Math.floor((it.price || 0) * 0.5);
        const actions: HTMLElement[] = [];
        if (this.ctx.adapter.sellItem) {
          const sell = btn(fmtCoins(sellPrice), 'primary', () => {
            this.ctx.adapter.sellItem!(it.id);
            this.refresh();
          });
          actions.push(sell);
        }
        sellList.appendChild(card(it.icon || '📦', it.name, sub.join(' · ') + ` · Vender por ${fmtCoins(sellPrice)}`, actions, rarityClass(it.rarity as any)));
      }
      sellPanel.appendChild(sellList);
    }

    tabBuy.addEventListener('click', () => {
      tabBuy.setAttribute('aria-selected', 'true');
      tabSell.setAttribute('aria-selected', 'false');
      buyPanel.style.display = '';
      sellPanel.style.display = 'none';
    });
    tabSell.addEventListener('click', () => {
      tabSell.setAttribute('aria-selected', 'true');
      tabBuy.setAttribute('aria-selected', 'false');
      sellPanel.style.display = '';
      buyPanel.style.display = 'none';
    });

    content.appendChild(buyPanel);
    content.appendChild(sellPanel);

    const sheetWrap = el('div');
    sheetWrap.appendChild(tabs);
    sheetWrap.appendChild(content);
    wrap.appendChild(sheetWrap);
    return wrap;
  }

  // --- Gremio ---------------------------------------------------------------
  private renderGuild(): HTMLElement {
    const g = this.ctx.adapter.guild?.();
    const wrap = el('div');
    if (!g || !g.registered) {
      wrap.appendChild(el('div', { class: 'mui-card', style: { marginBottom: '10px' } }, [
        el('div', { class: 'mui-card-icon', text: '🛡', attrs: { 'aria-hidden': 'true' } }),
        el('div', { class: 'mui-card-main' }, [
          el('div', { class: 'mui-card-title', text: 'Registro de aventurero' }),
          el('div', { class: 'mui-card-sub', text: g?.examReady
            ? 'Prueba aprobada. Indica el nombre que irá grabado en tu tarjeta.'
            : g?.examStarted
              ? 'Prueba en curso: derrota a un enemigo fuera de la ciudad y vuelve a recepción.'
              : 'La maestra del gremio comprobará tu valor. Inicia la prueba en recepción y derrota a un enemigo.' }),
        ]),
      ]));
      const cardName = el('input', {
        class: 'mui-input', type: 'text', value: g?.cardName ?? '',
        attrs: { maxlength: 24, placeholder: 'Nombre para la tarjeta', autocomplete: 'off' },
        aria: { label: 'Nombre para la tarjeta del gremio' },
      });
      wrap.appendChild(cardName);
      const guildSelect = el('select', { class: 'mui-input', aria: { label: 'Organización del registro' } }, [
        el('option', { value: 'aventureros', text: 'Gremio de Aventureros · Aldoria' }),
      ]);
      wrap.appendChild(guildSelect);
      if (g?.examReady) {
        wrap.appendChild(btn('Emitir tarjeta de rango F', 'primary', () => {
          this.ctx.adapter.joinGuild?.(guildSelect.value, cardName.value);
          this.refresh();
        }));
      } else if (!g?.examStarted) {
        wrap.appendChild(btn('Iniciar prueba de combate', 'primary', () => {
          this.ctx.adapter.startGuildExam?.();
          this.refresh();
        }));
      }
      return wrap;
    }
    wrap.appendChild(el('div', { class: 'mui-card', style: { marginBottom: '10px' } }, [
      el('div', { class: 'mui-card-icon', text: '🛡', attrs: { 'aria-hidden': 'true' } }),
      el('div', { class: 'mui-card-main' }, [
        el('div', { class: 'mui-card-title', text: g.name }),
      el('div', { class: 'mui-card-sub', text: `Tarjeta: ${g.cardName || g.name} · Rango: ${g.rank} · ${g.xp}/${g.xpNext} EXP` }),
      ]),
    ]));

    const bar = el('div', { class: 'mui-bar mui-bar-xp' }, [el('i')]);
    const fill = bar.querySelector('i') as HTMLElement;
    const pct = g.xpNext > 0 ? Math.min(100, (g.xp / g.xpNext) * 100) : 0;
    fill.style.width = pct + '%';
    wrap.appendChild(bar);

    if (g.contracts?.length) {
      wrap.appendChild(el('h3', { text: 'Tablón de contratos', style: { margin: '14px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      const list = el('div', { class: 'mui-list' });
      for (const c of g.contracts) {
        const actions: HTMLElement[] = [];
        if (!c.accepted && this.ctx.adapter.acceptGuildContract) {
          actions.push(btn('Aceptar', 'primary', () => { this.ctx.adapter.acceptGuildContract!(c.id); this.refresh(); }));
        }
        const progress = c.accepted ? ` · ${c.progress}/${c.count}` : '';
        list.appendChild(card(c.accepted ? '📜' : '🖋', c.title + progress, `${c.body} Recompensa: ${c.gold} 🪙 + ${c.xp} EXP.`, actions));
      }
      wrap.appendChild(list);
    }
    if (g.jobs?.length) {
      wrap.appendChild(el('h3', { text: `Oficios · ${g.jobPoints ?? 0} puntos`, style: { margin: '14px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      const list = el('div', { class: 'mui-list' });
      for (const job of g.jobs) list.appendChild(card('⚒', `${job.name} · ${job.rank}`, `${job.xp}/${job.next} EXP laboral`, []));
      wrap.appendChild(list);
    }

    if (g.members?.length) {
      wrap.appendChild(el('h3', { text: 'Compañeros', style: { margin: '14px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      const list = el('div', { class: 'mui-list' });
      for (const m of g.members) {
        list.appendChild(card('🧑‍🤝‍🧑', m.name, m.role + ' · Niv. ' + m.level, []));
      }
      wrap.appendChild(list);
    }

    if (g.perks?.length) {
      wrap.appendChild(el('h3', { text: 'Ventajas', style: { margin: '14px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      const list = el('div', { class: 'mui-list' });
      for (const p of g.perks) {
        const actions: HTMLElement[] = [];
        if (this.ctx.adapter.donateToGuild && !p.unlocked) {
          actions.push(btn('Desbloquear ' + fmtNum(p.cost) + ' 🪙', 'primary', () => {
            this.ctx.adapter.donateToGuild!(p.cost);
            this.refresh();
          }));
        }
        list.appendChild(card(p.unlocked ? '✅' : '🔒', p.name, p.desc, actions));
      }
      wrap.appendChild(list);
    }
    return wrap;
  }

  // --- Reputación -----------------------------------------------------------
  private renderReputation(): HTMLElement {
    const rep = this.ctx.adapter.reputation?.();
    const wrap = el('div');
    if (!rep) return emptyState('Sin datos de reputación.');
    if (rep.factions?.length) {
      wrap.appendChild(el('h3', { text: 'Facciones', style: { margin: '0 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      const list = el('div', { class: 'mui-list' });
      for (const f of rep.factions) {
        const row = el('div', { class: 'mui-card' }, [
          el('div', { class: 'mui-card-icon', text: '🏵', attrs: { 'aria-hidden': 'true' } }),
          el('div', { class: 'mui-card-main' }, [
            el('div', { class: 'mui-card-title', text: f.name }),
            el('div', { class: 'mui-card-sub', text: f.rank + ' · ' + f.rep }),
          ]),
        ]);
        list.appendChild(row);
      }
      wrap.appendChild(list);
    }
    if (rep.relations?.length) {
      wrap.appendChild(el('h3', { text: 'Relaciones', style: { margin: '14px 0 6px', color: '#e8c37a', fontSize: '0.95em' } }));
      const list = el('div', { class: 'mui-list' });
      for (const r of rep.relations) {
        list.appendChild(card('👤', r.name, (r.title ? r.title + ' · ' : '') + 'Afinidad ' + r.value, []));
      }
      wrap.appendChild(list);
    }
    if (!rep.factions?.length && !rep.relations?.length) {
      return emptyState('Todavía no has hablado con nadie.');
    }
    return wrap;
  }

  destroy() {
    for (const s of this.sheets.values()) s.destroy();
    this.sheets.clear();
  }
}
