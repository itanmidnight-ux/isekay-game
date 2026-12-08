import type { PlayerSave, Settings, SaveSlot, Appearance, StatKey } from '../data/types';
import { GAME_VERSION } from '../data/types';

const DB_NAME = 'isekai_eternal';
const DB_VER = 2;
const STORE = 'saves';
const META = 'meta';
export const SAVE_SLOT_COUNT = 3;
let db: IDBDatabase | null = null;
let memory: Record<string, any> = {};
let usingFallback = false;

function openDB(): Promise<IDBDatabase | null> {
  if (db) return Promise.resolve(db);
  return new Promise((resolve) => {
    try {
      if (!('indexedDB' in window)) { usingFallback = true; resolve(null); return; }
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
        if (!d.objectStoreNames.contains(META)) d.createObjectStore(META);
      };
      req.onsuccess = () => { db = req.result; resolve(db); };
      req.onerror = () => { usingFallback = true; resolve(null); };
      req.onblocked = () => { usingFallback = true; resolve(null); };
    } catch { usingFallback = true; resolve(null); }
  });
}

async function idbPut(store: string, key: string, val: any) {
  const d = await openDB();
  if (!d) { memory[store + ':' + key] = val; try { localStorage.setItem(store + ':' + key, JSON.stringify(val)); } catch {} return; }
  return new Promise<void>((res) => {
    const tx = d.transaction(store, 'readwrite');
    tx.objectStore(store).put(val, key);
    tx.oncomplete = () => res();
    tx.onerror = () => { memory[store + ':' + key] = val; res(); };
  });
}

async function idbGet(store: string, key: string): Promise<any> {
  const d = await openDB();
  if (!d) {
    if (memory[store + ':' + key] !== undefined) return memory[store + ':' + key];
    try { const s = localStorage.getItem(store + ':' + key); return s ? JSON.parse(s) : undefined; } catch { return undefined; }
  }
  return new Promise((res) => {
    try {
      const tx = d.transaction(store, 'readonly');
      const r = tx.objectStore(store).get(key);
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(undefined);
    } catch { res(undefined); }
  });
}

async function idbDel(store: string, key: string) {
  const d = await openDB();
  if (!d) { delete memory[store + ':' + key]; try { localStorage.removeItem(store + ':' + key); } catch {} return; }
  return new Promise<void>((res) => {
    const tx = d.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => res();
    tx.onerror = () => res();
  });
}

export class SaveManager {
  autoTimer = 0;
  lastSave = 0;
  fallback = false;

  async init() { await openDB(); this.fallback = usingFallback; }

  async saveGame(slot: number, data: PlayerSave, meta?: { region?: string }) {
    if (!isValidSlot(slot)) return false;
    return this.writeSave('slot_' + slot, slot, data, meta);
  }

  async saveAuto(data: PlayerSave, meta?: { region?: string }) {
    return this.writeSave('autosave', 0, data, meta);
  }

  private async writeSave(key: string, id: number, data: PlayerSave, meta?: { region?: string }) {
    const date = Date.now();
    const database = await openDB();
    const encoded = database ? await encodePlayerSave(data) : { data };
    const payload: SaveSlot = {
      id, name: data.name, level: data.level, playTime: data.playTime,
      date, region: meta?.region || 'Aldoria', ...encoded, version: GAME_VERSION,
      checksum: saveChecksum(data),
    };
    await idbPut(STORE, key, payload);
    await idbPut(META, 'last', { slot: id, date });
    this.lastSave = date;
    return true;
  }

  async loadGame(slot: number): Promise<PlayerSave | null> {
    if (!isValidSlot(slot)) return null;
    return this.loadKey('slot_' + slot);
  }

  async loadAuto(): Promise<PlayerSave | null> {
    const autosave = await this.loadKey('autosave');
    if (autosave) return autosave;
    // Legacy releases stored autosaves in manual slot 1.
    const legacy = await this.loadGame(1);
    if (legacy) await this.saveAuto(legacy);
    return legacy;
  }

  private async loadKey(key: string): Promise<PlayerSave | null> {
    const s: SaveSlot | undefined = await idbGet(STORE, key);
    if (!s) return null;
    const data = await decodePlayerSave(s);
    if (!data || (s.checksum && s.checksum !== saveChecksum(data))) return null;
    return migrate(data, s.version || 1);
  }

