import type { PlayerSave, ItemDef, SkillDef, QuestDef, NpcDef, Settings, Appearance, ElementKey, SaveSlot } from '../data/types';
import { SKILLS, SCHOOLS } from '../data/skills';
import { ITEMS, RECIPES } from '../data/items';
import { NPCS } from '../data/npcs';
import { QUESTS } from '../data/quests';
import { REGIONS, POIS } from '../data/regions';
import { RARITY, STAT_LABELS, ELEMENTS } from '../data/types';
import {
  TALENTS, PASSIVES, BLESSINGS, BASIC_SKILL_POINTS, ADVANCED_SKILL_POINTS,
  BASIC_SKILL_POOL, ADVANCED_SKILL_POOL, creatorPointsLeft, skillPool,
} from './Creator';
import { xpNeeded, maxHp, maxMp } from './Player';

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

/** Traduce escuela a nombre legible. */
const SCHOOL_NAMES: Record<string, string> = {
  swordsman: 'Espadachín', knight: 'Caballero', assassin: 'Asesino',
  archer: 'Arquero', arcane_archer: 'Arquero Arcano',
  mage: 'Mago Arcano', summoner: 'Invocador', necromancer: 'Nigromante',
  healer: 'Sanador', priest: 'Sacerdote',
  berserker: 'Berserker', beastmaster: 'Maestro de Bestias',
  alchemist: 'Alquimista', blacksmith: 'Herrero', enchanter: 'Encantador',
  thief: 'Ladrón', monk: 'Monje', spellblade: 'Hechicero de Combate',
};

/** Icono de elemento compacto. */
function elemIcon(e: ElementKey): string {
  const icons: Record<ElementKey, string> = {
    physical: '⚔', fire: '🔥', water: '💧', ice: '❄', wind: '🌪',
    earth: '⛰', lightning: '⚡', light: '✦', dark: '☾',
    space: '◈', time: '⧗', gravity: '◎', nature: '🌿', spirit: '✧',
  };
  return icons[e] ?? '✦';
}

export interface UIState {
  player: PlayerSave;
  settings: Settings;
  hasResume?: boolean;
  screen: 'title' | 'intro' | 'reincarnation' | 'creator' | 'game' | 'loading';
  creator: {
    name: string; appearance: Appearance; affinity: ElementKey; difficulty: PlayerSave['difficulty'];
    skills: string[]; talents: string[]; passives: string[]; blessings: string[]; sealedGift?: boolean;
  };
  activeQuest: string;
  trackedQuest?: string;
  message?: { text: string; kind?: 'info' | 'good' | 'bad' };
}

export interface UICallbacks {
  newGame(state: UIState['creator']): void;
  loadGame(slot?: number): void;
  saveGame(slot?: number): void;
  listSaveSlots(): Promise<SaveSlot[]>;
  quit(): void;
  learnSkill(id: string): void;
  assignStat(stat: string, amount: number): void;
  equip(id: string): void;
  useItem(id: string): void;
  craft(id: string): void;
  acceptQuest(id: string): void;
  talkNpc(id: string): void;
  trackQuest(id: string): void;
  startGame(): void;
  setSetting(key: string, value: any): void;
  quickSkill(slot: number): void;
}

const SPECIALIZATION_NAMES: Record<string, string> = {
  swordsman: 'Espadachín',
  knight: 'Caballero',
  assassin: 'Ladrón',
  thief: 'Ladrón',
  archer: 'Arquero',
  arcane_archer: 'Arquero Arcano',
  mage: 'Mago Arcano',
  summoner: 'Invocador',
  necromancer: 'Nigromante',
  healer: 'Sanador',
  priest: 'Hechicero Divino',
  berserker: 'Berserker',
  beastmaster: 'Maestro de Bestias',
  alchemist: 'Alquimista',
  blacksmith: 'Herrero',
  enchanter: 'Encantador',
  monk: 'Monje',
  spellblade: 'Hechicero de Combate',
};

const DIFFICULTY_NAMES: Record<PlayerSave['difficulty'], string> = {
  story: 'Historia',
  normal: 'Normal',
  hard: 'Difícil',
  nightmare: 'Pesadilla',
};

const HAIR_STYLE_NAMES = ['Corto frontal', 'Cola larga', 'Colas gemelas', 'Bob redondeado', 'Peinado puntiagudo'];

export class GameUI {
  root: HTMLElement;
  private state: UIState;
  private cb: UICallbacks;
  private dialog: HTMLDivElement;
  private toastTimer = 0;
  private loadingTimer: number | null = null;
  private titleTab: 'none' | 'settings' | 'help' = 'none';

  constructor(root: HTMLElement, state: UIState, cb: UICallbacks) {
    this.root = root;
    this.state = state;
    this.cb = cb;
    root.innerHTML = '';
    root.classList.add('rpg-ui-root');
    this.dialog = document.createElement('div');
    this.dialog.className = 'rpg-screen';
    root.appendChild(this.dialog);
  }

  setState(state: UIState) { this.state = state; }

  toast(text: string, kind: 'info' | 'good' | 'bad' = 'info') {
    let el = document.getElementById('game-toast') as HTMLDivElement | null;
    if (!el) {
      el = document.createElement('div');
      el.id = 'game-toast';
      el.style.cssText = 'position:fixed;left:50%;top:14%;transform:translateX(-50%);z-index:99;pointer-events:none;padding:10px 18px;border-radius:12px;background:rgba(12,8,25,.94);border:1px solid #9b79d0;box-shadow:0 8px 28px #0009;max-width:88vw;text-align:center;font-weight:650;';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.color = kind === 'good' ? '#86efac' : kind === 'bad' ? '#fda4af' : '#f3e8ff';
    el.style.display = 'block';
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => { if (el) el.style.display = 'none'; }, 2600);
  }

  render() {
    const s = this.state;
    this.dialog.classList.toggle('rpg-lobby', s.screen === 'title');
    if (s.screen !== 'loading' && this.loadingTimer !== null) {
      clearInterval(this.loadingTimer);
      this.loadingTimer = null;
    }
    if (s.screen === 'game') { this.renderGameHud(); return; }
    this.dialog.style.display = 'block';
    if (s.screen === 'title') this.renderTitle();
    else if (s.screen === 'intro') this.renderIntro();
    else if (s.screen === 'reincarnation') this.renderReincarnation();
    else if (s.screen === 'creator') this.renderCreator();
    else this.renderLoading();
  }

  private clear() { this.dialog.innerHTML = ''; }

  private panel(inner: string, cls = '') {
    const root = document.createElement('div');
    root.className = 'rpg-panel-wrap';
    const card = document.createElement('div');
    card.className = `rpg-panel ${cls}`.trim();
    card.innerHTML = inner;
    root.appendChild(card);
    this.clear();
    this.dialog.appendChild(root);
    return card;
  }

