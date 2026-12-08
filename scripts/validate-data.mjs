import { ITEMS, RECIPES } from '../src/data/items.ts';
import { SKILLS } from '../src/data/skills.ts';
import { ENEMIES } from '../src/data/enemies.ts';
import { NPCS } from '../src/data/npcs.ts';
import { QUESTS } from '../src/data/quests.ts';
import { REGIONS, POIS } from '../src/data/regions.ts';
import { DUNGEONS } from '../src/data/dungeons.ts';
import { FACTIONS, GUILDS } from '../src/data/guilds.ts';
import { newPlayer } from '../src/core/Save.ts';
import { Town } from '../src/world/Town.ts';
import { WILDLIFE_HUNTING } from '../src/game/WildlifeCombat.ts';

const errors = [];
const interiorKinds = new Set(['castle', 'shop', 'smith', 'guild', 'inn', 'temple', 'chapel', 'barn', 'warehouse', 'alchemy', 'house']);
const buildingIds = new Set();
for (const town of Town.specs()) {
  const kindCounts = new Map();
  for (const building of town.buildings) {
    const serial = (kindCounts.get(building.kind) ?? 0) + 1;
    kindCounts.set(building.kind, serial);
    const id = `${town.id}_${building.kind}${serial}`;
    if (!/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(id)) errors.push(`building has invalid id: ${id}`);
    if (buildingIds.has(id)) errors.push(`duplicate building id: ${id}`);
    if (!interiorKinds.has(building.kind)) errors.push(`building ${id} has no supported interior: ${building.kind}`);
    buildingIds.add(id);
  }
  if (town.style === 'port') {
    const id = `${town.id}_warehouse1`;
    if (!interiorKinds.has('warehouse')) errors.push(`building ${id} has no supported interior`);
    if (buildingIds.has(id)) errors.push(`duplicate building id: ${id}`);
    buildingIds.add(id);
  }
}
const catalogs = {
  item: ITEMS,
  recipe: RECIPES,
  skill: SKILLS,
  enemy: ENEMIES,
  npc: NPCS,
  quest: QUESTS,
  region: REGIONS,
  poi: POIS,
  dungeon: Object.values(DUNGEONS),
  faction: FACTIONS,
  guild: GUILDS,
};
const ids = {};

for (const [kind, entries] of Object.entries(catalogs)) {
  const seen = new Set();
  ids[kind] = new Set();
  for (const entry of entries) {
    if (!entry.id || !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(entry.id)) {
      errors.push(`${kind} has invalid ASCII snake_case id: ${entry.id ?? '(missing)'}`);
    }
    if (seen.has(entry.id)) errors.push(`${kind} has duplicate id: ${entry.id}`);
    seen.add(entry.id);
    ids[kind].add(entry.id);
  }
}

for (const [kind, profile] of Object.entries(WILDLIFE_HUNTING)) {
  if (!Number.isFinite(profile.hp) || profile.hp <= 0 || !Number.isFinite(profile.xp) || profile.xp < 0) {
    errors.push(`wildlife ${kind} has invalid hunting stats`);
  }
  for (const drop of profile.drops) {
    ref('item', drop.id, `wildlife ${kind} drop`);
    if (drop.chance < 0 || drop.chance > 1 || drop.min < 1 || drop.max < drop.min) {
      errors.push(`wildlife ${kind} has invalid drop range for ${drop.id}`);
    }
  }
}

function ref(kind, id, source) {
  if (id && !ids[kind]?.has(id)) errors.push(`${source} references missing ${kind}: ${id}`);
}

const townIds = new Set([
  ...REGIONS.map(region => region.town).filter(Boolean),
  ...POIS.filter(poi => poi.kind === 'town').map(poi => poi.id),
]);
for (const region of REGIONS) {
  if (region.town && !townIds.has(region.town)) errors.push(`region ${region.id} references missing town: ${region.town}`);
  if (!(region.radius > 0) || region.level[0] < 1 || region.level[1] < region.level[0]) {
    errors.push(`region ${region.id} has invalid radius or level range`);
  }
}