  async listSlots(): Promise<SaveSlot[]> {
    const out: SaveSlot[] = [];
    for (let i = 1; i <= SAVE_SLOT_COUNT; i++) {
      const s = await idbGet(STORE, 'slot_' + i);
      if (s) out.push(s);
    }
    return out;
  }

  async deleteSlot(slot: number) {
    if (!isValidSlot(slot)) return false;
    await idbDel(STORE, 'slot_' + slot);
    return true;
  }

  async saveSettings(s: Settings) { await idbPut(META, 'settings', s); }
  async loadSettings(): Promise<Settings | null> { return (await idbGet(META, 'settings')) || null; }

  async saveMeta(k: string, v: any) { await idbPut(META, k, v); }
  async loadMeta(k: string) { return await idbGet(META, k); }

  exportSave(data: PlayerSave): string {
    return JSON.stringify({ v: GAME_VERSION, data }, null, 0);
  }
  importSave(text: string): PlayerSave | null {
    try {
      const o = JSON.parse(text);
      const d = o.data || o;
      if (!d || !d.stats) return null;
      return migrate(d, o.v || 1);
    } catch { return null; }
  }
}

function isValidSlot(slot: number) {
  return Number.isInteger(slot) && slot >= 1 && slot <= SAVE_SLOT_COUNT;
}

export function saveChecksum(data: PlayerSave) {
  const serialized = JSON.stringify(data);
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i++) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export async function encodePlayerSave(data: PlayerSave): Promise<Pick<SaveSlot, 'data' | 'codec' | 'payload'>> {
  if (typeof CompressionStream === 'undefined') return { data };
  try {
    const json = JSON.stringify(data);
    const compressed = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    return { codec: 'gzip', payload: compressed };
  } catch {
    // Older WebViews may expose the API but fail to initialize its codec.
    return { data };
  }
}

