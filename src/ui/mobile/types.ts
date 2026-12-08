// ============================================================================
//  ISEKAI — Tipos de la interfaz móvil
// ============================================================================

export interface MobileInputLike {
  addLook(dx: number, dy: number): void;
}

export interface MobileMinimapView {
  radius?: number;
  heading?: number;
  player: { x: number; z: number; heading: number };
  pois: Array<{ x: number; z: number; type: string; name: string; kind?: string }>;
  enemies: Array<{ x: number; z: number; boss?: boolean }>;
  questTargets: Array<{ x: number; z: number }>;
}

export interface MobileCatalog {
  items: Array<{ id: string; name: string; icon: string; rarity: string; slot?: string; stack?: number; maxStack?: number; description?: string }>;
  skills: Array<{ id: string; name: string; icon: string; description: string; cooldown: number; cost: number }>;
  quests: Array<{ id: string; title: string; description: string; objectives: Array<{ text: string; done: boolean }>; reward: string }>;
  recipes: Array<{ id: string; name: string; output: string; outputCount: number; ingredients: Array<{ itemId: string; count: number }>; station?: string }>;
}

export interface MobileCharacterView {
  name?: string;
  level?: number;
  hp?: number;
  maxHp?: number;
  mp?: number;
  maxMp?: number;
  xp?: number;
  xpNext?: number;
  gold?: number;
  stats?: Array<{ key: string; value: number }>;
  equipment?: Array<{ icon?: string; name: string; slot: string }>;
  passives?: string[];
  affinity?: number;
  difficulty?: number;
  freePoints?: number;
  skillPoints?: number;
}

export interface MobileItemView {
  id: string;
  name: string;
  icon: string;
  rarity: string;
  slot?: string;
  count: number;
  maxStack?: number;
  equipped: boolean;
  description?: string;
  level?: number;
  kind?: string;
  effect?: string;
  qty?: number;
  desc?: string;
  /** Precio base en cobre (para vender/comprar). */
  price?: number;
}

export interface MobileMapTerrain {
  image: HTMLCanvasElement;
  minX: number; minZ: number;
  maxX: number; maxZ: number;
  roads: readonly { a: { x: number; y: number }; b: { x: number; y: number } }[];
}

export interface MobileMapView {
  terrain?: MobileMapTerrain;
  region?: string;
  regions?: Array<{ name: string; level?: [number, number]; discovered?: boolean; center?: [number, number]; radius?: number }>;
  discovered?: string[];
  current?: string;
  pois?: Array<{ x: number; z: number; type: string; name: string; kind?: string }>;
  player?: { x: number; z: number; heading?: number } | [number, number];
}

export interface MobileQuestView {
  id: string;
  title: string;
  name?: string;
  description: string;
  desc?: string;
  objectives: Array<{ text: string; done: boolean; label?: string; count?: number }>;
  reward: string;
  rewards?: { gold?: number; xp?: number };
  tracked: boolean;
  completed: boolean;
}

export interface MobileRecipeView {
  id: string;
  name: string;
  output: string;
  outputCount: number;
  ingredients: Array<{ itemId: string; count: number }>;
  mats?: Array<{ itemId: string; count: number; name: string; have: number; qty: number }>;
  station?: string;
  canCraft: boolean;
  laborCost?: number;
  workHours?: number;
  stationReady?: boolean;
  stationName?: string;
  result?: { itemId: string; count: number; icon?: string; name: string; qty: number };
}

export interface MobileForgeOrderView {
  id: string;
  itemName: string;
  quantity: number;
  status: 'working' | 'ready' | 'claimed';
  hoursRemaining: number;
  canClaim: boolean;
}

export interface MobileWeaponConditionView {
  name: string;
  condition: number;
  repairCost: number;
  canRepair: boolean;
}

export interface MobileSkillSlot {
  index: number;
  skillId?: string;
  id?: string;
  name?: string;
  icon?: string;
  rank?: number;
  cooldown: number;
  maxCooldown?: number;
  cooldownMax?: number;
  mana?: number;
  disabled?: boolean;
  /** XP de maestría actual (por uso). */
  masteryXp?: number;
  /** XP necesario para siguiente rango de maestría. */
  masteryXpNext?: number;
  /** Multiplicador de daño por maestría. */
  powerMult?: number;
  /** Reducción de enfriamiento por maestría. */
  cdReduction?: number;
}

export interface MobileA11y {
  reduceMotion: boolean;
  highContrast: boolean;
  screenReader: boolean;
  largeText: boolean;
  bigText?: boolean;
  noMotion?: boolean;
}

export type PanelId = 'inventory' | 'character' | 'skills' | 'quests' | 'map' | 'crafting' | 'shop' | 'guild' | 'settings' | 'pause' | 'dialogue' | 'craft' | 'help' | 'skillpicker' | 'reputation';

export interface Settings {
  quality: 'low' | 'medium' | 'high' | 'ultra';
  cameraSens: number;
  inversion: boolean;
  music: number;
  sfx: number;
  showDamage: boolean;
  autoSave: boolean;
  showFps: boolean;
  language: string;
  uiScale: number;
  renderScale: number;
  leftHanded: boolean;
  graphics?: { quality: 'low' | 'medium' | 'high' | 'ultra'; fps: number; vsync: boolean };
  audio?: { master: number; music: number; sfx: number; voice: number };
  controls?: { cameraSens: number; inversion: boolean; touchSens: number; autoSprint: boolean; leftHanded: boolean };
  accessibility?: MobileA11y;
}

