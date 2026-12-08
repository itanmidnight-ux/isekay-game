// ============================================================================
//  ISEKAI — REBIRTH OF THE ETERNAL WORLD
//  Core type definitions shared by every system.
// ============================================================================

export type StatKey =
  | 'str' | 'dex' | 'vit' | 'int' | 'wis' | 'agi'
  | 'end' | 'per' | 'luk' | 'wil';

export const STAT_LABELS: Record<StatKey, string> = {
  str: 'Fuerza', dex: 'Destreza', vit: 'Vitalidad', int: 'Inteligencia',
  wis: 'Sabiduría', agi: 'Agilidad', end: 'Resistencia', per: 'Percepción',
  luk: 'Suerte', wil: 'Voluntad',
};

export const STAT_DESC: Record<StatKey, string> = {
  str: 'Daño físico, carga y fuerza bruta.',
  dex: 'Precisión, velocidad de ataque y armas ágiles.',
  vit: 'Vida máxima y defensa natural.',
  int: 'Poder mágico y aprendizaje de hechizos.',
  wis: 'Maná máximo, curación y resistencia mágica.',
  agi: 'Velocidad de movimiento, esquiva y regeneración.',
  end: 'Resistencia física y defensa contra estados.',
  per: 'Críticos, detección de secretos y botín.',
  luk: 'Suerte en botín, críticos raros y evitación.',
  wil: 'Resistencia a la magia mental y poder de invocación.',
};

export type ElementKey =
  | 'physical' | 'fire' | 'water' | 'ice' | 'wind' | 'earth' | 'lightning'
  | 'light' | 'dark' | 'space' | 'time' | 'gravity' | 'nature' | 'spirit';

export const ELEMENTS: Record<ElementKey, { name: string; color: number; icon: string }> = {
  physical:  { name: 'Físico',    color: 0xcfd8e6, icon: '⚔' },
  fire:      { name: 'Fuego',     color: 0xff5a2a, icon: '🔥' },
  water:     { name: 'Agua',      color: 0x2f9dff, icon: '💧' },
  ice:       { name: 'Hielo',     color: 0x9fe8ff, icon: '❄' },
  wind:      { name: 'Viento',    color: 0x8fffc4, icon: '🌪' },
  earth:     { name: 'Tierra',    color: 0xc08a4a, icon: '⛰' },
  lightning: { name: 'Rayo',      color: 0xffe14a, icon: '⚡' },
  light:     { name: 'Luz',       color: 0xfff4b8, icon: '✦' },
  dark:      { name: 'Oscuridad', color: 0x8a4dff, icon: '☾' },
  space:     { name: 'Espacio',   color: 0x59b6ff, icon: '◈' },
  time:      { name: 'Tiempo',    color: 0xd9a2ff, icon: '⧗' },
  gravity:   { name: 'Gravedad',  color: 0x9a8cff, icon: '◎' },
  nature:    { name: 'Naturaleza',color: 0x6fd85a, icon: '🌿' },
  spirit:    { name: 'Espíritu',  color: 0xa8ffe0, icon: '✧' },
};

export type SchoolKey =
  | 'swordsman' | 'knight' | 'assassin' | 'archer' | 'arcane_archer'
  | 'mage' | 'summoner' | 'necromancer' | 'healer' | 'priest'
  | 'berserker' | 'beastmaster' | 'alchemist' | 'blacksmith' | 'enchanter'
  | 'thief' | 'monk' | 'spellblade';

export interface SchoolDef {
  key: SchoolKey; name: string; desc: string; icon: string; color: string;
  primary: StatKey[]; weapon: WeaponType;
}

export type WeaponType =
  | 'sword' | 'dual' | 'greatsword' | 'spear' | 'dagger' | 'bow' | 'crossbow'
  | 'staff' | 'scythe' | 'axe' | 'hammer' | 'shield' | 'fists' | 'magic_blade';

export type SkillKind =
  | 'attack' | 'aoe' | 'projectile' | 'heal' | 'buff' | 'dash' | 'summon' | 'ultimate';