export async function decodePlayerSave(slot: SaveSlot): Promise<PlayerSave | null> {
  if (slot.data) return slot.data;
  if (slot.codec !== 'gzip' || !slot.payload || slot.payload.byteLength > 4 * 1024 * 1024 || typeof DecompressionStream === 'undefined') return null;
  try {
    const decompressed = await new Response(new Blob([slot.payload]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    if (decompressed.length > 8 * 1024 * 1024) return null;
    const data: unknown = JSON.parse(decompressed);
    return data && typeof data === 'object' ? data as PlayerSave : null;
  } catch {
    return null;
  }
}

function migrate(d: any, v: number): PlayerSave {
  d = migrateLegacyIds(d);
  // Forward-compatible defaults for every field.
  d.stats = d.stats || {};
  const defs: Record<string, number> = { str: 5, dex: 5, vit: 5, int: 5, wis: 5, agi: 5, end: 5, per: 5, luk: 5, wil: 5 };
  for (const k in defs) if (typeof d.stats[k] !== 'number') d.stats[k] = defs[k];
  d.skills = d.skills || [];
  d.inventory = d.inventory || [];
  d.equipped = d.equipped || {};
  const legacyWeaponDurability = d.weaponDurability && typeof d.weaponDurability === 'object' && !Array.isArray(d.weaponDurability)
    ? d.weaponDurability : {};
  if (Array.isArray(d.inventory)) for (const stack of d.inventory) {
    if (!stack || typeof stack !== 'object') continue;
    if (Number.isFinite(stack.durability)) stack.durability = Math.max(0, Math.min(100, stack.durability));
    else delete stack.durability;
  }
  if (d.equipped.weapon && typeof d.equipped.weapon === 'object') {
    const weapon = d.equipped.weapon;
    const value = Number.isFinite(weapon.durability) ? weapon.durability : legacyWeaponDurability[weapon.id];
    weapon.durability = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 100;
  }
  delete d.weaponDurability;
  d.gold = d.gold ?? 120;
  d.quests = d.quests || { active: [], completed: [], failed: [] };
  d.relations = d.relations || [];
  d.discovered = d.discovered || [];
  d.codex = d.codex || [];
  d.flags = d.flags || [];
  d.blessings = d.blessings || [];
  d.talents = d.talents || [];
  d.passives = d.passives || [];
  d.factions = d.factions || [];
  d.companions = d.companions || [];
  d.unlockedRecipes = d.unlockedRecipes || [];
  d.ownedHomes = d.ownedHomes || [];
  d.homeStorage = d.homeStorage && typeof d.homeStorage === 'object' && !Array.isArray(d.homeStorage)
    ? Object.fromEntries(Object.entries(d.homeStorage).map(([homeId, stacks]) => [homeId,
      Array.isArray(stacks) ? stacks.filter((stack: any) => typeof stack?.id === 'string' && Number.isFinite(stack.qty) && stack.qty > 0)
        .map((stack: any) => ({ id: stack.id, qty: Math.floor(stack.qty) })) : [],
    ])) : {};
  d.freePoints = d.freePoints ?? 0;
  d.skillPoints = d.skillPoints ?? 0;
  d.hp = d.hp ?? 100; d.mp = d.mp ?? 50;
  d.level = d.level ?? 1; d.xp = d.xp ?? 0;
  d.position = d.position || [0, 3, 10];
  d.rotation = d.rotation ?? 0;
  d.day = d.day ?? 1; d.hour = d.hour ?? 8;
  d.playTime = d.playTime ?? 0;
  d.kills = d.kills ?? 0; d.deaths = d.deaths ?? 0;
  d.defeatedBosses = Array.isArray(d.defeatedBosses) ? d.defeatedBosses.filter((id: unknown) => typeof id === 'string') : [];
  const jobs = d.jobs && typeof d.jobs === 'object' ? d.jobs : {};
  const jobXp = jobs.xp && typeof jobs.xp === 'object' ? jobs.xp : {};
  d.jobs = {
    xp: Object.fromEntries(['combat', 'smithing', 'alchemy', 'gathering'].map(job => {
      const xp = Number(jobXp[job]);
      return [job, Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0];
    })),
    points: Number.isFinite(jobs.points) ? Math.max(0, Math.floor(jobs.points)) : 0,
  };
  d.guildContracts = Array.isArray(d.guildContracts) ? d.guildContracts.filter((contract: unknown) => {
    if (!contract || typeof contract !== 'object') return false;
    const candidate = contract as Record<string, unknown>;
    return typeof candidate.id === 'string' && typeof candidate.target === 'string' &&
      ['kill', 'explore', 'collect', 'escort', 'bounty', 'dungeon', 'patrol'].includes(String(candidate.type));
  }) : [];
  d.forgeOrders = Array.isArray(d.forgeOrders) ? d.forgeOrders.filter((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return false;
    const order = entry as Record<string, unknown>;
    return typeof order.id === 'string' && typeof order.recipeId === 'string' &&
      Number.isInteger(order.quantity) && Number.isFinite(order.readyAt) &&
      ['working', 'ready', 'claimed'].includes(String(order.status));
  }) : [];
  d.guildRank = d.guildRank ?? 0; d.guildXp = d.guildXp ?? 0;
  d.hunger = Number.isFinite(d.hunger) ? Math.max(0, Math.min(100, d.hunger)) : 100;
  d.guildId = typeof d.guildId === 'string' ? d.guildId : '';
  d.guildCardName = typeof d.guildCardName === 'string' ? d.guildCardName.slice(0, 24) : undefined;
  d.guildExamStarted = d.guildExamStarted === true;
  d.guildExamPassed = d.guildExamPassed === true;
  d.guildExamBaselineKills = Number.isFinite(d.guildExamBaselineKills) ? Math.max(0, Math.floor(d.guildExamBaselineKills)) : undefined;
  d.story = d.story || 'prologue';
  d.difficulty = d.difficulty || 'normal';
  d.affinity = d.affinity || 'fire';
  d.appearance = d.appearance || defaultAppearance();
  const worldState = d.worldState && typeof d.worldState === 'object' ? d.worldState : {};
  d.worldState = {
    ...worldState,
    gameTime: Number.isFinite(worldState.gameTime) ? Math.max(0, worldState.gameTime) : 0,
    doors: Array.isArray(worldState.doors) ? worldState.doors : [],
    npcs: migrateNpcSnapshots(worldState.npcs),
    loot: Array.isArray(worldState.loot) ? worldState.loot : [],
  };
  return d as PlayerSave;
}

function migrateNpcSnapshots(value: unknown): NonNullable<PlayerSave['worldState']>['npcs'] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): NonNullable<PlayerSave['worldState']>['npcs'] => {
    if (!entry || typeof entry !== 'object') return [];
    const npc = entry as Record<string, unknown>;
    const position = npc.position;
    if (typeof npc.id !== 'string' || !Array.isArray(position) || position.length !== 3 ||
      !position.every(point => typeof point === 'number' && Number.isFinite(point))) return [];
    return [{
      id: npc.id,
      position: position as [number, number, number],
      rotation: typeof npc.rotation === 'number' && Number.isFinite(npc.rotation) ? npc.rotation : 0,
      intent: typeof npc.intent === 'string' ? npc.intent : '',
      activity: typeof npc.activity === 'string' ? npc.activity : 'idle',
    }];
  });
}