  private renderTitle() {
    const quality = this.state.settings.quality;
    const drawer = this.titleTab === 'settings'
      ? `<section class="rpg-title-drawer">
          <header><div><span class="rpg-eyebrow">Calidad gráfica</span><h3>Ajustes rápidos</h3></div><button class="rpg-icon-btn" data-a="close-drawer" aria-label="Cerrar ajustes">×</button></header>
          <div class="rpg-setting-grid">
            ${(['low', 'medium', 'high'] as Settings['quality'][]).map(level => `<button class="rpg-setting-choice ${level === quality ? 'is-selected' : ''}" data-quality="${level}"><b>${level === 'low' ? 'Baja' : level === 'medium' ? 'Media' : 'Alta'}</b><small>${level === 'low' ? 'Ahorro de batería' : level === 'medium' ? 'Equilibrada' : 'Máximo detalle'}</small></button>`).join('')}
          </div>
          <p>El resto de ajustes permanece disponible durante la aventura.</p>
        </section>`
      : this.titleTab === 'help'
        ? `<section class="rpg-title-drawer rpg-help-drawer">
            <header><div><span class="rpg-eyebrow">Guía del viajero</span><h3>Primeros pasos</h3></div><button class="rpg-icon-btn" data-a="close-drawer" aria-label="Cerrar ayuda">×</button></header>
            <p>Elige tu nombre y afinidad, reparte puntos de habilidad y decide quién será tu héroe. En combate, usa la rueda para moverte y los botones de acción para atacar, esquivar o lanzar hechizos.</p>
          </section>`
        : '';

    const card = this.panel(`
      <div class="rpg-title-layout">
        <header class="rpg-brand">
          <div class="rpg-eyebrow">Rebirth of the Eternal World</div>
          <h1 class="rpg-game-title">ISEKAI</h1>
          <p class="rpg-game-tagline">Renace con un don secreto, acepta contratos del gremio o forma tu propia vida en Aldoria.</p>
        </header>
        <nav class="rpg-title-menu" aria-label="Menú principal">
          <button class="rpg-menu-btn rpg-menu-btn--primary" data-a="new"><span><b>Nueva partida</b><small>Comienza una nueva reencarnación</small></span><i>›</i></button>
          ${this.state.hasResume ? '<button class="rpg-menu-btn" data-a="load"><span><b>Continuar</b><small>Retoma tu última aventura</small></span><i>›</i></button>' : ''}
          <button class="rpg-menu-btn" data-a="settings"><span><b>Ajustes</b><small>Calidad y preferencias</small></span><i>›</i></button>
          <button class="rpg-menu-btn" data-a="help"><span><b>Ayuda</b><small>Guía rápida del juego</small></span><i>›</i></button>
        </nav>
      </div>
      ${drawer}
      <footer class="rpg-title-footer"><span>Calidad: <b>${quality === 'low' ? 'Baja' : quality === 'medium' ? 'Media' : 'Alta'}</b></span><span>Ilustración de Aldoria</span></footer>
    `, 'rpg-panel--title');

    card.querySelector('[data-a="new"]')?.addEventListener('click', () => { this.titleTab = 'none'; this.state.screen = 'intro'; this.render(); });
    card.querySelector('[data-a="load"]')?.addEventListener('click', () => this.cb.loadGame());
    card.querySelector('[data-a="settings"]')?.addEventListener('click', () => { this.titleTab = 'settings'; this.render(); });
    card.querySelector('[data-a="help"]')?.addEventListener('click', () => { this.titleTab = 'help'; this.render(); });
    card.querySelector('[data-a="close-drawer"]')?.addEventListener('click', () => { this.titleTab = 'none'; this.render(); });
    card.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(button => {
      button.addEventListener('click', () => {
        const next = button.dataset.quality as Settings['quality'];
        this.cb.setSetting('quality', next);
        this.state.settings.quality = next;
        this.titleTab = 'none';
        this.render();
      });
    });
  }

  private renderIntro() {
    const card = this.panel(`
      <div class="rpg-story-layout">
        <section class="rpg-story-copy">
          <span class="rpg-eyebrow">Prólogo · El último día</span>
          <h2>La muerte no fue<br>el final</h2>
          <p>Una calle cualquiera. Un accidente imposible. En el instante en que tu corazón se detuvo, una voz sin cuerpo susurró: <em>“Tu mundo ha llegado a su fin, pero puedes elegir otro comienzo.”</em></p>
          <p>Una luz te envuelve. Un cielo de estrellas se abre ante ti. No es un sueño: lo sientes en cada átomo de tu nueva existencia.</p>
          <button class="rpg-btn rpg-btn--primary rpg-story-action" data-a="continue">Abrir los ojos <span>→</span></button>
        </section>
        <aside class="rpg-story-visual" aria-hidden="true">
          <div class="rpg-orbit rpg-orbit--outer"></div>
          <div class="rpg-orbit rpg-orbit--inner"></div>
          <div class="rpg-story-sigil">☾</div>
          <span class="rpg-star rpg-star--one">✦</span><span class="rpg-star rpg-star--two">✧</span><span class="rpg-star rpg-star--three">✦</span>
          <blockquote>“Todo destino comienza con una decisión.”</blockquote>
        </aside>
      </div>
    `, 'rpg-panel--story');
    card.querySelector('[data-a="continue"]')?.addEventListener('click', () => { this.state.screen = 'reincarnation'; this.render(); });
  }