export interface SkillDef {
  id: string; name: string; school: SchoolKey; element: ElementKey;
  desc: string; icon: string;
  kind: SkillKind;
  mana: number; cooldown: number;
  power: number;          // damage multiplier of (magic or weapon power)
  range: number;          // cast / travel range in metres
  radius?: number;        // aoe radius
  duration?: number;      // buff/heal-over-time duration
  maxRank: number;
  reqLevel: number;
  reqSkill?: [string, number]; // other skill id and rank
  vfx: 'slash' | 'fire' | 'water' | 'ice' | 'wind' | 'earth' | 'lightning'
     | 'light' | 'dark' | 'space' | 'time' | 'gravity' | 'nature' | 'spirit' | 'hit';
  tags?: string[];
  passive?: boolean;
  cost?: number;          // skill points
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic' | 'divine' | 'unique';

export const RARITY: Record<Rarity, { name: string; color: string; mult: number }> = {
  common:    { name: 'Común',      color: '#b9c2cf', mult: 1.0 },
  uncommon:  { name: 'Poco común', color: '#5ddc7a', mult: 1.25 },
  rare:      { name: 'Raro',       color: '#4aa8ff', mult: 1.6 },
  epic:      { name: 'Épico',      color: '#c56bff', mult: 2.1 },
  legendary: { name: 'Legendario', color: '#ffa53a', mult: 2.8 },
  mythic:    { name: 'Mítico',     color: '#ff4d6d', mult: 3.6 },
  divine:    { name: 'Divino',     color: '#ffe98a', mult: 4.6 },
  unique:    { name: 'Único',      color: '#7dffe6', mult: 3.0 },
};

export type ItemKind =
  | 'weapon' | 'armor' | 'helmet' | 'gloves' | 'boots' | 'ring' | 'amulet'
  | 'potion' | 'material' | 'book' | 'quest' | 'relic' | 'food' | 'tool';

export type EquipSlot = 'weapon' | 'offhand' | 'armor' | 'helmet' | 'gloves' | 'boots' | 'ring' | 'amulet';

export interface ItemStats {
  str?: number; dex?: number; vit?: number; int?: number; wis?: number;
  agi?: number; end?: number; per?: number; luk?: number; wil?: number;
  hp?: number; mp?: number;
  atk?: number; def?: number; crit?: number; magic?: number;
}

export interface WeaponDef {
  type: WeaponType;
  damage: number;
  speed: number;      // attacks per second factor
  reach: number;      // metres
  scaling: StatKey;
  twoHanded?: boolean;
  projectile?: boolean;
}

export interface ItemDef {
  id: string; name: string; kind: ItemKind; rarity: Rarity;
  desc: string; icon: string; price: number;
  slot?: EquipSlot;
  stats?: ItemStats;
  weapon?: WeaponDef;
  armor?: number;
  element?: ElementKey;
  effect?: { type: 'heal' | 'mana' | 'stamina' | 'buff' | 'xp' | 'cure'; amount: number; stat?: StatKey; duration?: number };
  nutrition?: number;
  stack?: number;
  level?: number;
  tags?: string[];
  setId?: string;
  model?: string;
  color?: string;
}

export interface RecipeDef {
  id: string; result: string; qty: number;
  mats: { id: string; qty: number }[];
  station: 'forge' | 'alchemy' | 'enchant' | 'cook' | 'any';
  skill: 'blacksmith' | 'alchemist' | 'enchanter' | 'cook';
  level: number; xp: number; time: number;
}

export type EnemyBehaviour = 'melee' | 'ranged' | 'caster' | 'flyer' | 'ambush' | 'boss';

export interface EnemyDef {
  id: string; name: string; level: number; behaviour: EnemyBehaviour;
  hp: number; atk: number; def: number; speed: number; xp: number;
  element: ElementKey; weak?: ElementKey; resist?: ElementKey;
  scale: number; color: number; accent: number;
  body: 'slime' | 'humanoid' | 'beast' | 'spider' | 'skeleton' | 'dragon' | 'elemental' | 'spirit';
  loot: { id: string; chance: number; qty?: [number, number] }[];
  aggro: number; attackRange: number; attackCd: number;
  boss?: { phases: number; skills: string[] };
  tags?: string[];
  gold?: [number, number];
  region?: string;
}

export interface RegionDef {
  id: string; name: string; subtitle: string;
  center: [number, number]; radius: number;
  biome: 'temperate' | 'forest' | 'mountain' | 'desert' | 'volcanic' | 'snow' | 'plains' | 'swamp' | 'sky' | 'unknown';
  color: number; accent: number;
  danger: number; level: [number, number];
  music: 'town' | 'field' | 'forest' | 'mountain' | 'desert' | 'snow' | 'dark' | 'battle';
  weather: ('clear' | 'rain' | 'snow' | 'fog' | 'storm' | 'magic_storm')[];
  enemies: string[];
  town?: string;
  desc: string;
}

export interface ItemStack { id: string; qty: number; durability?: number; }

export interface SkillState { id: string; rank: number; xp: number; evolved?: string; }

export interface EquipSet {
  weapon?: ItemStack; offhand?: ItemStack; armor?: ItemStack; helmet?: ItemStack;
  gloves?: ItemStack; boots?: ItemStack; ring?: ItemStack; amulet?: ItemStack;
}

export interface Appearance {
  sex: 'male' | 'female' | 'neutral';
  age: number;
  height: number;       // 0.85 .. 1.12 multiplier
  build: number;        // 0.8 .. 1.2
  skin: string;
  hairStyle: number;
  hairColor: string;
  eyeColor: string;
  face: number;
  outfit: number;
  outfitColor: string;
  voice: number;
}

export interface QuestObjective {
  type: 'kill' | 'collect' | 'talk' | 'reach' | 'interact' | 'craft' | 'equip' | 'skill' | 'explore' | 'escort' | 'boss';
  target?: string;
  count?: number;
  x?: number; z?: number; radius?: number;
  label: string;
  done?: number;
}

export interface QuestDef {
  id: string; name: string; giver?: string; type: 'main' | 'side' | 'guild' | 'faction' | 'personal' | 'hidden' | 'bounty' | 'dungeon';
  level: number; desc: string; short: string;
  objectives: QuestObjective[];
  rewards: { gold?: number; xp?: number; items?: ItemStack[]; rep?: { faction: string; amount: number }[]; skillPoints?: number };
  next?: string;
  requires?: string;
  autoStart?: boolean;
  region?: string;
  dialogueStart?: string;
  dialogueEnd?: string;
  consequence?: string;
}

export interface ActiveQuest {
  id: string; objectives: { done: number }[]; started: boolean; completed: boolean;
  timer?: number; stage?: number;
}

export interface NpcDef {
  id: string; name: string; title: string; age: number;
  race: 'humano' | 'elfo' | 'enano' | 'demonio' | 'semihumano' | 'espiritu';
  role: 'merchant' | 'blacksmith' | 'innkeeper' | 'guard' | 'guildmaster' | 'mage' | 'priest' | 'alchemist' | 'villager' | 'adventurer' | 'noble' | 'trainer' | 'companion' | 'king';
  personality: string; story: string;
  town: string; home: [number, number]; work: [number, number];
  schedule: { h0: number; h1: number; place: 'home' | 'work' | 'tavern' | 'patrol' | 'market' | 'temple' | 'guild'; pos?: [number, number] }[];
  appearance: Appearance;
  shop?: string[];          // item ids
  services?: string[];      // 'shop' | 'forge' | 'alchemy' | 'guild' | 'inn' | 'train' | 'heal' | 'enchant'
  dialogue: string;         // dialogue tree id
  relationStart: number;
  companion?: boolean;
  romanceable?: boolean;
  class?: SchoolKey;
  level?: number;
  faction?: string;
  voice?: number;
  // Oficio y producción (para economía viva)
  profession?: 'blacksmith' | 'alchemist' | 'enchanter' | 'cook' | 'gatherer' | 'merchant';
  professionTier?: number;      // 1-4 (equipo que puede fabricar)
  professionStock?: Record<string, number>; // stock inicial por item id
  restockRate?: number;         // items/hora de juego
}

export interface DialogueNode {
  id: string; speaker: string; text: string;
  choices?: { text: string; next?: string; action?: string; requires?: string; gives?: string }[];
  next?: string; action?: string;
}

export interface DialogueTree {
  id: string; nodes: Record<string, DialogueNode>;
}

export interface RelationState { npc: string; value: number; met: boolean; flags: string[]; }

export interface FactionState { id: string; rep: number; rank: number; joined: boolean; }

export type JobId = 'combat' | 'smithing' | 'alchemy' | 'gathering';
export interface JobSaveState { xp: Record<JobId, number>; points: number; }
export type GuildContractType = 'kill' | 'explore' | 'collect' | 'escort' | 'bounty' | 'dungeon' | 'patrol';
export interface GuildContractSave {
  id: string; title: string; body: string; type: GuildContractType; target: string;
  count: number; progress: number; level: number; gold: number; xp: number; guildXp: number;
  day: number; region: string; accepted: boolean; completed: boolean; failed?: boolean;
  timeLimit?: number; items?: ItemStack[]; reputation?: { faction: string; amount: number }[];
}

export interface PlayerSave {
  name: string;
  appearance: Appearance;
  affinity: ElementKey;
  difficulty: 'story' | 'normal' | 'hard' | 'nightmare';
  level: number; xp: number;
  stats: Record<StatKey, number>;
  freePoints: number;
  skillPoints: number;
  skills: SkillState[];
  equipped: EquipSet;
  inventory: ItemStack[];
  gold: number;
  hp: number; mp: number;
  hunger?: number;
  position: [number, number, number];
  rotation: number;
  guildRank: number; guildXp: number; guildId: string;
  guildCardName?: string;
  guildExamPassed?: boolean;
  guildExamStarted?: boolean;
  guildExamBaselineKills?: number;
  factions: FactionState[];
  quests: { active: ActiveQuest[]; completed: string[]; failed: string[] };
  relations: RelationState[];
  companions: string[];
  discovered: string[];
  codex: string[];
  playTime: number;
  day: number; hour: number;
  blessings: string[]; talents: string[];
  passives: string[];
  deaths: number; kills: number;
  defeatedBosses?: string[];
  jobs?: JobSaveState;
  guildContracts?: GuildContractSave[];
  forgeOrders?: { id: string; recipeId: string; quantity: number; laborCost: number; createdAt: number; readyAt: number; status: 'working' | 'ready' | 'claimed' }[];
  unlockedRecipes: string[];
  ownedHomes: string[];
  homeStorage?: Record<string, ItemStack[]>;
  story: string;
  flags: string[];
  weather?: string;
  worldState?: {
    gameTime: number;
    lastRaidAt?: number;
    villageRaid?: {
      active?: { id: string; townId: string; startedAt: number; resolveAt: number; remaining: number };
      damagedVillages: { townId: string; severity: number }[];
    };
    companionReturns?: { id: string; position: [number, number, number] }[];
    mines?: { id: string; respawnAt: number }[];
    doors: { id: string; isOpen: boolean; isLocked: boolean; requiredKey?: string }[];
    npcs: { id: string; position: [number, number, number]; rotation: number; intent: string; activity: string }[];
    loot: { id: string; qty: number; position: [number, number, number]; age: number }[];
    dungeon?: {
      id: string;
      floor: number;
      cleared: boolean;
      secretChestClaimed?: boolean;
      checkpointActivated?: boolean;
      playerPosition: [number, number, number];
      playerRotation: number;
      returnPosition: [number, number, number];
      returnRotation: number;
    };
  };
}

export interface Settings {
  quality: 'low' | 'medium' | 'high' | 'ultra';
  cameraSens: number;
  inversion: boolean;
  music: number; sfx: number;
  showDamage: boolean;
  autoSave: boolean;
  leftHanded: boolean;
  uiScale: number;
  renderScale: number;
  showFps: boolean;
  language: 'es' | 'en';
}

export interface SaveSlot {
  id: number; name: string; level: number; playTime: number; date: number;
  region: string; data?: PlayerSave; version: number; checksum?: string;
  codec?: 'gzip'; payload?: ArrayBuffer;
}

export const GAME_VERSION = 5;