export type ToastKind = 'info' | 'good' | 'warn' | 'bad' | 'quest';

/** Enemigo objetivo (para barra superior compacta). */
/** Nombres legibles de escuelas. */
export const SCHOOL_NAMES: Record<string, string> = {
  swordsman: 'Espadachín', knight: 'Caballero', assassin: 'Asesino',
  archer: 'Arquero', arcane_archer: 'Arquero Arcano',
  mage: 'Mago Arcano', summoner: 'Invocador', necromancer: 'Nigromante',
  healer: 'Sanador', priest: 'Sacerdote',
  berserker: 'Berserker', beastmaster: 'Maestro de Bestias',
  alchemist: 'Alquimista', blacksmith: 'Herrero', enchanter: 'Encantador',
  thief: 'Ladrón', monk: 'Monje', spellblade: 'Hechicero de Combate',
};

/** Icono de elemento compacto. */
export function elemIcon(e: string): string {
  const icons: Record<string, string> = {
    physical: '⚔', fire: '🔥', water: '💧', ice: '❄', wind: '🌪',
    earth: '⛰', lightning: '⚡', light: '✦', dark: '☾',
    space: '◈', time: '⧗', gravity: '◎', nature: '🌿', spirit: '✧',
  };
  return icons[e] ?? '✦';
}

export interface MobileTargetEnemy {
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  element: string;
}

export interface MobileAdapter {
  // Core
  update(dt: number): void;
  setVitals(vitals: { name: string; level: number; hp: number; maxHp: number; mp: number; maxMp: number; xp: number; xpNext: number; gold: number; hunger: number; region: string; day: number; hour: number; heading: number; weather: string }): void;
  setSkills(slots: any[]): void;
  notify(text: string, kind: 'info' | 'good' | 'warn' | 'bad' | 'quest'): void;
  announce(text: string, assertive?: boolean): void;
  openPanel(id: string): void;
  closePanel(id: string): void;
  togglePanel(id: string): void;
  panelOpen(id: string): boolean;
  setDialogue(speaker: string, text: string, choices: { text: string; onPick?: () => void }[]): void;
  hideDialogue(): void;
  setTouchVisible(visible: boolean): void;
  isTouchMode(): boolean;
  setGameplayVisible(visible: boolean): void;
  isGameplayVisible(): boolean;
  handleLook(ev: MouseEvent | TouchEvent, dx: number, dy: number): void;
  setCameraSens(sens: number): void;
  setInversion(invert: boolean): void;
  setTouchSens(sens: number): void;
  applySettings(settings: any): void;

  // Accessibility
  accessibility?(patch: Partial<MobileA11y>): void;

  // Sprint
  setSprintActive?(active: boolean): void;

  // Navigation
  handleBack?(): boolean;

  // Inventory
  inventory(): MobileItemView[];
  useItem?(itemId: string): void;
  equip?(itemId: string): void;
  unequip?(slot: string): void;
  dropItem?(itemId: string): void;

  // Character
  character(): MobileCharacterView;
  learnedSkills(): MobileSkillSlot[];
  skills(): MobileSkillSlot[];
  learnSkill?(skillId: string): void;
  allSkills(): Array<{ id: string; name: string; icon: string; description: string; cooldown: number; cost: number; rank?: number }>;
  assignSkill?(slotIndex: number, skillId: string): void;

  // Quests
  quests(): MobileQuestView[];
  trackQuest?(questId: string): void;
  abandonQuest?(questId: string): void;

  // Map
  map(): MobileMapView;

  // Crafting
  recipes(): MobileRecipeView[];
  forgeOrders?(): MobileForgeOrderView[];
  claimForgeOrder?(orderId: string): void;
  weaponCondition?(): MobileWeaponConditionView | null;
  repairWeapon?(): void;
  craft?(recipeId: string): void;

  // Settings
  setSetting?(key: string, value: any): void;

  // Save/Load
  saveGame?(): void;
  loadGame?(): void;
  quitToMenu?(): void;

  // Shop
  shop(): { 
    npcName?: string; 
    gold?: number; 
    marketType?: string; 
    sellOnly?: boolean;
    sellPrices?: Record<string, number>;
    items?: Array<{ id: string; name: string; price: number; currency: string; stock: number; rarity?: string; level?: number; icon?: string }> 
  };
  buyItem?(itemId: string): void;
  /** Vender un objeto del inventario al mercader. */
  sellItem?(itemId: string): void;

  // Guild
  guild(): { 
    name: string; 
    rank: string; 
    reputation: number; 
    registered?: boolean;
    examStarted?: boolean;
    examReady?: boolean;
    cardName?: string;
    xp?: number;
    xpNext?: number;
    jobPoints?: number;
    contracts?: Array<{ id: string; title: string; reward: string; accepted?: boolean; progress?: number; count?: number; body?: string; gold?: number; xp?: number }>;
    jobs?: Array<{ name: string; rank: string; xp: number; next: number }>;
    members?: Array<{ name: string; role: string; level: number }>;
    perks?: Array<{ unlocked: boolean; cost: number; name: string; desc: string }>;
  };
  joinGuild?(guildId: string, cardName?: string): void;
  startGuildExam?(): void;
  acceptGuildContract?(contractId: string): void;
  donateToGuild?(amount: number): void;
  reputation(): { 
    factions?: Array<{ name: string; rank: string; rep: number }>; 
    relations?: Array<{ name: string; title?: string; value: number }> 
  };

  // Enemy target (barra superior compacta)
  targetEnemy?(): MobileTargetEnemy | null;
}