  private renderReincarnation() {
    const c = this.state.creator;
    const affinity = ELEMENTS[c.affinity];
    const card = this.panel(`
      <div class="rpg-reinc-layout">
        <section class="rpg-reinc-form">
          <span class="rpg-eyebrow">Espacio celestial · Mil formas</span>
          <h2>Antes de renacer</h2>
          <p class="rpg-section-lead">El mundo escuchará tus deseos. Elige tu nombre y la energía que recorrerá tus venas.</p>
          <label class="rpg-field"><span>Nombre del alma</span><input id="rc-name" value="${escapeHtml(c.name)}" maxlength="18" autocomplete="off" /></label>
          <fieldset class="rpg-field"><legend>Afinidad elemental</legend><div id="rc-elements" class="rpg-element-grid"></div></fieldset>
          <label class="rpg-field"><span>Dificultad</span><select id="rc-diff">
            <option value="story" ${c.difficulty === 'story' ? 'selected' : ''}>Historia · ataques amables</option>
            <option value="normal" ${c.difficulty === 'normal' ? 'selected' : ''}>Normal · equilibrio</option>
            <option value="hard" ${c.difficulty === 'hard' ? 'selected' : ''}>Difícil · enemigos letales</option>
            <option value="nightmare" ${c.difficulty === 'nightmare' ? 'selected' : ''}>Pesadilla · sin piedad</option>
          </select></label>
          <button class="rpg-btn rpg-btn--primary rpg-wide-btn" data-a="next">Continuar a la creación <span>→</span></button>
        </section>
        <aside class="rpg-reinc-summary">
          <div class="rpg-reinc-orb" style="--element-color:${elementColor(c.affinity)}"><span>${affinity.icon}</span></div>
          <span class="rpg-eyebrow">Tu esencia</span>
          <h3 data-reinc-name>${escapeHtml(c.name || 'Sin nombre')}</h3>
          <dl><div><dt>Afinidad</dt><dd>${affinity.icon} ${affinity.name}</dd></div><div><dt>Dificultad</dt><dd data-reinc-difficulty>${DIFFICULTY_NAMES[c.difficulty]}</dd></div></dl>
          <blockquote>«Elige tu cuerpo, tu afinidad y tus dones. Todo lo que hagas después será obra de tus decisiones.»</blockquote>
        </aside>
      </div>
    `, 'rpg-panel--reincarnation');

    const elements = card.querySelector('#rc-elements')!;
    (Object.keys(ELEMENTS) as ElementKey[]).forEach(key => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `rpg-element-choice ${key === c.affinity ? 'is-selected' : ''}`;
      button.innerHTML = `<span>${ELEMENTS[key].icon}</span><small>${ELEMENTS[key].name}</small>`;
      button.addEventListener('click', () => { c.affinity = key; this.render(); });
      elements.appendChild(button);
    });