for (const npc of NPCS) {
  if (!townIds.has(npc.town)) errors.push(`NPC ${npc.id} references missing town: ${npc.town}`);
  for (const [label, point] of [['home', npc.home], ['work', npc.work]]) {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
      errors.push(`NPC ${npc.id} has invalid ${label} coordinates`);
    }
  }
  for (const [index, entry] of npc.schedule.entries()) {
    if (!Number.isFinite(entry.h0) || !Number.isFinite(entry.h1) || entry.h0 < 0 || entry.h0 >= 24 || entry.h1 < 0 || entry.h1 > 24) {
      errors.push(`NPC ${npc.id} schedule ${index} has invalid hours`);
    }
    if (entry.pos && (!Array.isArray(entry.pos) || entry.pos.length !== 2 || !entry.pos.every(Number.isFinite))) {
      errors.push(`NPC ${npc.id} schedule ${index} has invalid position`);
    }
  }
}

const initialSave = newPlayer('Data validation');
if (initialSave.hunger !== 100) errors.push('new player must start fully fed');
for (const food of ITEMS.filter(item => item.kind === 'food')) {
  if (!Number.isFinite(food.nutrition) || food.nutrition <= 0 || food.nutrition > 100) errors.push(`food ${food.id} has invalid nutrition`);
}
const initialFactionIds = initialSave.factions.map(faction => faction.id);
if (new Set(initialFactionIds).size !== initialFactionIds.length) errors.push('new player has duplicate faction states');
for (const faction of FACTIONS) {
  if (!initialFactionIds.includes(faction.id)) errors.push(`new player is missing faction state: ${faction.id}`);
}

for (const skill of SKILLS) ref('skill', skill.reqSkill?.[0], `skill ${skill.id}`);
for (const item of ITEMS) {
  for (const material of item.tags ?? []) {
    if (material.startsWith('item:')) ref('item', material.slice(5), `item ${item.id}`);
  }
}
for (const recipe of RECIPES) {
  ref('item', recipe.result, `recipe ${recipe.id} result`);
  for (const material of recipe.mats) ref('item', material.id, `recipe ${recipe.id}`);
}
for (const enemy of ENEMIES) {
  for (const drop of enemy.loot) ref('item', drop.id, `enemy ${enemy.id} loot`);
  // Boss moves are an enemy-only namespace. Their executable registry belongs
  // with the Phase 4/5 AI work; require stable IDs in the interim.
  for (const move of enemy.boss?.skills ?? []) {
    if (!/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(move)) errors.push(`enemy ${enemy.id} has invalid boss move id: ${move}`);
  }
}
for (const region of REGIONS) {
  for (const enemy of region.enemies) ref('enemy', enemy, `region ${region.id}`);
}
for (const poi of POIS) {
  ref('region', poi.region, `POI ${poi.id}`);
  ref('dungeon', poi.dungeon, `POI ${poi.id}`);
}
for (const dungeon of Object.values(DUNGEONS)) {
  for (const enemy of dungeon.enemies) ref('enemy', enemy, `dungeon ${dungeon.id}`);
  ref('enemy', dungeon.boss, `dungeon ${dungeon.id} boss`);
}
for (const npc of NPCS) {
  ref('faction', npc.faction, `NPC ${npc.id}`);
  for (const item of npc.shop ?? []) ref('item', item, `NPC ${npc.id} shop`);
  for (const item of Object.keys(npc.professionStock ?? {})) ref('item', item, `NPC ${npc.id} stock`);
}
for (const quest of QUESTS) {
  ref('npc', quest.giver, `quest ${quest.id} giver`);
  ref('quest', quest.requires, `quest ${quest.id} prerequisite`);
  ref('quest', quest.next, `quest ${quest.id} next`);
  ref('region', quest.region, `quest ${quest.id}`);
  for (const item of quest.rewards.items ?? []) ref('item', item.id, `quest ${quest.id} reward`);
  for (const reward of quest.rewards.rep ?? []) ref('faction', reward.faction, `quest ${quest.id} reputation`);
  for (const objective of quest.objectives) {
    if (objective.type === 'reach' && (!Number.isFinite(objective.x) || !Number.isFinite(objective.z))) {
      errors.push(`quest ${quest.id} reach objective has invalid coordinates`);
    }
    if (!objective.target) continue;
    const targetKind = {
      kill: 'enemy', boss: 'enemy', collect: 'item', talk: 'npc', craft: 'recipe',
      equip: 'item', skill: 'skill', explore: 'poi', interact: 'poi',
    }[objective.type];
    if (targetKind) ref(targetKind, objective.target, `quest ${quest.id} ${objective.type}`);
  }
}
for (const guild of GUILDS) ref('faction', guild.faction, `guild ${guild.id}`);

if (errors.length) {
  console.error(`Data validation failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Data validation passed: ${Object.entries(catalogs).map(([kind, entries]) => `${entries.length} ${kind}`).join(', ')}.`);
}