const LEGACY_ID_ALIASES: Record<string, string> = {
  'ráfaga_viento': 'rafaga_viento',
  'golpe_crítico_fuerza': 'golpe_critico_fuerza',
  'grito_épico': 'grito_epico',
  'lobo_épico': 'lobo_epico',
  'jabalí_salvaje': 'jabali_salvaje',
  'águila_tormenta': 'aguila_tormenta',
  'guardián_bosque': 'guardian_bosque',
  'dragón_mediano': 'dragon_mediano',
  'dragón_anciano': 'dragon_anciano',
  'señal_caza': 'senal_caza',
};

export function migrateLegacyIds(value: unknown): unknown {
  if (typeof value === 'string') return LEGACY_ID_ALIASES[value] ?? value;
  if (Array.isArray(value)) return value.map(migrateLegacyIds);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [LEGACY_ID_ALIASES[key] ?? key, migrateLegacyIds(entry)]));
  }
  return value;
}

export function defaultAppearance(): Appearance {
  return {
    sex: 'neutral', age: 18, height: 1.0, build: 1.0,
    skin: '#f2c9a6', hairStyle: 0, hairColor: '#2b2230',
    eyeColor: '#4aa8ff', face: 0, outfit: 0, outfitColor: '#3b4a6b', voice: 0,
  };
}

export function defaultStats(): Record<StatKey, number> {
  return { str: 5, dex: 5, vit: 5, int: 5, wis: 5, agi: 5, end: 5, per: 5, luk: 5, wil: 5 };
}

export function newPlayer(name: string): PlayerSave {
  return {
    name, appearance: defaultAppearance(), affinity: 'fire', difficulty: 'normal',
    level: 1, xp: 0, stats: defaultStats(), freePoints: 5, skillPoints: 3,
    skills: [{ id: 'golpe_basico', rank: 1, xp: 0 }],
    equipped: {}, inventory: [
      { id: 'pocion_menor', qty: 3 }, { id: 'pan_duro', qty: 2 }, { id: 'racion_viajero', qty: 1 },
    ],
    gold: 120, hp: 120, mp: 60, hunger: 100, position: [0, 2, 14], rotation: 0,
    guildRank: 0, guildXp: 0, guildId: '',
    factions: [
      { id: 'aventureros', rep: 0, rank: 0, joined: false },
      { id: 'magos', rep: 0, rank: 0, joined: false },
      { id: 'comerciantes', rep: 0, rank: 0, joined: false },
      { id: 'cazadores', rep: 0, rank: 0, joined: false },
      { id: 'guardia', rep: 0, rank: 0, joined: false },
      { id: 'ladrones', rep: 0, rank: 0, joined: false },
      { id: 'demonios', rep: 0, rank: 0, joined: false },
    ],
    quests: { active: [], completed: [], failed: [] },
    relations: [], companions: [], discovered: ['aldoria'], codex: [],
    playTime: 0, day: 1, hour: 8, blessings: [], talents: [], passives: [],
    deaths: 0, kills: 0, defeatedBosses: [], unlockedRecipes: [], ownedHomes: [], homeStorage: {},
    story: 'prologue', flags: [],
  };
}