    card.querySelector('#rc-name')?.addEventListener('input', (event: any) => {
      c.name = event.target.value;
      const name = card.querySelector('[data-reinc-name]');
      if (name) name.textContent = c.name || 'Sin nombre';
    });
    card.querySelector('#rc-diff')?.addEventListener('change', (event: any) => {
      c.difficulty = event.target.value as PlayerSave['difficulty'];
      const difficulty = card.querySelector('[data-reinc-difficulty]');
      if (difficulty) difficulty.textContent = DIFFICULTY_NAMES[c.difficulty];
    });
    card.querySelector('[data-a="next"]')?.addEventListener('click', () => { this.state.screen = 'creator'; this.render(); });
  }

  private renderCreator() {
    const c = this.state.creator;
    const points = creatorPointsLeft(c);
    const basicUsed = BASIC_SKILL_POINTS - points.basic;
    const advancedUsed = ADVANCED_SKILL_POINTS - points.advanced;
    const affinity = ELEMENTS[c.affinity];
    const specialization = this.creatorSpecialization(c.skills);
    const previewStyle = `--avatar-hair:${safeCssColor(c.appearance.hairColor, '#292238')};--avatar-eyes:${safeCssColor(c.appearance.eyeColor, '#59a9ff')};--avatar-outfit:${safeCssColor(c.appearance.outfitColor, '#445a8a')};--avatar-skin:${safeCssColor(c.appearance.skin, '#efbea0')}`;

    // Resumen de la guerra (lobby)
    const warSummary = `
      <section class="rpg-war-summary">
        <span class="rpg-eyebrow">El conflicto eterno</span>
        <h3>Tres bandos, un destino</h3>
        <div class="rpg-faction-grid">
          <article class="rpg-faction rpg-faction--humans">
            <span class="rpg-faction-icon">🛡</span>
            <strong>Humanos</strong>
            <small>Reino de Aldoria · Orden y acero</small>
            <span class="rpg-faction-leader">Rey Aldric</span>
          </article>
          <article class="rpg-faction rpg-faction--beasts">
            <span class="rpg-faction-icon">🐺</span>
            <strong>Bestias</strong>
            <small>Fangoria · Instinto y garra</small>
            <span class="rpg-faction-leader">Señor Fenrir</span>
          </article>
          <article class="rpg-faction rpg-faction--demons">
            <span class="rpg-faction-icon">👿</span>
            <strong>Demonios</strong>
            <small>Ciudad Ceniza · Caos y llama</small>
            <span class="rpg-faction-leader">Señor Demonio</span>
          </article>
        </div>
      </section>
    `;

    const card = this.panel(`
      <header class="rpg-creator-header">
        <div><span class="rpg-eyebrow">Creación del personaje</span><h2>Forja tu destino</h2></div>
        <p>Elige dos habilidades iniciales; aprende las demás durante tu aventura.</p>
      </header>
      ${warSummary}
      <div class="rpg-point-grid" aria-label="Puntos de habilidad disponibles">
        <section class="rpg-point-card rpg-point-card--basic"><div><span>Habilidades básicas</span><small>Fundamentos de combate y supervivencia</small></div><strong>${basicUsed}<i>/${BASIC_SKILL_POINTS}</i></strong><span class="rpg-point-bar"><i style="width:${Math.min(100, basicUsed / BASIC_SKILL_POINTS * 100)}%"></i></span></section>
        <section class="rpg-point-card rpg-point-card--advanced"><div><span>Especialización</span><small>Se aprende subiendo de nivel</small></div><strong>${advancedUsed}<i>/${ADVANCED_SKILL_POINTS}</i></strong><span class="rpg-point-bar"><i style="width:${ADVANCED_SKILL_POINTS ? Math.min(100, advancedUsed / ADVANCED_SKILL_POINTS * 100) : 0}%"></i></span></section>
      </div>
      <div class="rpg-creator-layout">
        <aside class="rpg-character-summary">
          <div class="rpg-character-preview" data-creator-preview style="${previewStyle}">
            <div class="rpg-avatar-figure" aria-hidden="true"><span class="rpg-avatar-hair"></span><span class="rpg-avatar-face"><i></i><i></i></span><span class="rpg-avatar-body"></span></div>
          </div>
          <div class="rpg-character-identity"><span class="rpg-eyebrow">Vista previa</span><h3 data-summary-name>${escapeHtml(c.name || 'Sin nombre')}</h3><span data-summary-specialization>${specialization}</span></div>
          <dl class="rpg-summary-list">
            <div><dt>Afinidad</dt><dd>${affinity.icon} ${affinity.name}</dd></div>
            <div><dt>Dificultad</dt><dd data-summary-difficulty>${DIFFICULTY_NAMES[c.difficulty]}</dd></div>
            <div><dt>Aspecto</dt><dd data-summary-appearance></dd></div>
            <div><dt>Complexión</dt><dd data-summary-build></dd></div>
            <div><dt>Altura</dt><dd data-summary-height></dd></div>
          </dl>
          <details class="rpg-details rpg-appearance-editor">
            <summary>Editar apariencia</summary>
            <div class="rpg-appearance-grid">
              <label class="rpg-field"><span>Edad</span><input id="ap-age" type="number" min="16" max="80" value="${safeNumber(c.appearance.age, 18)}" /></label>
              <label class="rpg-field"><span>Sexo</span><select id="ap-sex"><option value="female" ${c.appearance.sex === 'female' ? 'selected' : ''}>Femenino</option><option value="male" ${c.appearance.sex === 'male' ? 'selected' : ''}>Masculino</option><option value="neutral" ${c.appearance.sex === 'neutral' ? 'selected' : ''}>Neutro</option></select></label>
              <label class="rpg-field rpg-field--wide"><span>Peinado</span><select id="ap-hair">${HAIR_STYLE_NAMES.map((name, index) => `<option value="${index}" ${c.appearance.hairStyle === index ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
              <label class="rpg-color-field"><span>Piel</span><input id="ap-skin" type="color" value="${safeCssColor(c.appearance.skin, '#efbea0')}" /></label>
              <label class="rpg-color-field"><span>Cabello</span><input id="ap-haircolor" type="color" value="${safeCssColor(c.appearance.hairColor, '#292238')}" /></label>
              <label class="rpg-color-field"><span>Ojos</span><input id="ap-eyecolor" type="color" value="${safeCssColor(c.appearance.eyeColor, '#59a9ff')}" /></label>
              <label class="rpg-color-field"><span>Ropa</span><input id="ap-outfit" type="color" value="${safeCssColor(c.appearance.outfitColor, '#445a8a')}" /></label>
              <label class="rpg-field rpg-field--wide"><span>Complexión <b data-build-label></b></span><input id="ap-build" type="range" min="0.8" max="1.2" step="0.05" value="${safeNumber(c.appearance.build, 1)}" /></label>
              <label class="rpg-field rpg-field--wide"><span>Altura <b data-height-label></b></span><input id="ap-height" type="range" min="0.85" max="1.12" step="0.01" value="${safeNumber(c.appearance.height, 1)}" /></label>
            </div>
          </details>
        </aside>
        <section class="rpg-creator-main">
          <div class="rpg-pool-grid">
            <section class="rpg-pool">
              <header><div><span class="rpg-eyebrow">Pool básico</span><h3>Fundamentos</h3></div><b>${basicUsed}/${BASIC_SKILL_POINTS}</b></header>
              <p>Cada habilidad cuesta 1 punto. Tus elecciones iniciales definen el comienzo, no toda tu build.</p>
              <div id="creator-basic-skills" class="rpg-skill-list"></div>
            </section>
            <section class="rpg-pool rpg-pool--advanced">
              <header><div><span class="rpg-eyebrow">Pool avanzado</span><h3>Especialización</h3></div><b>${advancedUsed}/${ADVANCED_SKILL_POINTS}</b></header>
              <p>Las habilidades de alto nivel se desbloquean al progresar y cuestan puntos de habilidad obtenidos en la aventura.</p>
              <div id="creator-advanced-skills" class="rpg-skill-list"></div>
            </section>
          </div>
          <label class="rpg-secret-gift">
            <input id="creator-sealed-gift" type="checkbox" ${c.sealedGift ? 'checked' : ''}>
            <span><b>Recibir un don sellado</b><small>Un poder vinculado a tu afinidad despertará al nivel 12. Solo tú puedes decidir si lo usas.</small></span>
          </label>
          <section class="rpg-gifts-grid">
            <details class="rpg-details"><summary>Talentos <span>${c.talents.length}/1</span></summary><div id="creator-talents" class="rpg-choice-list"></div></details>
            <details class="rpg-details"><summary>Pasivas <span>${c.passives.length}/2</span></summary><div id="creator-passives" class="rpg-choice-list"></div></details>
            <details class="rpg-details"><summary>Bendición <span>${c.blessings.length}/1</span></summary><div id="creator-blessings" class="rpg-choice-list"></div></details>
          </section>
        </section>
      </div>
      <footer class="rpg-creator-actions">
        <button class="rpg-btn rpg-btn--ghost" data-a="back">← Volver</button>
        <button class="rpg-btn rpg-btn--primary" data-a="start">Renacer en Aldoria <span>✦</span></button>
      </footer>
    `, 'rpg-panel--creator');

    card.querySelector<HTMLInputElement>('#creator-sealed-gift')?.addEventListener('change', event => {
      c.sealedGift = (event.currentTarget as HTMLInputElement).checked;
    });
    this.refreshCreatorSummary(card, c);
    this.renderCreatorSkillPool(card.querySelector('#creator-basic-skills')!, BASIC_SKILL_POOL, false);
    this.renderCreatorSkillPool(card.querySelector('#creator-advanced-skills')!, ADVANCED_SKILL_POOL, true);

    const refresh = () => this.refreshCreatorSummary(card, c);
    const bindRange = (id: string, key: 'build' | 'height' | 'age') => card.querySelector('#' + id)?.addEventListener('input', (event: any) => {
      c.appearance[key] = Number(event.target.value);
      refresh();
    });
    bindRange('ap-build', 'build'); bindRange('ap-height', 'height'); bindRange('ap-age', 'age');
    card.querySelector('#ap-sex')?.addEventListener('change', (event: any) => { c.appearance.sex = event.target.value; refresh(); });
    card.querySelector('#ap-hair')?.addEventListener('change', (event: any) => { c.appearance.hairStyle = Number(event.target.value); refresh(); });
    card.querySelector('#ap-skin')?.addEventListener('input', (event: any) => { c.appearance.skin = event.target.value; refresh(); });
    card.querySelector('#ap-haircolor')?.addEventListener('input', (event: any) => { c.appearance.hairColor = event.target.value; refresh(); });
    card.querySelector('#ap-eyecolor')?.addEventListener('input', (event: any) => { c.appearance.eyeColor = event.target.value; refresh(); });
    card.querySelector('#ap-outfit')?.addEventListener('input', (event: any) => { c.appearance.outfitColor = event.target.value; refresh(); });

    this.creatorChoiceList(card, '#creator-talents', TALENTS, c.talents, 1, talent => talent.id, talent => `${talent.name} — ${talent.desc}`);
    this.creatorChoiceList(card, '#creator-passives', PASSIVES, c.passives, 2, passive => passive.id, passive => `${passive.name} — ${passive.desc}`);
    this.creatorChoiceList(card, '#creator-blessings', BLESSINGS, c.blessings, 1, blessing => blessing.id, blessing => `${blessing.name} — ${blessing.desc}`);

    card.querySelector('[data-a="back"]')?.addEventListener('click', () => { this.state.screen = 'reincarnation'; this.render(); });
    card.querySelector('[data-a="start"]')?.addEventListener('click', () => {
      const hasBasic = c.skills.some(id => skillPool(id) === 'basic');
      if (!hasBasic) {
        this.toast('Elige al menos una habilidad básica', 'bad');
        return;
      }
      this.state.screen = 'loading';
      this.render();
      this.cb.newGame(c);
    });
  }

  private renderCreatorSkillPool(host: HTMLElement, pool: SkillDef[], advanced: boolean) {
    const c = this.state.creator;
    pool.forEach(skill => {
      const selected = c.skills.includes(skill.id);
      const school = SCHOOLS.find(candidate => candidate.key === skill.school);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `rpg-skill-card ${selected ? 'is-selected' : ''}`;
      button.disabled = advanced && ADVANCED_SKILL_POINTS === 0 && !selected;
      button.dataset.skill = skill.id;
      button.setAttribute('aria-pressed', String(selected));
      button.style.setProperty('--school-color', school?.color ?? '#a78bfa');
      const elem = elemIcon(skill.element);
      const schoolName = SCHOOL_NAMES[skill.school] ?? school?.name ?? skill.school;
      const meta = `${elem} ${schoolName} · ${skill.mana} maná · ${skill.cooldown.toFixed(1)}s cd · Nv ${skill.reqLevel}`;
      button.innerHTML = `<span class="rpg-skill-icon">${skill.icon}</span><span class="rpg-skill-copy"><b>${escapeHtml(skill.name)}</b><small>${escapeHtml(meta)}</small><span>${escapeHtml(skill.desc)}</span><em>${selected ? 'Seleccionada' : '1 punto'}</em></span>`;
      button.addEventListener('click', () => {
        if (c.skills.includes(skill.id)) {
          c.skills = c.skills.filter(id => id !== skill.id);
        } else {
          const poolType = skillPool(skill.id);
          const left = creatorPointsLeft(c);
          if (poolType === 'advanced' && left.advanced <= 0) {
            this.toast('No quedan puntos de especialización', 'bad');
            return;
          }
          if (poolType !== 'advanced' && left.basic <= 0) {
            this.toast('No quedan puntos para habilidades básicas', 'bad');
            return;
          }
          c.skills.push(skill.id);
        }
        // Actualización local: no destruir el DOM ni reiniciar scroll/foco.
        // Antes toda la pantalla se volvía a crear y parecía parpadear.
        this.refreshCreatorSkillSelection(host);
      });
      host.appendChild(button);
    });
  }

  /** Refresca selección y contadores sin recrear la pantalla de creación. */
  private refreshCreatorSkillSelection(host: HTMLElement) {
    const panel = host.closest('.rpg-panel') as HTMLElement | null;
    if (!panel) return;
    const c = this.state.creator;
    const left = creatorPointsLeft(c);
    const basicUsed = BASIC_SKILL_POINTS - left.basic;
    const advancedUsed = ADVANCED_SKILL_POINTS - left.advanced;
    panel.querySelectorAll<HTMLButtonElement>('.rpg-skill-card').forEach(button => {
      const id = button.dataset.skill!;
      const def = SKILLS.find(skill => skill.id === id);
      const selected = c.skills.includes(id);
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      const em = button.querySelector('em');
      if (em && def) em.textContent = `${selected ? 'Seleccionada' : '1 punto'} · Nv ${def.reqLevel}`;
    });
    const basicStrong = panel.querySelector('.rpg-point-card--basic strong');
    const advancedStrong = panel.querySelector('.rpg-point-card--advanced strong');
    if (basicStrong) basicStrong.innerHTML = `${basicUsed}<i>/${BASIC_SKILL_POINTS}</i>`;
    if (advancedStrong) advancedStrong.innerHTML = `${advancedUsed}<i>/${ADVANCED_SKILL_POINTS}</i>`;
    const basicBar = panel.querySelector<HTMLElement>('.rpg-point-card--basic .rpg-point-bar i');
    const advancedBar = panel.querySelector<HTMLElement>('.rpg-point-card--advanced .rpg-point-bar i');
    if (basicBar) basicBar.style.width = `${Math.min(100, basicUsed / BASIC_SKILL_POINTS * 100)}%`;
    if (advancedBar) advancedBar.style.width = `${ADVANCED_SKILL_POINTS ? Math.min(100, advancedUsed / ADVANCED_SKILL_POINTS * 100) : 0}%`;
    const poolHeaders = panel.querySelectorAll('.rpg-pool > header > b');
    if (poolHeaders[0]) poolHeaders[0].textContent = `${basicUsed}/${BASIC_SKILL_POINTS}`;
    if (poolHeaders[1]) poolHeaders[1].textContent = `${advancedUsed}/${ADVANCED_SKILL_POINTS}`;
    const specialization = panel.querySelector('[data-summary-specialization]');
    if (specialization) specialization.textContent = this.creatorSpecialization(c.skills);
  }

  private creatorChoiceList(card: HTMLElement, hostSel: string, items: any[], selected: string[], max: number, id: (x: any) => string, label: (x: any) => string) {
    const host = card.querySelector(hostSel)!;
    items.forEach(item => {
      const active = selected.includes(id(item));
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `rpg-choice-button ${active ? 'is-selected' : ''}`;
      button.textContent = label(item);
      button.setAttribute('aria-pressed', String(active));
      button.addEventListener('click', () => {
        const itemId = id(item);
        if (selected.includes(itemId)) {
          const index = selected.indexOf(itemId);
          if (index >= 0) selected.splice(index, 1);
        } else if (selected.length >= max) {
          this.toast(`Máximo ${max} elección${max === 1 ? '' : 'es'} en esta categoría`, 'bad');
          return;
        } else {
          selected.push(itemId);
        }
        this.render();
      });
      host.appendChild(button);
    });
  }

  private creatorSpecialization(skills: string[]) {
    const advanced = skills
      .map(id => SKILLS.find(skill => skill.id === id))
      .find(skill => skill && skillPool(skill.id) === 'advanced');
    if (!advanced) return 'Especialización por definir';
    return SPECIALIZATION_NAMES[advanced.school] ?? SCHOOLS.find(school => school.key === advanced.school)?.name ?? advanced.school;
  }

  private refreshCreatorSummary(card: HTMLElement, creator: UIState['creator']) {
    const setText = (selector: string, text: string) => {
      const element = card.querySelector(selector);
      if (element) element.textContent = text;
    };
    setText('[data-summary-name]', creator.name || 'Sin nombre');
    setText('[data-summary-specialization]', this.creatorSpecialization(creator.skills));
    setText('[data-summary-difficulty]', DIFFICULTY_NAMES[creator.difficulty]);
    setText('[data-summary-appearance]', `${sexLabel(creator.appearance.sex)} · ${creator.appearance.age} años · ${HAIR_STYLE_NAMES[creator.appearance.hairStyle] ?? 'Peinado'}`);
    setText('[data-summary-build]', `${Math.round(creator.appearance.build * 100)}%`);
    setText('[data-summary-height]', `${creator.appearance.height.toFixed(2)}×`);
    setText('[data-build-label]', `${Math.round(creator.appearance.build * 100)}%`);
    setText('[data-height-label]', `${creator.appearance.height.toFixed(2)}×`);

    const preview = card.querySelector('[data-creator-preview]') as HTMLElement | null;
    if (preview) {
      preview.style.setProperty('--avatar-hair', safeCssColor(creator.appearance.hairColor, '#292238'));
      preview.style.setProperty('--avatar-eyes', safeCssColor(creator.appearance.eyeColor, '#59a9ff'));
      preview.style.setProperty('--avatar-outfit', safeCssColor(creator.appearance.outfitColor, '#445a8a'));
      preview.style.setProperty('--avatar-skin', safeCssColor(creator.appearance.skin, '#efbea0'));
    }
  }

  private renderLoading() {
    const card = this.panel(`
      <div class="rpg-loading-card">
        <div class="rpg-loading-orb" aria-hidden="true"><span>✦</span></div>
        <span class="rpg-eyebrow">El mundo despierta</span>
        <h2>Reencarnando…</h2>
        <p>Tu nuevo destino está tomando forma.</p>
        <div class="rpg-loading-bar" aria-label="Cargando"><i id="loadbar"></i></div>
        <small>Destino: <b>${escapeHtml(this.state.creator.name || 'Astra')}</b> · Aldoria</small>
      </div>
    `, 'rpg-panel--loading');

    let progress = 5;
    const bar = card.querySelector('#loadbar') as HTMLElement | null;
    if (bar) bar.style.width = `${progress}%`;
    this.loadingTimer = window.setInterval(() => {
      progress += 13;
      if (bar) bar.style.width = `${Math.min(100, progress)}%`;
      if (progress >= 100) {
        if (this.loadingTimer !== null) clearInterval(this.loadingTimer);
        this.loadingTimer = null;
        this.state.screen = 'game';
        this.render();
        this.cb.startGame();
      }
    }, 95);
  }

  private renderGameHud() {
    this.dialog.style.display = 'none';
    let hud = document.getElementById('core-hud') as HTMLDivElement | null;
    if (!hud) {
      hud = document.createElement('div');
      hud.id = 'core-hud';
      hud.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:8;';
      document.body.appendChild(hud);
    }
    const p = this.state.player;
    const hp = Math.max(0, Math.round(p.hp)), mhp = maxHp(p);
    const mp = Math.max(0, Math.round(p.mp)), mmp = maxMp(p);
    const xpNext = xpNeeded(p.level);
    const region = REGIONS.find(r => r.id === (p.discovered[p.discovered.length - 1] ?? 'aldoria')) ?? REGIONS[0];
    const active = QUESTS.find(q => q.id === this.state.trackedQuest);
    const quick = [0, 1, 2, 3].map(i => p.skills.filter(s => s.rank > 0)[i]).filter(Boolean);
    hud.innerHTML = `
      <div style="position:absolute;left:10px;top:max(10px,env(safe-area-inset-top));width:min(310px,62vw);padding:10px 12px;background:linear-gradient(135deg,#120c23dd,#211536dd);border:1px solid #7256a880;border-radius:13px;backdrop-filter:blur(6px)">
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:750"><span>${escapeHtml(p.name)} <small style="color:#bca9d5">Nv ${p.level}</small></span><span style="color:#f3d06e">🪙 ${p.gold}</span></div>
        <div style="height:9px;background:#28162f;border-radius:99px;overflow:hidden;margin-top:7px;border:1px solid #ffffff18"><i style="display:block;height:100%;width:${Math.min(100, hp / mhp * 100)}%;background:linear-gradient(90deg,#b52f52,#f36c78)"></i></div>
        <div style="height:7px;background:#13233b;border-radius:99px;overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:${Math.min(100, mp / mmp * 100)}%;background:linear-gradient(90deg,#3475d1,#68c9ff)"></i></div>
        <div style="height:5px;background:#22202e;border-radius:99px;overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:${Math.min(100, p.xp / xpNext * 100)}%;background:#b985ee"></i></div>
        <div style="display:flex;justify-content:space-between;font-size:10px;color:#c9bcd8;margin-top:4px"><span>♥ ${hp}/${mhp}</span><span>◆ ${mp}/${mmp}</span><span>${region.name}</span></div>
      </div>
      <div style="position:absolute;right:10px;top:max(10px,env(safe-area-inset-top));display:flex;gap:6px;pointer-events:auto">
        <button data-g="quests" style="width:44px;height:44px;border-radius:12px;border:1px solid #8766bb;background:#241738e8;color:#fff;font-size:19px">📜</button>
        <button data-g="inventory" style="width:44px;height:44px;border-radius:12px;border:1px solid #8766bb;background:#241738e8;color:#fff;font-size:19px">🎒</button>
        <button data-g="skills" style="width:44px;height:44px;border-radius:12px;border:1px solid #8766bb;background:#241738e8;color:#fff;font-size:19px">✦</button>
        <button data-g="menu" style="width:44px;height:44px;border-radius:12px;border:1px solid #8766bb;background:#241738e8;color:#fff;font-size:19px">☰</button>
      </div>
      ${active ? `<div style="position:absolute;left:10px;top:145px;width:min(310px,62vw);padding:9px 11px;background:#120c23c9;border-left:3px solid #d7b75e;border-radius:8px;font-size:11px"><b>${escapeHtml(active.name)}</b><br><span style="color:#c8bad8">${active.short}</span></div>` : ''}
      <div style="position:absolute;right:10px;bottom:max(145px,calc(env(safe-area-inset-bottom) + 125px));display:flex;flex-direction:column;gap:8px;pointer-events:auto">
        ${quick.map((s, i) => `<button data-q="${i}" style="width:54px;height:54px;border-radius:16px;border:1px solid #b28aef;background:radial-gradient(circle at 35% 25%,#62418f,#25183b);color:#fff;font-size:22px;box-shadow:0 6px 18px #0007">${SKILLS.find(x => x.id === s.id)?.icon ?? '✦'}</button>`).join('')}
      </div>
      <div style="position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:8px;pointer-events:auto">
        <button data-g="save" style="padding:9px 13px;border-radius:11px;border:1px solid #7455a7;background:#171025dd;color:#e8def5;font-size:12px">💾 Guardar</button>
        <button data-g="map" style="padding:9px 13px;border-radius:11px;border:1px solid #7455a7;background:#171025dd;color:#e8def5;font-size:12px">🗺 Mapa</button>
      </div>`;
    hud.querySelectorAll<HTMLButtonElement>('[data-g]').forEach(b => b.onclick = () => this.openGamePanel(b.dataset.g!));
    hud.querySelectorAll<HTMLButtonElement>('[data-q]').forEach(b => b.onclick = () => this.cb.quickSkill(Number(b.dataset.q)));
  }

  openGamePanel(id: string) {
    const p = this.state.player;
    if (id === 'menu') return this.showGameMenu();
    if (id === 'map') return this.showMap();
    if (id === 'inventory') return this.showInventory();
    if (id === 'skills') return this.showSkills();
    if (id === 'quests') return this.showQuests();
    if (id === 'save') return this.showSaveSlots('save');
    if (id === 'load') return this.showSaveSlots('load');
  }

  private showGameMenu() {
    const card = this.panel(`<h2 style="margin-top:0">Menú de aventura</h2><div style="display:grid;gap:9px">
      <button data-a="quests">📜 Misiones</button><button data-a="inventory">🎒 Inventario</button><button data-a="skills">✦ Habilidades y atributos</button><button data-a="map">🗺 Mapa del mundo</button><button data-a="save">💾 Guardar partida</button><button data-a="load">📂 Cargar partida</button><button data-a="title">↩ Volver al título</button></div>
      <style>button{width:100%;padding:13px;border-radius:11px;border:1px solid #6d5592;background:#211735;color:#eee;font-size:15px;text-align:left}</style>`);
    card.querySelectorAll<HTMLButtonElement>('[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a!;
      if (a === 'title') { this.state.screen = 'title'; this.render(); return; }
      if (a === 'save') { this.showSaveSlots('save'); return; }
      if (a === 'load') { this.showSaveSlots('load'); return; }
      this.closeGamePanel();
      this.openGamePanel(a);
    });
  }

  private async showSaveSlots(mode: 'save' | 'load') {
    const card = this.panel(`<h2 style="margin-top:0">${mode === 'save' ? 'Guardar aventura' : 'Cargar aventura'}</h2><p style="color:#c4b5d4">Consultando las ranuras…</p>`);
    let slots: SaveSlot[];
    try {
      slots = await this.cb.listSaveSlots();
    } catch {
      if (card.isConnected) card.innerHTML = '<h2>Error al leer las partidas</h2><button data-a="cancel">Cerrar</button>';
      card.querySelector('[data-a="cancel"]')?.addEventListener('click', () => this.closeGamePanel());
      return;
    }
    if (!card.isConnected) return;
    const byId = new Map(slots.map(slot => [slot.id, slot]));
    card.innerHTML = `<h2 style="margin-top:0">${mode === 'save' ? 'Guardar aventura' : 'Cargar aventura'}</h2>
      <p style="color:#c4b5d4">${mode === 'save' ? 'Elige una ranura. El autoguardado ocupa una ranura independiente.' : 'Selecciona una partida guardada.'}</p>
      <div style="display:grid;gap:9px">${[1, 2, 3].map(id => {
        const slot = byId.get(id);
        const disabled = mode === 'load' && !slot;
        const summary = slot
          ? `${escapeHtml(slot.name)} · Nv. ${slot.level} · ${escapeHtml(slot.region)} · ${new Date(slot.date).toLocaleString()}`
          : 'Ranura vacía';
        return `<button data-slot="${id}" ${disabled ? 'disabled' : ''} style="width:100%;padding:13px;border-radius:11px;border:1px solid #6d5592;background:${disabled ? '#17131f' : '#211735'};color:${disabled ? '#80758b' : '#eee'};text-align:left"><b>Ranura ${id}${slot ? ` · ${mode === 'save' ? 'Sobrescribir' : 'Partida disponible'}` : ''}</b><small style="display:block;margin-top:4px;color:#c4b5d4">${summary}</small></button>`;
      }).join('')}</div><button data-a="cancel" style="margin-top:12px">Volver</button>`;
    card.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach(button => button.addEventListener('click', () => {
      const slot = Number(button.dataset.slot);
      if (mode === 'save') {
        this.cb.saveGame(slot);
        this.toast(`Partida guardada en ranura ${slot}`, 'good');
      } else {
        this.cb.loadGame(slot);
      }
      this.closeGamePanel();
    }));
    card.querySelector('[data-a="cancel"]')?.addEventListener('click', () => this.closeGamePanel());
  }

  private showInventory() {
    const p = this.state.player;
    const rows = p.inventory.map(stack => {
      const item = ITEMS.find(i => i.id === stack.id);
      if (!item) return '';
      const equipped = Object.values(p.equipped).some(e => e?.id === item.id);
      return `<div style="display:flex;gap:10px;align-items:center;padding:10px;border-bottom:1px solid #ffffff12"><span style="font-size:25px">${item.icon}</span><div style="flex:1"><b style="color:${RARITY[item.rarity].color}">${item.name}</b><br><small style="color:#b9abc9">${item.desc}</small></div><span>×${stack.qty}${equipped ? ' <small style="color:#8fe3a2">(equipado)</small>' : ''}</span><button data-item="${item.id}" style="padding:7px 10px;border-radius:8px;border:1px solid #7455a7;background:#30204a;color:#fff">${item.effect ? 'Usar' : item.slot ? 'Equipar' : 'Info'}</button></div>`;
    }).join('');
    const card = this.panel(`<h2 style="margin-top:0">Inventario <small style="color:#aaa0b7;font-size:12px">${p.inventory.length}/40</small></h2><div>${rows || '<p style="color:#aaa">Vacío</p>'}</div>
      <style>button{padding:7px 10px;border-radius:8px;border:1px solid #7455a7;background:#30204a;color:#fff}</style>`);
    card.querySelectorAll<HTMLButtonElement>('[data-item]').forEach(b => b.onclick = () => {
      const item = ITEMS.find(i => i.id === b.dataset.item)!;
      if (item.effect) this.cb.useItem(item.id);
      else if (item.slot) this.cb.equip(item.id);
      this.closeGamePanel();
      this.toast(`${item.name} procesado`, 'good');
    });
  }

  private showSkills() {
    const p = this.state.player;
    const statRows = Object.entries(p.stats).map(([key, value]) => `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #ffffff10"><span>${STAT_LABELS[key as keyof typeof STAT_LABELS] ?? key}</span><span><b>${value}</b> <button data-stat="${key}" style="margin-left:6px;border:1px solid #8f6bc1;background:#372653;color:#fff;border-radius:7px">+</button></span></div>`).join('');
    const skillRows = SKILLS.map(def => {
      const learned = p.skills.find(s => s.id === def.id);
      const available = def.reqLevel <= p.level;
      return `<div style="display:flex;gap:9px;align-items:center;padding:8px;border-bottom:1px solid #ffffff10;opacity:${available ? 1 : .45}"><span>${def.icon}</span><div style="flex:1"><b>${def.name}</b> <small style="color:#c1b3cf">rango ${learned?.rank ?? 0}/${def.maxRank}</small><br><small style="color:#a99bbb">${def.desc}</small></div><button data-skill="${def.id}" ${available ? '' : 'disabled'} style="padding:7px 10px;border-radius:8px;border:1px solid #8f6bc1;background:#372653;color:#fff">${learned ? 'Mejorar' : 'Aprender'}</button></div>`;
    }).join('');
    const card = this.panel(`<h2 style="margin-top:0">Habilidades y atributos</h2><p style="color:#c7b7d8">Puntos de atributo: <b>${p.freePoints}</b> · Puntos de habilidad: <b>${p.skillPoints}</b></p><div style="display:grid;grid-template-columns:1fr 1fr;gap:14px"><div><h3>Atributos</h3>${statRows}</div><div><h3>Árbol de habilidades</h3>${skillRows}</div></div>
      <style>button{padding:7px 10px;border-radius:8px;border:1px solid #8f6bc1;background:#372653;color:#fff}</style>`);
    card.querySelectorAll<HTMLButtonElement>('[data-stat]').forEach(b => b.onclick = () => { this.cb.assignStat(b.dataset.stat!, 1); this.closeGamePanel(); this.showSkills(); });
    card.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach(b => b.onclick = () => { this.cb.learnSkill(b.dataset.skill!); this.closeGamePanel(); this.showSkills(); });
  }

  private showQuests() {
    const p = this.state.player;
    const active = p.quests.active.map(a => QUESTS.find(q => q.id === a.id)).filter(Boolean) as QuestDef[];
    const available = QUESTS.filter(q => !p.quests.active.some(a => a.id === q.id) && !p.quests.completed.includes(q.id));
    const render = (q: QuestDef, isActive: boolean) => {
      const state = p.quests.active.find(a => a.id === q.id);
      const objectives = q.objectives.map((o, i) => `<div style="font-size:12px;color:#c8bad7">${state && state.objectives[i]?.done >= (o.count ?? 1) ? '✅' : '▫'} ${o.label} (${state?.objectives[i]?.done ?? 0}/${o.count ?? 1})</div>`).join('');
      return `<div style="padding:11px;border-bottom:1px solid #ffffff12"><b>${q.name}</b> <small style="color:#dfc87c">Nv ${q.level} · ${q.type}</small><br><small style="color:#b7a8c7">${q.desc}</small><div style="margin:6px 0">${objectives}</div><small style="color:#f0d477">Recompensa: ${q.rewards.gold ?? 0} oro · ${q.rewards.xp ?? 0} exp</small><br><button data-quest="${q.id}" style="margin-top:7px;padding:7px 10px;border-radius:8px;border:1px solid #8f6bc1;background:#372653;color:#fff">${isActive ? 'Rastrear' : 'Aceptar'}</button></div>`;
    };
    const card = this.panel(`<h2 style="margin-top:0">Diario de misiones</h2><h3>Misiones activas</h3>${active.map(q => render(q, true)).join('') || '<p style="color:#aaa">No hay misiones activas.</p>'}<h3>Disponibles</h3>${available.map(q => render(q, false)).join('')}
      <style>button{padding:7px 10px;border-radius:8px;border:1px solid #8f6bc1;background:#372653;color:#fff}</style>`);
    card.querySelectorAll<HTMLButtonElement>('[data-quest]').forEach(b => b.onclick = () => {
      const id = b.dataset.quest!;
      if (p.quests.active.some(a => a.id === id)) this.cb.trackQuest(id);
      else this.cb.acceptQuest(id);
      this.closeGamePanel();
      this.showQuests();
    });
  }

  private showMap() {
    const p = this.state.player;
    const regionRows = REGIONS.map(r => `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #ffffff10"><span>${r.name}</span><small style="color:#bba9cd">Nv ${r.level[0]}-${r.level[1]} · peligro ${r.danger}</small></div>`).join('');
    const poiRows = POIS.slice(0, 18).map(poi => `<div style="padding:5px 0;font-size:12px">📍 ${poi.name} <small style="color:#a99cba">(${poi.kind})</small></div>`).join('');
    const card = this.panel(`<h2 style="margin-top:0">Mapa de las regiones</h2><p style="color:#c4b5d4">Posición actual: Aldoria · Coordinate ${Math.round(p.position[0])}, ${Math.round(p.position[2])}</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:15px"><div><h3>Regiones</h3>${regionRows}</div><div><h3>Puntos de interés</h3>${poiRows}</div></div>`);
  }

  closeGamePanel() {
    this.dialog.style.display = 'none';
    this.clear();
  }

  talk(npc: NpcDef, text: string) {
    const card = this.panel(`<div style="text-align:center"><div style="font-size:48px">👤</div><h2>${escapeHtml(npc.name)}</h2><p style="color:#9f91b1;font-size:13px">${escapeHtml(npc.title)}</p><p style="line-height:1.65;font-size:16px">${escapeHtml(text)}</p><button data-a="close" style="margin-top:12px;padding:12px 25px;border-radius:11px;border:1px solid #9b79d0;background:#4c3275;color:white">Continuar</button></div>`);
    card.querySelector('[data-a="close"]')?.addEventListener('click', () => this.closeGamePanel());
  }
}

function escapeHtml(s: string) {
  const amp = String.fromCharCode(38);
  const lt = String.fromCharCode(60);
  const gt = String.fromCharCode(62);
  const entities: Record<string, string> = {
    '&': amp + 'amp;',
    '<': amp + 'lt;',
    '>': amp + 'gt;',
    "'": amp + '#39;',
    '"': amp + 'quot;',
  };
  return String(s).replace(/[&<>'"]/g, c => entities[c] ?? c);
}

function safeNumber(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

function safeCssColor(value: string, fallback: string) {
  return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function elementColor(element: ElementKey) {
  return `#${ELEMENTS[element].color.toString(16).padStart(6, '0')}`;
}

function sexLabel(sex: Appearance['sex']) {
  return sex === 'female' ? 'Femenino' : sex === 'male' ? 'Masculino' : 'Neutro';
}

export { ITEMS, RECIPES, NPCS, QUESTS, SKILLS, SCHOOLS };
