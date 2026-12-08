import { finishSurface, generateSurfaceMaps } from '../src/render/TextureGen.ts';
import { CARAVAN_ROUTES } from '../src/data/caravanRoutes.ts';
import { Caravans, caravanPath, caravanSample } from '../src/game/Caravans.ts';
import { sweepMovement } from '../src/core/SweptMovement.ts';
import assert from 'node:assert/strict';
import { GameLoop } from '../src/core/GameLoop.ts';
import { SpatialGrid } from '../src/core/SpatialGrid.ts';
import { migrateLegacyIds, newPlayer, saveChecksum, SAVE_SLOT_COUNT, SaveManager, encodePlayerSave, decodePlayerSave } from '../src/core/Save.ts';
import { EntityComponent, EntityStore } from '../src/core/ECS.ts';
import { worldSectorRng, worldSectorSeed, mulberry32, hash } from '../src/core/MathUtils.ts';
import { beginGuildExam, guildExamReady, registerAtGuild } from '../src/systems/GuildRegistration.ts';
import { ForgeOrderSystem } from '../src/systems/ForgeOrders.ts';
import { ITEMS, RECIPES } from '../src/data/items.ts';
import { GAME_VERSION } from '../src/data/types.ts';
import { SurvivalSystem } from '../src/systems/Survival.ts';
import { DungeonRoom, dungeonFloorBlueprint, dungeonFloorTheme } from '../src/game/Dungeon.ts';
import { dungeonEncounterLevel, dungeonFloorLevelRange, scaleDungeonRewards } from '../src/systems/DungeonProgression.ts';
import { DUNGEONS } from '../src/data/dungeons.ts';
import { regionAt } from '../src/data/regions.ts';
import { ALDORIA_SETTLEMENTS } from '../src/data/aldoriaSettlements.ts';
import { POIS } from '../src/data/regions.ts';
import { awakenSealedGift, ADVANCED_SKILL_POINTS, BASIC_SKILL_POINTS, createCreatorState, creatorToPlayer } from '../src/game/Creator.ts';
import { nearestRaidSettlement, raidDue, raidSpawnPoints, VillageRaidManager, VILLAGE_RAID_INTERVAL } from '../src/systems/VillageRaids.ts';
import { VillageAftermath } from '../src/game/VillageAftermath.ts';
import { villageReconstructionChoice } from '../src/systems/VillageReconstruction.ts';
import { enemyCanSeeByFacing, isSceneObjectVisible, nearestVisibleEnemyTarget } from '../src/game/EnemyTargeting.ts';
import { acceptsTouchRelease, responsivePadScale, UNIFIED_PAD_LAYOUT } from '../src/ui/mobile/UnifiedPad.ts';
import { enemyAttackImpact, enemyAttackStyle, enemyAttackWindup, enemyBossPhase, enemyImpactRange, enemyTelegraphRadius } from '../src/systems/EnemyAttacks.ts';
import { createDoorFromBuilding, doorPromptState } from '../src/game/DoorSystem.ts';
import { dateAvailableToday, romanceStage, RomanceSystem } from '../src/systems/Romance.ts';
import { locomotionProfile, terrainSpeedMultiplier } from '../src/systems/Locomotion.ts';
import { npcRoutineWorldPoints } from '../src/game/NpcLocation.ts';
import { npcScheduleAt } from '../src/game/NpcAI.ts';
import { enemyAppearance } from '../src/game/EnemyAppearance.ts';
import { resolveNpcStep } from '../src/game/NpcMovement.ts';
import { hasNpcLineOfSight } from '../src/game/NpcCombat.ts';
import { applyWildlifeDamage, WILDLIFE_HUNTING } from '../src/game/WildlifeCombat.ts';
import { ENEMIES } from '../src/data/enemies.ts';
import { NPCS } from '../src/data/npcs.ts';
import { companionRecruitmentResult } from '../src/systems/CompanionParty.ts';
import { companionCombatProfile } from '../src/systems/CompanionCombat.ts';
import { Progression } from '../src/game/Progression.ts';
import { CombatSystem, getsAdventurerKillRewards, resolveCombatCredit } from '../src/game/Combat.ts';
import { worldQualityProfile, worldSectorQueue } from '../src/game/WorldStreaming.ts';
import { SKILLS } from '../src/data/skills.ts';
import { RpgSystems } from '../src/systems/RpgSystems.ts';
import { MiningSystem } from '../src/game/Mining.ts';
import { InteriorManager, exitDoorBlocks, resolveInteriorKind, stepDoorProgress } from '../src/game/InteriorManager.ts';
import { DoorPanel } from '../src/world/DoorPanel.ts';
import { Town } from '../src/world/Town.ts';
import { DUNGEON_INTERACTION_RADIUS, DUNGEON_THRESHOLD_OFFSET_Z, nearestDungeonThreshold } from '../src/world/DungeonAccess.ts';
import { ViewModel, weaponStrikeMotion } from '../src/game/ViewModel.ts';
import { blockDamageMultiplier, elementalDamageMultiplier, physicalDamage, weaponAttackCooldown } from '../src/game/Player.ts';
import { practiceLearnedSkill, skillTrainingQuote } from '../src/systems/SkillTraining.ts';
import { HomeStorageSystem, homePurchasePrice } from '../src/systems/HomeStorage.ts';
import { InventorySystem } from '../src/systems/Inventory.ts';
import { MAX_WEAPON_CONDITION, repairWeapon, wearWeapon, weaponCondition, weaponPowerMultiplier, weaponRepairCost } from '../src/systems/WeaponCondition.ts';
import { royalAudienceRequirements, royalDebriefReady } from '../src/systems/RoyalAudience.ts';
import { citizenGreeting, citizenResponse } from '../src/systems/CitizenDialogue.ts';
import { NpcActors } from '../src/game/NpcActors.ts';
import { npcEyeOpenness } from '../src/game/NpcAppearance.ts';
import { createAmbientCitizen } from '../src/game/CitizenRoster.ts';
import { canResolveEnding, endingNpcReaction, endingOptions } from '../src/systems/Endings.ts';
import { QUESTS } from '../src/data/quests.ts';
import { QuestSystem } from '../src/systems/Quest.ts';
import { getDetailTexture } from '../src/render/Materials.ts';
import { creatureAssetForEnemyId, raceAssetForNpc } from '../src/loaders/CreatureAssets.ts';
import { disposeTintedGLBMaterials, tintGLBModel } from '../src/loaders/GLBLoader.ts';
import * as THREE from 'three';
import { bridgeGroup, dungeonEntrance, house, pineTree, broadTree, riverSegment, waterPlane } from '../src/world/Build.ts';
import { advanceWorldClock, REAL_SECONDS_PER_GAME_HOUR, solarLightState, weatherAt } from '../src/game/Atmosphere.ts';
import { ENEMY_GLB_REGISTRY } from '../src/loaders/EnemyGLBRegistry.ts';
import { access } from 'node:fs/promises';

const dawnStart = advanceWorldClock(6, 0);
const halfDay = advanceWorldClock(dawnStart.hour, 15 * 60);
const fullDay = advanceWorldClock(dawnStart.hour, 30 * 60);
assert.equal(halfDay.hour, 18, 'daylight must last exactly 15 real minutes');
assert.equal(fullDay.hour, 6, 'night must last exactly 15 real minutes');
assert.equal(fullDay.days, 1);
assert.equal(REAL_SECONDS_PER_GAME_HOUR, 75);
assert.equal(solarLightState(12).sunIntensity > 2, true);
assert.equal(solarLightState(0).sunIntensity, 0, 'sun must be below the horizon at midnight');
assert.equal(solarLightState(0).moonIntensity > 0, true);
const sampleRegion = { id: 'smoke_region', weather: ['clear', 'rain', 'storm'] };
assert.deepEqual(weatherAt(sampleRegion, 480), weatherAt(sampleRegion, 480), 'weather is deterministic for region and time');
assert.equal(creatureAssetForEnemyId('goblin_chaman')?.path, 'assets/Creatures/exports/GoblinRaider.glb');
assert.equal(creatureAssetForEnemyId('orco_elite')?.path, 'assets/Creatures/exports/OrcWarrior.glb');
assert.equal(creatureAssetForEnemyId('esqueleto_arquero')?.path, 'assets/Creatures/exports/SkeletonWarrior.glb');
assert.equal(creatureAssetForEnemyId('jabali_salvaje')?.path, 'assets/Creatures/exports/WildBoar.glb');
assert.equal(creatureAssetForEnemyId('aguila_tormenta')?.path, 'assets/Creatures/exports/StormEagle.glb');
assert.equal(creatureAssetForEnemyId('slime_rojo')?.path, 'assets/Creatures/exports/SlimeGreen.glb');
assert.equal(creatureAssetForEnemyId('arania_gigante')?.path, 'assets/Creatures/exports/CaveSpider.glb');
assert.equal(creatureAssetForEnemyId('reina_arana')?.path, 'assets/Creatures/exports/CaveSpider.glb');
assert.equal(creatureAssetForEnemyId('golem_piedra')?.path, 'assets/Creatures/exports/StoneGolem.glb');
assert.equal(creatureAssetForEnemyId('dragon_anciano')?.path, 'assets/Creatures/exports/YoungDragon.glb');
assert.equal(creatureAssetForEnemyId('senor_demonio')?.path, 'assets/Creatures/exports/DemonLord.glb');
assert.equal(ENEMIES.find(enemy => enemy.id === 'senor_demonio')?.boss?.phases, 3, 'Demon King fight has three readable phases');
assert.equal(creatureAssetForEnemyId('unknown_creature'), undefined, 'uncovered species keep their procedural fallback');
assert.ok(Object.keys(ENEMY_GLB_REGISTRY).length > 30, 'enemy registry covers common species and bosses');
for (const asset of Object.values(ENEMY_GLB_REGISTRY)) await access(asset.path);
{
  const sharedMaterial = new THREE.MeshStandardMaterial({ color: 0x808080 });
  const source = new THREE.Group();
  source.add(new THREE.Mesh(new THREE.BoxGeometry(), sharedMaterial));
  const crimsonVariant = source.clone(true);
  const frostVariant = source.clone(true);
  const originalColor = sharedMaterial.color.clone();
  tintGLBModel(crimsonVariant, 0xff402a, 0.55);
  tintGLBModel(frostVariant, 0x36aaff, 0.55);
  const crimsonMaterial = crimsonVariant.children[0].material;
  const frostMaterial = frostVariant.children[0].material;
  assert.notEqual(crimsonMaterial, sharedMaterial, 'enemy tint must clone cached GLTF materials');
  assert.notDeepEqual(crimsonMaterial.color.toArray(), originalColor.toArray(), 'variant tint must affect its model');
  assert.deepEqual(sharedMaterial.color.toArray(), originalColor.toArray(), 'tint must preserve the cached source material');
  assert.notDeepEqual(crimsonMaterial.color.toArray(), frostMaterial.color.toArray(), 'variants using one GLB must retain distinct palettes');
  assert.equal(crimsonVariant.userData.isolatedAssetMaterials.length, 1, 'instance tint must track owned materials for streaming cleanup');
  disposeTintedGLBMaterials(crimsonVariant);
  assert.equal(crimsonVariant.userData.isolatedAssetMaterials, undefined, 'unloaded variants must release their private materials');
  source.traverse(node => { if (node.isMesh) node.geometry.dispose(); });
  frostMaterial.dispose();
  sharedMaterial.dispose();
}
assert.equal(raceAssetForNpc({ race: 'elfo', age: 31 })?.path, 'assets/Creatures/exports/ElfRanger.glb');
assert.equal(raceAssetForNpc({ race: 'enano', age: 47 })?.path, 'assets/Creatures/exports/DwarfSmith.glb');
assert.equal(raceAssetForNpc({ race: 'demonio', age: 35 })?.path, 'assets/Creatures/exports/DemonKnight.glb');
assert.equal(raceAssetForNpc({ race: 'elfo', age: 12 }), undefined, 'children retain age-appropriate procedural models');
const lowPine = pineTree(9, 0x365047);
const highPine = pineTree(9, 0x365047, 0x5a4030, true, mulberry32(hash('smoke_pine')));
const highPineRepeat = pineTree(9, 0x365047, 0x5a4030, true, mulberry32(hash('smoke_pine')));
assert.ok(highPine.length > lowPine.length, 'near-field pine adds visible branch and foliage detail');
assert.ok(broadTree(8, 0x527943, 0x6a4a34, true, mulberry32(hash('smoke_broad'))).length > broadTree(8, 0x527943).length, 'near-field broadleaf adds foliage clusters');
assert.deepEqual(Array.from(highPine[0].geo.attributes.position.array), Array.from(highPineRepeat[0].geo.attributes.position.array), 'detailed trees are seed deterministic');
for (const part of [...lowPine, ...highPine, ...highPineRepeat]) part.geo.dispose();
const enemyOrigin = new THREE.Vector3(0, 0, 0);
const distantPlayer = new THREE.Vector3(7, 0, 0);
const nearbyGuard = { id: 'guard_test', position: new THREE.Vector3(2, 0, 0), alive: () => true };
const playerTarget = { id: 'player', position: distantPlayer, alive: () => true };
assert.equal(enemyCanSeeByFacing(enemyOrigin, 0, new THREE.Vector3(0, 0, 5)), true, 'enemy sees targets inside its forward cone');
assert.equal(enemyCanSeeByFacing(enemyOrigin, 0, new THREE.Vector3(0, 0, -5)), false, 'enemy does not see distant targets behind it');
assert.equal(enemyCanSeeByFacing(enemyOrigin, 0, new THREE.Vector3(0, 0, -1)), true, 'nearby movement remains detectable outside the cone');
assert.equal(nearestVisibleEnemyTarget(enemyOrigin, playerTarget, [nearbyGuard], 8, () => true)?.id, 'guard_test', 'enemies should engage nearby guards during raids');
assert.equal(nearestVisibleEnemyTarget(enemyOrigin, playerTarget, [nearbyGuard], 8, point => point.x > 4)?.id, 'player', 'enemy target selection should respect line of sight');
const hiddenParty = new THREE.Group();
const hiddenCompanion = new THREE.Group();
hiddenParty.add(hiddenCompanion); hiddenParty.visible = false;
assert.equal(isSceneObjectVisible(hiddenCompanion), false, 'invisible companion formations must not be targetable');
const padRects = [
  { id: 'attack', x: UNIFIED_PAD_LAYOUT.centerX, y: UNIFIED_PAD_LAYOUT.centerY, size: 80 },
  ...Array.from({ length: 4 }, (_, index) => {
    const angle = index * Math.PI / 2 - Math.PI / 2;
    return { id: `skill_${index}`, x: UNIFIED_PAD_LAYOUT.centerX + UNIFIED_PAD_LAYOUT.skillRadius * Math.cos(angle),
      y: UNIFIED_PAD_LAYOUT.centerY + UNIFIED_PAD_LAYOUT.skillRadius * Math.sin(angle), size: UNIFIED_PAD_LAYOUT.skillSize };
  }),
  ...Object.entries(UNIFIED_PAD_LAYOUT.action).map(([id, [x, y]]) => ({ id, x, y, size: UNIFIED_PAD_LAYOUT.actionSize })),
];
const compactLandscapeScale = responsivePadScale(800, 360);
assert.ok(UNIFIED_PAD_LAYOUT.skillSize * compactLandscapeScale >= 48, 'compact landscape skill buttons keep a 48 px touch target');
assert.ok(UNIFIED_PAD_LAYOUT.actionSize * compactLandscapeScale >= 48, 'compact landscape action buttons keep a 48 px touch target');
assert.equal(responsivePadScale(1200, 800), 1);
assert.equal(acceptsTouchRelease(11, 11), true, 'the active touch may release a held control');
assert.equal(acceptsTouchRelease(11, 12), false, 'another finger cannot release a held control');
assert.equal(acceptsTouchRelease(undefined, 11), false, 'duplicate pointerup/lost-capture events are ignored');
for (const rect of padRects) {
  assert.ok(rect.x - rect.size / 2 >= 0 && rect.x + rect.size / 2 <= 260, `${rect.id} stays inside the mobile pad width`);
  assert.ok(rect.y - rect.size / 2 >= 0 && rect.y + rect.size / 2 <= 200, `${rect.id} stays inside the mobile pad height`);
}
for (let i = 0; i < padRects.length; i++) for (let j = i + 1; j < padRects.length; j++) {
  const a = padRects[i], b = padRects[j];
  assert.ok(Math.abs(a.x - b.x) * 2 >= a.size + b.size || Math.abs(a.y - b.y) * 2 >= a.size + b.size,
    `${a.id} does not overlap ${b.id}`);
}

const fixedSteps = [];
const renderedFrames = [];
const loop = new GameLoop(step => fixedSteps.push(step), (alpha, frame) => renderedFrames.push({ alpha, frame }));
loop.advance(1 / 120);
assert.equal(fixedSteps.length, 0);
assert.ok(Math.abs(renderedFrames.at(-1).alpha - 0.5) < 1e-9);
loop.advance(1 / 120);
assert.equal(fixedSteps.length, 1);
loop.advance(1);
assert.equal(fixedSteps.length, 6);
assert.equal(renderedFrames.at(-1).frame, 1, "renderer receives real time while fixed updates remain capped");
assert.ok(renderedFrames.at(-1).alpha >= 0 && renderedFrames.at(-1).alpha < 1);
assert.deepEqual(Array.from({ length: 5 }, (_, floor) => dungeonFloorTheme('dark', floor)), ['dark', 'fire', 'ruin', 'ice', 'cave']);
assert.equal(dungeonFloorTheme('dark', 3), dungeonFloorTheme('dark', 3));

const grid = new SpatialGrid(16);
const streamQueue = worldSectorQueue(0, 0, 1, 120, new Set(), { x: 1, z: 0 });
assert.equal(streamQueue.length, 9);
assert.equal(streamQueue[0].id, '0_0');
assert.equal(worldSectorQueue(0, 0, 1, 120, new Set(['0_0'])).some(sector => sector.id === '0_0'), false);
assert.deepEqual(worldQualityProfile('low'), { loadedRadius: 1, sectorSize: 160 });
assert.deepEqual(worldQualityProfile('medium'), { loadedRadius: 2, sectorSize: 120 });
assert.deepEqual(worldQualityProfile('high'), { loadedRadius: 3, sectorSize: 120 });
assert.deepEqual(worldQualityProfile('ultra'), { loadedRadius: 4, sectorSize: 120 });
assert.ok(streamQueue.findIndex(sector => sector.id === '1_0')
  < streamQueue.findIndex(sector => sector.id === '-1_0'));
grid.insert({ id: 'wide', x: -32, z: -16, hw: 10, hd: 4 });
grid.insert({ id: 'near', x: 48, z: 32, hw: 2, hd: 2 });
const candidates = [];
const hit = grid.forEachNear(-23, -16, 1, collider => {
  candidates.push(collider.id);
  return Math.abs(-23 - collider.x) < collider.hw + 1 && Math.abs(-16 - collider.z) < collider.hd + 1;
});
assert.equal(hit, true);
assert.deepEqual(candidates, ['wide']);
assert.equal(grid.forEachNear(400, 400, 1, () => true), false);

const migrated = migrateLegacyIds({
  skills: [{ id: 'ráfaga_viento' }],
  inventory: { 'dragón_anciano': 1 },
  quest: 'señal_caza',
});
assert.deepEqual(migrated, {
  skills: [{ id: 'rafaga_viento' }],
  inventory: { dragon_anciano: 1 },
  quest: 'senal_caza',
});
const saveData = newPlayer('Astra');
const defenseSave = newPlayer('Guardia');
assert.equal(defenseSave.equipped.weapon, undefined);
const nakedDamage = physicalDamage(defenseSave, 100);
defenseSave.equipped = { ...defenseSave.equipped, armor: { id: 'tunica_aprendiz', qty: 1 }, offhand: { id: 'escudo_guardia', qty: 1 } };
assert.ok(physicalDamage(defenseSave, 100) < nakedDamage, 'equipped armor and shield should reduce incoming damage');
assert.equal(blockDamageMultiplier(0), 0.55, 'weapon-only guard should be weaker than a shield');
assert.ok(blockDamageMultiplier(18) < blockDamageMultiplier(6), 'stronger shields should improve block mitigation');
assert.equal(blockDamageMultiplier(Number.NaN), 0.55, 'invalid shield armor should safely use weapon guard');
assert.equal(weaponAttackCooldown(1, false, false), 0.4);
assert.equal(weaponAttackCooldown(1.6, false, false), 0.25, 'dagger speed should shorten the melee recovery');
assert.equal(weaponAttackCooldown(0.8, true, false), 1.125, 'heavy greatsword recovery should reflect its slower speed');
assert.equal(weaponAttackCooldown(Number.NaN, false, false), 0.4, 'invalid weapon speed should use the baseline');
const elementalSave = newPlayer('Exploradora');
assert.equal(elementalDamageMultiplier(elementalSave, 'fire'), 1);
elementalSave.passives = ['pasiva_resistencia'];
assert.equal(elementalDamageMultiplier(elementalSave, 'fire'), 0.8);
elementalSave.equipped.armor = { id: 'armadura_eclipse', qty: 1 };
assert.equal(elementalDamageMultiplier(elementalSave, 'dark'), 0.72, 'matching elemental armor should add resistance');
assert.equal(elementalDamageMultiplier(elementalSave, 'physical'), 1, 'elemental resistance must not reduce physical hits');
const weaponWear = { id: 'espada_oxidada', qty: 1 };
const duplicateWeapon = { id: 'espada_oxidada', qty: 1 };
assert.equal(weaponCondition(weaponWear.durability), 100);
assert.equal(wearWeapon(weaponWear, 40), 60);
assert.equal(weaponCondition(duplicateWeapon.durability), 100, 'duplicate weapon instances must keep independent condition');
assert.equal(weaponPowerMultiplier(60), 0.82);
assert.equal(weaponRepairCost(100, 60), 10);
assert.equal(weaponRepairCost(100, 99.92), 1, 'light wear should cost less than a full repair');
assert.equal(repairWeapon(weaponWear), true);
assert.equal(weaponCondition(weaponWear.durability), MAX_WEAPON_CONDITION);
assert.equal(weaponRepairCost(100, 100), 0);
assert.equal(saveData.guildId, '');
assert.equal(saveData.guildRank, 0);
assert.equal(saveData.hunger, 100);
assert.deepEqual(royalAudienceRequirements({ level: 19, guildRank: 3, learnedSkills: 3, kills: 12 }), ['alcanza el nivel 20']);
assert.deepEqual(royalAudienceRequirements({ level: 20, guildRank: 3, learnedSkills: 3, kills: 12 }), []);
assert.equal(royalDebriefReady([1, 1, 2, 0]), false);
assert.equal(royalDebriefReady([1, 1, 3, 0]), true);
const finalQuestDef = QUESTS.find(quest => quest.id === 'guerra_final');
assert.equal(finalQuestDef?.objectives.at(-1)?.type, 'talk');
assert.equal(finalQuestDef?.objectives.at(-1)?.target, 'rey_aldric');
assert.equal(endingOptions(0, 0).filter(ending => ending.available).length, 1);
assert.equal(endingOptions(240, 1).filter(ending => ending.available).length, 3);
assert.equal(canResolveEnding(true, false, false), true);
assert.equal(canResolveEnding(false, false, false), false);
assert.equal(canResolveEnding(false, true, false), true);
assert.match(endingNpcReaction('shadow_crown', 'villager', 'demonio'), /nuevo soberano/);
assert.match(endingNpcReaction('free_roads', 'companion', 'humano'), /juntos/);
const finalQuestFlow = new QuestSystem(QUESTS);
finalQuestFlow.load({ quests: { active: [], completed: ['guerra_ciudad_ceniza'], failed: [] } });
assert.equal(finalQuestFlow.start('guerra_final', 60).ok, true);
finalQuestFlow.updatePosition(1120, -980);
finalQuestFlow.reportBoss('senor_demonio');
assert.equal(finalQuestFlow.isActive('guerra_final'), true);
assert.deepEqual(finalQuestFlow.reportTalk('rey_aldric').completed, ['guerra_final']);
const wolfCavePoi = POIS.find(poi => poi.id === 'cueva_lobos');
assert.ok(wolfCavePoi?.dungeon);
assert.equal(DUNGEON_INTERACTION_RADIUS, 3.1);
assert.equal(DUNGEON_THRESHOLD_OFFSET_Z, 1.8);
assert.equal(nearestDungeonThreshold(POIS, 230, -188.2)?.id, 'cueva_lobos');
assert.equal(nearestDungeonThreshold(POIS, 230, -194), undefined, 'dungeon cannot be entered from behind the gate');
assert.equal(nearestDungeonThreshold(POIS, 234, -188.2), undefined, 'dungeon access is limited to the doorway width');
assert.match(citizenGreeting('guard', 'Mara Valebrook', 'Aldoria'), /guardia de Aldoria/);
assert.match(citizenGreeting('adventurer', 'Tovin Piedra', 'Kharun'), /aventurero de Kharun/);
assert.equal(citizenResponse('rumor', 'villager', 'Aldoria', 3), citizenResponse('rumor', 'villager', 'Aldoria', 3));
assert.ok(citizenResponse('day', 'villager', 'Aldoria', 3).length > 20);
const generatedCitizens = Array.from({ length: 5 }, (_, index) => createAmbientCitizen('kharun', index, [index, 0]));
assert.equal(new Set(generatedCitizens.map(npc => npc.name)).size, generatedCitizens.length);
assert.equal(generatedCitizens[1].age, 12);
assert.equal(generatedCitizens[1].race, 'enano');
assert.ok(generatedCitizens[1].appearance.height < generatedCitizens[2].appearance.height);
assert.equal(createAmbientCitizen('villa_elfica', 0, [0, 0]).race, 'elfo');
assert.equal(createAmbientCitizen('fangoria', 0, [0, 0]).race, 'semihumano');
globalThis.document ??= {
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => ({
      createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData() {},
      fillRect() {},
      strokeRect() {},
      strokeText() {},
      fillText() {},
    }),
  }),
};
const childDef = createAmbientCitizen('aldoria', 1, [2, 0]);
const adultDef = createAmbientCitizen('aldoria', 2, [0, 0]);
const sampleActors = new NpcActors(new THREE.Scene(), [childDef, adultDef], { groundY: () => 0 });
const childActor = sampleActors.actors.get(childDef.id);
const adultActor = sampleActors.actors.get(adultDef.id);
assert.ok(childActor.body.scale.y >= 0.73, 'child height must not apply age twice');
assert.ok(adultActor.body.scale.y > childActor.body.scale.y);
assert.equal(npcEyeOpenness(0.3, 4), 1);
assert.ok(npcEyeOpenness(3.91, 4) < 0.01);
adultActor.blinkClock = adultActor.blinkInterval - 0.09 - 1 / 60;
sampleActors.update(1 / 60, new THREE.Vector3(0, 0, 5));
assert.ok(adultActor.eyes.scale.y < 0.12, 'nearby procedural NPC blinks in the actor update');
assert.ok(sampleActors.cloneForInterior(adultDef.id).getObjectByName('npc-eyes'));
const baker = NPCS.find(npc => npc.id === 'ines_panadera');
assert.ok(baker?.shop.includes('pan_duro'));
assert.equal(npcScheduleAt(baker.schedule, 3)?.place, 'home');
assert.equal(npcScheduleAt(baker.schedule, 6)?.place, 'work');
assert.equal(npcScheduleAt(baker.schedule, 8)?.place, 'market');
assert.equal(npcScheduleAt(baker.schedule, 19)?.place, 'tavern');
assert.ok(resolveNpcStep(0, 0, 2, 0, 0.65 / 60, 1, () => false)[0] > 0,
  'a slow NPC can advance at the fixed simulation tick');
assert.equal(new Set(ENEMIES.map(enemy => JSON.stringify(enemyAppearance(enemy)))).size, ENEMIES.length,
  'enemy definitions have distinct deterministic appearances');
const woodNormal = getDetailTexture('wood');
assert.equal(woodNormal.colorSpace, THREE.NoColorSpace, 'procedural normal maps remain linear data textures');
assert.deepEqual(woodNormal.repeat.toArray().slice(0, 2), [2, 5], 'wood grain has elongated tiling');
for (const [id, name, biome] of [
  ['cueva_lobos', 'Cueva de los Lobos', 'temperate'],
  ['caverna_hielo', 'Caverna de Hielo Eterno', 'snow'],
  ['trono_demonio', 'Trono del Señor Demonio', 'unknown'],
]) {
  const entrance = dungeonEntrance(id, name, biome);
  assert.equal(entrance.children.length, 2, 'landmark contains detailed stonework and visible portal');
  assert.ok(entrance.children[0].geometry.attributes.position.count > 500, 'landmark geometry is detailed, not a placeholder box');
  assert.equal(entrance.children[1].name, `dungeon-gate:${id}`);
}
assert.equal(resolveInteriorKind('training'), 'training');
assert.equal(resolveInteriorKind('unknown_service'), undefined);
assert.ok(stepDoorProgress(0, 1, 1 / 60) > 0);
assert.equal(stepDoorProgress(0.94, 1, 1), 1);
assert.equal(exitDoorBlocks(0, 6.25, 0.35, false), true);
assert.equal(exitDoorBlocks(0, 6.25, 0.35, true), false);
function assertPbrMeshes(group, label) {
  let count = 0;
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    count++;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      assert.ok(material instanceof THREE.MeshStandardMaterial && material.map && material.normalMap &&
        material.roughnessMap && material.aoMap, `${label}: ${material.type} / ${object.geometry.type}`);
    }
  });
  assert.ok(count > 0, `${label} renders meshes`);
}

for (const style of ['wood', 'stone', 'rope']) assertPbrMeshes(bridgeGroup(16, 4, style), style);
for (const doorSide of [-2, -1, 1, 2]) {
  const building = house(7, 6, 4, 0xbd9a77, 0x52473b, { doorSide });
  assertPbrMeshes(building.group, `house facade ${doorSide}`);
  assert.equal(building.colliders.length, 3);
  for (const prop of building.colliders.slice(1)) {
    const front = Math.abs(doorSide) === 1 ? prop.x : prop.z;
    const lateral = Math.abs(doorSide) === 1 ? prop.z : prop.x;
    assert.ok(Math.sign(doorSide) * front > (Math.abs(doorSide) === 1 ? 3.5 : 3));
    assert.ok(Math.abs(lateral) > 1);
  }
}
assertPbrMeshes(createDoorFromBuilding('test', new THREE.Vector3(), 0).doorMesh, 'fallback door');
const dungeonMaterialScene = new THREE.Scene();
for (const definition of Object.values(DUNGEONS)) {
  const room = new DungeonRoom(dungeonMaterialScene, definition, 0);
  room.setPortalOpen(true);
  assertPbrMeshes(room.group, definition.id);
  room.dispose(dungeonMaterialScene);
}
const interiorScene = new THREE.Scene();
const interiorManager = new InteriorManager(interiorScene);
for (const [index, kind] of [...new Set(['castle', 'shop', 'smith', 'guild', 'inn', 'temple', 'chapel', 'barn', 'warehouse', 'alchemy', 'training', 'house'])].entries()) {
  const player = new THREE.Object3D();
  const returnPosition = new THREE.Vector3(12 + index, 0, -8 - index);
  const returnRotation = index * 0.17;
  const visit = { buildingId: `smoke_${kind}`, name: `Smoke ${kind}`, kind, returnPosition, returnRotation };
  interiorManager.enter(visit, player);
  assert.equal(interiorManager.current?.buildingId, visit.buildingId);
  assert.equal(interiorManager.group.visible, true);
  assertPbrMeshes(interiorManager.group, kind);
  assert.equal(interiorManager.collide(player.position.x, player.position.z, 0.35), false, `${kind} spawn must be walkable`);
  if (kind === 'house') assert.equal(interiorManager.collide(0, interiorManager.exitPosition.z, 0.32), true);
  interiorManager.openExitDoor();
  interiorManager.update(1);
  assert.equal(interiorManager.exitDoorReady, true, `${kind} exit animation must reach its open state`);
  assert.equal(interiorManager.collide(0, kind === 'house' ? interiorManager.exitPosition.z : 6.25, 0.35), false, `${kind} exit must clear when opened`);
  const left = interiorManager.leave(player);
  assert.equal(left?.buildingId, visit.buildingId);
  assert.deepEqual(player.position.toArray(), returnPosition.toArray(), `${kind} must return to the exact exterior position`);
  assert.equal(player.rotation.y, returnRotation, `${kind} must restore the exterior facing`);
  assert.equal(interiorManager.group.visible, false);
}
const river = riverSegment(-20, 10, 30, 40, 50, 12, 0x335577);
river.geometry.computeBoundingBox();
assert.ok(river.geometry.boundingBox.getCenter(new THREE.Vector3()).distanceTo(new THREE.Vector3(-5, 0, 30)) < 1e-5);
assert.equal(river.geometry.index.count, 144, 'a 50 m water reach samples depth at a bounded mesh density');
assert.equal(river.geometry.getAttribute('waterDepth').count, river.geometry.getAttribute('position').count);
const lake = waterPlane(40, 0x335577);
assert.equal(lake.material, river.material, 'water shares materials by color');
assert.ok(lake.geometry instanceof THREE.CircleGeometry, 'lake follows its circular shoreline');

for (const route of CARAVAN_ROUTES) {
  const start = caravanSample(route, 0);
  const moving = caravanSample(route, 12);
  assert.deepEqual([start.x, start.z, start.waiting, start.origin], [...route.stops[0], true, 0]);
  assert.equal(moving.waiting, false);
  assert.ok(Math.abs(moving.distance - 20.25) < 0.001);
  const path = caravanPath(route);
  const distance = path.slice(1).reduce((sum, point, i) => sum + point.distanceTo(path[i]), 0);
  const arrival = caravanSample(route, 8 + distance / 4.5);
  assert.deepEqual([arrival.x, arrival.z, arrival.waiting, arrival.origin], [...route.stops.at(-1), true, 1]);
}
const caravans = new Caravans(new THREE.Group(), () => undefined);
const firstWagon = caravans.entries[0];
const caravanGround = (x, z) => x * 0.08 + z * 0.02;
const witness = new THREE.Vector3(86, 5, 18);
caravans.update(0, caravanGround, witness);
assert.equal(firstWagon.team.length, 2);
assert.equal(firstWagon.group.visible, true);
assert.ok(firstWagon.team.every(horse => horse.legs.length === 4));
const wheelAngle = firstWagon.wheels[0].wheel.rotation.z;
caravans.update(12, caravanGround, witness);
assert.notEqual(firstWagon.wheels[0].wheel.rotation.z, wheelAngle);
assert.ok(firstWagon.team.some(horse => horse.legs.some(({ hip }) => Math.abs(hip.rotation.x) > 0.05)));
assert.ok(Array.from(firstWagon.lines.array).every(Number.isFinite), 'harness follows each horse and the wagon');
assert.equal(terrainSpeedMultiplier('grass', 0, false), 1);
assert.ok(terrainSpeedMultiplier('mud', 0.2, true) < terrainSpeedMultiplier('mud', 0.2, false));
assert.ok(terrainSpeedMultiplier('water', 0, false) < terrainSpeedMultiplier('snow', 0, false));
const testPbr = finishSurface(new THREE.MeshStandardMaterial(), 'wood');
assert.ok(testPbr.map && testPbr.normalMap && testPbr.roughnessMap && testPbr.aoMap);
assert.equal(testPbr.map.colorSpace, THREE.SRGBColorSpace);
assert.ok(new Set(generateSurfaceMaps('stone', 32).packed).size > 10);
const aldoriaTowns = POIS.filter(poi => poi.region === 'aldoria' && poi.kind === 'town');
assert.equal(aldoriaTowns.length, 24);
assert.equal(aldoriaTowns.filter(poi => Town.specById(poi.id === 'aldoria_capital' ? 'aldoria' : poi.id)?.walled).length, 4);
for (const place of ALDORIA_SETTLEMENTS) {
  assert.equal(regionAt(...place.pos).id, 'aldoria', place.name);
  assert.ok(NPCS.some(npc => npc.town === place.id && npc.services?.includes('forge')));
  assert.ok(NPCS.some(npc => npc.town === place.id && npc.profession === 'merchant' && npc.shop?.length));
}
const buildingKinds = new Set(Town.specs().flatMap(town => town.buildings.map(building => building.kind)));
for (const generatedKind of ['castle', 'chapel', 'barn', 'warehouse', 'training', 'house']) buildingKinds.add(generatedKind);
assert.deepEqual([...buildingKinds].filter(kind => !resolveInteriorKind(kind)), []);
const registeredBuildingIds = new Set();
let generatedTownDoorCount = 0;
let townUsesTexturedPbr = false;
for (const townSpec of Town.specs()) {
  const { instance, group } = Town.build(townSpec, () => 0);
  assertPbrMeshes(group, townSpec.id);
  assert.equal(instance.gates.length, townSpec.walled ? 4 : 0);
  assert.equal(instance.colliders.filter(collider => collider.gateId !== undefined).length, instance.gates.length);
  if (townSpec.id === 'aldoria') {
    assert.ok(instance.anchors.has('bakery'));
    assert.ok(group.children.some(mesh => mesh.name === 'house-shell-batch' && mesh.castShadow));
    assert.ok(group.children.some(mesh => mesh.name === 'house-glass-batch' && !mesh.castShadow));
  }
  for (const building of instance.buildings) {
    generatedTownDoorCount++;
    assert.ok(!registeredBuildingIds.has(building.id), `town door id ${building.id} must be globally unique`);
    registeredBuildingIds.add(building.id);
    assert.ok(Number.isFinite(building.door.x) && Number.isFinite(building.door.y) && Number.isFinite(building.door.z), `${building.id} must have a valid door position`);
    assert.ok(resolveInteriorKind(building.kind), `${building.id} must resolve to an interior`);
    if (building.doorMesh instanceof DoorPanel) {
      if (building.kind === 'house') {
        assert.ok(building.doorMesh.parent === building.visualRoot, `${building.id}: the door remains attached to its own house`);
      }
      const leafPivots = building.doorMesh.children;
      const closedPositions = leafPivots.map(pivot => pivot.position.toArray());
      building.doorMesh.setAngle(Math.PI / 2);
      assert.deepEqual(leafPivots.map(pivot => pivot.position.toArray()), closedPositions);
      assert.ok(leafPivots.every(pivot => Math.abs(pivot.rotation.y) === Math.PI / 2));
      if (building.kind === 'castle') assert.equal(leafPivots[0].rotation.y, -leafPivots[1].rotation.y);
      building.doorMesh.setAngle(0);
    }
    if (building.id === 'aldoria_guild') {
      assert.ok(building.visualRoot instanceof THREE.Group, 'Aldoria guild must expose its procedural fallback for GLB replacement');
      assert.ok(building.visualRoot.children.length > 0, 'guild fallback remains available until the detailed model loads');
    }
  }
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.some(material => material instanceof THREE.MeshStandardMaterial && material.vertexColors && !!material.normalMap)) townUsesTexturedPbr = true;
    materials.forEach(material => material.dispose());
  });
}
assert.ok(generatedTownDoorCount >= 80, 'smoke must include all authored town doors and generated civic/suburb doors');
assert.ok(townUsesTexturedPbr, 'town surfaces must use lit PBR with tileable surface relief');
assert.deepEqual(skillTrainingQuote(2), { cost: 150, hours: 2, masteryXp: 20 });
assert.notDeepEqual(weaponStrikeMotion('sword'), weaponStrikeMotion('hammer'));
assert.ok(weaponStrikeMotion('dagger').offsetZ < weaponStrikeMotion('sword').offsetZ);
const viewModel = new ViewModel({ camera: new THREE.PerspectiveCamera() });
const viewShield = viewModel.group.getObjectByName('first-person-shield-arm');
assert.equal(viewShield?.visible, false);
viewModel.setShield('escudo_guardia');
assert.equal(viewShield?.visible, true, 'equipped offhand shield should appear in first person');
viewModel.setBlocking(true);
viewModel.update(0.1, false, false);
viewModel.setShield(undefined);
assert.equal(viewShield?.visible, false, 'unequipping the shield should remove it from first person');
viewModel.dispose();
assert.ok(homePurchasePrice(7, 6, 'aldoria') > homePurchasePrice(7, 6, 'pueblo_roble'));
const homeInventory = new InventorySystem(ITEMS);
homeInventory.load({ inventory: [{ id: 'pocion_menor', qty: 3 }], equipped: {} });
const fullInventory = new InventorySystem(ITEMS, { capacity: 1 });
fullInventory.load({ inventory: [{ id: 'espada_oxidada', qty: 1 }], equipped: { weapon: { id: 'espada_oxidada', qty: 1 } } });
assert.equal(fullInventory.unequip('weapon'), false, 'cannot unequip when the inventory has no room');
assert.equal(fullInventory.count('espada_oxidada'), 1, 'failed unequip must not delete an existing duplicate');
assert.equal(fullInventory.equippedItem('weapon')?.id, 'espada_oxidada', 'failed unequip keeps the equipped copy');
const durableInventory = new InventorySystem(ITEMS, { capacity: 2 });
durableInventory.load({ inventory: [{ id: 'espada_oxidada', qty: 1, durability: 42 }], equipped: {} });
assert.equal(durableInventory.equip('espada_oxidada'), true);
assert.equal(durableInventory.currentWeaponCondition(), 42, 'equip preserves the selected weapon condition');
assert.equal(durableInventory.wearEquippedWeapon(7), 35);
assert.equal(durableInventory.unequip('weapon'), true);
assert.equal(durableInventory.entries()[0].durability, 35, 'unequip stores condition on that item copy');
assert.equal(durableInventory.equip('espada_oxidada'), true);
assert.equal(durableInventory.currentWeaponCondition(), 35, 're-equip restores that copy condition');
assert.equal(durableInventory.repairEquippedWeapon(), true);
assert.equal(durableInventory.currentWeaponCondition(), 100);
const homeChest = new HomeStorageSystem();
assert.equal(homeChest.deposit('casa_1', 'pocion_menor', 2, homeInventory), 2);
assert.equal(homeInventory.count('pocion_menor'), 1);
const restoredChest = new HomeStorageSystem();
restoredChest.load(homeChest.serialize());
assert.equal(restoredChest.withdraw('casa_1', 'pocion_menor', 1, homeInventory), 1);
assert.equal(homeInventory.count('pocion_menor'), 2);
const coachedSave = newPlayer('Astra');
coachedSave.skills.push({ id: 'bola_fuego', rank: 1, xp: 0 });
const coached = practiceLearnedSkill(coachedSave, 'bola_fuego', new Progression());
assert.equal(coached?.leveledUp, true);
assert.equal(coachedSave.skills.find(skill => skill.id === 'bola_fuego')?.rank, 2);
const sweptWall = (x, z, radius) => Math.abs(x - 1) < radius + 0.04;
const stop = sweepMovement(0, 0, 2.2, 0, 0.45, sweptWall);
assert.ok(stop[0] < 0.55 && stop[0] > 0);
assert.ok(Math.abs(sweepMovement(0, 0, 4, 0, 0.45, () => false)[0] - 4) < 1e-8);
const slide = sweepMovement(0.49, 0, 1, 1, 0.45, sweptWall, true);
assert.ok(slide[0] < 0.55 && slide[1] > 0.95);
const reincarnated = creatorToPlayer({ ...createCreatorState(), sealedGift: true });
assert.equal(awakenSealedGift(reincarnated), undefined);
reincarnated.level = 12;
assert.equal(awakenSealedGift(reincarnated)?.id, 'ataque_fuego_intenso');
assert.equal(awakenSealedGift(reincarnated), undefined);
assert.equal(BASIC_SKILL_POINTS, 2);
assert.equal(ADVANCED_SKILL_POINTS, 0);
const createdCharacter = creatorToPlayer(createCreatorState());
assert.equal(createdCharacter.guildId, '');
assert.equal(createdCharacter.skills.length, 0);
const skillProgression = new Progression();
const skillSave = newPlayer('Maestra');
const xpSave = newPlayer('Progresista');
assert.deepEqual(skillProgression.addXp(xpSave, 133), { levelUps: 1, skillPointsGained: 1, statPointsGained: 3 });
assert.equal(xpSave.level, 2);
const xpBeforeInvalidAward = xpSave.xp;
assert.deepEqual(skillProgression.addXp(xpSave, Number.POSITIVE_INFINITY), { levelUps: 0, skillPointsGained: 0, statPointsGained: 0 });
assert.deepEqual(skillProgression.addXp(xpSave, 100_001), { levelUps: 0, skillPointsGained: 0, statPointsGained: 0 });
assert.equal(xpSave.xp, xpBeforeInvalidAward, 'invalid or oversized rewards must not mutate progression');
const statPointsBeforeInvalidSpend = xpSave.freePoints;
assert.equal(skillProgression.spendStat(xpSave, 'str', Number.NaN), false);
assert.equal(xpSave.freePoints, statPointsBeforeInvalidSpend, 'invalid stat spending must not consume points');
skillSave.skillPoints = 5;
assert.equal(skillProgression.learnSkill(skillSave, 'bola_fuego'), true);
for (let i = 0; i < 9; i++) skillProgression.skillUse(skillSave, 'bola_fuego', 1, false);
assert.equal(skillProgression.getSkillMastery(skillSave, 'bola_fuego')?.rank, 1);
skillProgression.skillUse(skillSave, 'bola_fuego', 1, false);
assert.equal(skillProgression.getSkillMastery(skillSave, 'bola_fuego')?.rank, 2);
skillProgression.skillUse(skillSave, 'bola_fuego', 1, true);
assert.equal(skillProgression.getSkillMastery(skillSave, 'bola_fuego')?.xp, 4);
assert.equal(skillProgression.skillUse(skillSave, 'bola_fuego', Number.POSITIVE_INFINITY), null, 'invalid skill-use XP must be rejected');
const combatScene = new THREE.Scene();
const combatAudio = { cast() {}, swing() {}, hit() {}, explode() {}, setBattle() {} };
let dashDistance = 0;
let buffUsed = false;
const combat = new CombatSystem(combatScene, combatAudio, {
  playerPosition: () => new THREE.Vector3(0, 0, 0), playerRotation: () => 0,
  playerDamage() {}, onDamage() {}, onEnemyKilled() {},
  playerDash: distance => { dashDistance = distance; return true; },
  playerBuff: () => { buffUsed = true; return true; },
  groundHeight: () => 0, collides: () => false,
});
const combatPlayer = { position: () => new THREE.Vector3(), crit: 0 };
assert.equal(combat.cast(SKILLS.find(skill => skill.id === 'esquiva_sombria'), combatPlayer, 10), true);
assert.ok(dashDistance > 2);
assert.equal(combat.cast(SKILLS.find(skill => skill.id === 'grito_guerra'), combatPlayer, 10), true);
assert.equal(buffUsed, true);
assert.equal(combat.cast(SKILLS.find(skill => skill.id === 'invocar_lobo'), combatPlayer, 10), true);
assert.equal(combatScene.children.some(object => object.name === 'summon-invocar_lobo'), true);
combat.update(20, combatPlayer);
assert.equal(combatScene.children.some(object => object.name === 'summon-invocar_lobo'), false);
combat.clearEnemies();
const projectileScene = new THREE.Scene();
let projectileHit = false;
const projectileCombat = new CombatSystem(projectileScene, combatAudio, {
  playerPosition: () => new THREE.Vector3(), playerRotation: () => 0,
  playerDamage() {}, onDamage() {}, onEnemyKilled() {},
  onSkillUse: (_id, hit) => { projectileHit = hit; }, collides: () => false,
});
const targetGroup = new THREE.Group();
targetGroup.position.set(0, 0, 5);
const targetEnemy = { runtime: {
  hp: 200, maxHp: 200, def: { id: 'target', scale: 1 }, group: targetGroup,
  state: 'chase', timer: 0, exposedTimer: 0,
}};
projectileCombat.enemies.push(targetEnemy);
assert.equal(projectileCombat.cast(SKILLS.find(skill => skill.id === 'flechazo'), combatPlayer, 20), true);
assert.ok(projectileScene.children.length > 0);
for (let i = 0; i < 8; i++) projectileCombat['updateSkillProjectiles'](0.05);
assert.ok(targetEnemy.runtime.hp < 200);
assert.equal(projectileHit, true);
assert.equal(projectileScene.children.length, 0);
projectileCombat.enemies.length = 0;
const bowScene = new THREE.Scene();
const bowCombat = new CombatSystem(bowScene, combatAudio, {
  playerPosition: () => new THREE.Vector3(), playerRotation: () => 0,
  playerAimDirection: () => new THREE.Vector3(0, 0, 1),
  playerDamage() {}, onDamage() {}, onEnemyKilled() {}, collides: () => false,
});
const bowTarget = { runtime: {
  hp: 100, maxHp: 100, def: { id: 'bow_target', scale: 1 }, group: new THREE.Group(),
  state: 'idle', timer: 0, exposedTimer: 0,
}};
bowTarget.runtime.group.position.set(0, 0, 5);
bowCombat.enemies.push(bowTarget);
assert.equal(bowCombat.shootWeapon(18, 20), true);
for (let i = 0; i < 3; i++) bowCombat['updateSkillProjectiles'](0.05);
assert.ok(bowTarget.runtime.hp < 100, 'arrow hits enemy in its path');
assert.equal(bowCombat.skillProjectiles.length, 0);
const blockedBow = new CombatSystem(new THREE.Scene(), combatAudio, {
  playerPosition: () => new THREE.Vector3(), playerRotation: () => 0,
  playerAimDirection: () => new THREE.Vector3(0, 0, 1),
  playerDamage() {}, onDamage() {}, onEnemyKilled() {}, collides: (_x, z) => z >= 2,
});
const coveredTarget = { runtime: {
  hp: 100, maxHp: 100, def: { id: 'covered_target', scale: 1 }, group: new THREE.Group(),
  state: 'idle', timer: 0, exposedTimer: 0,
}};
coveredTarget.runtime.group.position.set(0, 0, 5);
blockedBow.enemies.push(coveredTarget);
blockedBow.shootWeapon(18, 20);
for (let i = 0; i < 3; i++) blockedBow['updateSkillProjectiles'](0.05);
assert.equal(coveredTarget.runtime.hp, 100, 'arrow stops at blocking wall');
let enemyBoltDamage = 0;
const blockedBoltScene = new THREE.Scene();
const blockedBolt = new CombatSystem(blockedBoltScene, combatAudio, {
  playerPosition: () => new THREE.Vector3(0, 0, 3), playerRotation: () => 0,
  playerDamage: amount => { enemyBoltDamage += amount; }, onDamage() {}, onEnemyKilled() {},
  collides: (_x, z) => z >= 1.2,
});
blockedBolt['spawnEnemyBolt'](new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 3), 12, 'fire', 0xff5a2a);
blockedBolt.update(0.2, { position: () => new THREE.Vector3(0, 0, 3) });
assert.equal(enemyBoltDamage, 0, 'enemy projectiles must stop at solid walls');
assert.equal(blockedBoltScene.children.length, 0, 'blocked enemy projectile is released immediately');
const clearBoltScene = new THREE.Scene();
const clearBolt = new CombatSystem(clearBoltScene, combatAudio, {
  playerPosition: () => new THREE.Vector3(0, 0, 3), playerRotation: () => 0,
  playerDamage: amount => { enemyBoltDamage += amount; }, onDamage() {}, onEnemyKilled() {}, collides: () => false,
});
clearBolt['spawnEnemyBolt'](new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 3), 12, 'fire', 0xff5a2a);
clearBolt.update(0.2, { position: () => new THREE.Vector3(0, 0, 3) });
assert.equal(enemyBoltDamage, 12, 'enemy projectile still hits an exposed target');
assert.equal(clearBoltScene.children.length, 0, 'spent enemy projectile is released after impact');
assert.equal(ITEMS.some(item => item.id === 'flecha_cazador' && item.tags?.includes('ammo')), true);
assert.equal(RECIPES.find(recipe => recipe.id === 'r_flechas_caza')?.result, 'flecha_cazador');
const survival = new SurvivalSystem();
survival.load(100);
survival.sleep(8);
assert.equal(Math.round(survival.hunger), 91);
survival.load(100);
survival.update(75, 75);
assert.equal(Math.round(survival.hunger * 10) / 10, 98.9, 'hunger should fall 1.1 per game hour, not per real second');
survival.load(0);
assert.equal(survival.update(12, 75), 1);
assert.equal(survival.eat(24), 24);
assert.equal(survival.update(12, 75), 0);
survival.load(50);
survival.sleep(Number.NaN);
assert.equal(survival.eat(Number.NaN), 0);
assert.equal(survival.update(Number.NaN, 75), 0);
assert.equal(survival.hunger, 50, 'invalid survival inputs must leave hunger unchanged');
assert.equal(guildExamReady(saveData), false);
assert.equal(registerAtGuild(saveData, 'aventureros', 'Astra', false).reason, 'wrong_place');
assert.equal(beginGuildExam(saveData, false), false);
assert.equal(beginGuildExam(saveData, true), true);
assert.equal(guildExamReady(saveData), false);
assert.equal(registerAtGuild(saveData, 'aventureros', 'Astra', true).reason, 'exam_incomplete');
saveData.kills++;
assert.equal(guildExamReady(saveData), true);
assert.equal(registerAtGuild(saveData, 'aventureros', '  Astra   Nox ', true).cardName, 'Astra Nox');
assert.equal(saveData.guildId, 'aventureros');
assert.equal(saveData.guildCardName, 'Astra Nox');
assert.equal(saveData.guildExamPassed, true);
const orderSystem = new ForgeOrderSystem();
const forgeRecipe = RECIPES.find(recipe => recipe.station === 'forge');
assert.ok(forgeRecipe);
const commissioned = orderSystem.commission(forgeRecipe, 1, 25, 100);
assert.ok(commissioned);
const restoredOrders = new ForgeOrderSystem();
restoredOrders.load(orderSystem.serialize());
assert.equal(restoredOrders.advance(100 + forgeRecipe.time - 1).length, 0);
assert.equal(restoredOrders.advance(100 + forgeRecipe.time)[0].status, 'ready');
assert.equal(restoredOrders.claim(commissioned.id, 100 + forgeRecipe.time)?.status, 'claimed');
assert.equal(restoredOrders.claim(commissioned.id, 100 + forgeRecipe.time), undefined);
const recoveredOrders = new ForgeOrderSystem();
recoveredOrders.load({ broken: true });
assert.equal(recoveredOrders.list().length, 0, 'malformed order save should be ignored');
recoveredOrders.load([{ ...commissioned, id: 'bad-recipe', recipeId: 'removed_recipe', status: 'working' }]);
assert.equal(recoveredOrders.list().length, 0, 'removed recipes must not occupy forge queue slots');
assert.equal(orderSystem.advance(Number.NaN).length, 0, 'invalid clock must not advance commissions');
const checksum = saveChecksum(saveData);
assert.equal(saveChecksum(saveData), checksum);
saveData.gold++;
assert.notEqual(saveChecksum(saveData), checksum);
assert.equal(SAVE_SLOT_COUNT, 3);
const sectorA = worldSectorRng(-12, 8);
const sectorB = worldSectorRng(-12, 8);
const sectorElsewhere = worldSectorRng(-11, 8);
assert.equal(worldSectorSeed(-12, 8), worldSectorSeed(-12, 8));
assert.deepEqual(Array.from({ length: 12 }, sectorA), Array.from({ length: 12 }, sectorB));
assert.notEqual(sectorElsewhere(), worldSectorRng(-12, 8)());
const encodedSave = await encodePlayerSave(saveData);
if (encodedSave.codec === 'gzip') assert.ok(encodedSave.payload.byteLength < JSON.stringify(saveData).length);
const decodedSave = await decodePlayerSave({ id: 1, name: saveData.name, level: saveData.level, playTime: saveData.playTime, date: 1, region: 'Aldoria', version: GAME_VERSION, checksum: saveChecksum(saveData), ...encodedSave });
assert.deepEqual(decodedSave, saveData);
const importedLegacySave = new SaveManager().importSave(JSON.stringify({ stats: {} }));
assert.deepEqual(importedLegacySave?.defeatedBosses, []);
assert.deepEqual(importedLegacySave?.worldState, { gameTime: 0, doors: [], npcs: [], loot: [] });
assert.deepEqual(importedLegacySave?.jobs, { xp: { combat: 0, smithing: 0, alchemy: 0, gathering: 0 }, points: 0 });
assert.deepEqual(importedLegacySave?.guildContracts, []);
assert.deepEqual(importedLegacySave?.forgeOrders, []);
assert.equal(importedLegacySave?.hunger, 100);
const importedNpcSave = new SaveManager().importSave(JSON.stringify({ stats: {}, worldState: {
  npcs: [{ id: 'nara', position: [1, 2, 3], rotation: 0.5, intent: 'Patrullando' }, { id: 'broken', position: [null, 0, 1] }],
} }));
assert.deepEqual(importedNpcSave?.worldState?.npcs, [{
  id: 'nara', position: [1, 2, 3], rotation: 0.5, intent: 'Patrullando', activity: 'idle',
}]);

const entities = new EntityStore();
const required = EntityComponent.Transform | EntityComponent.Health | EntityComponent.AIState;
let lastEntity = -1;
for (let i = 0; i < 80; i++) lastEntity = entities.create(required);
entities.health[lastEntity] = 42;
entities.setAIState(lastEntity, 'chase');
assert.equal(entities.health[lastEntity], 42);
assert.equal(entities.getAIState(lastEntity), 'chase');
assert.equal([...entities.query(required)].length, 80);
entities.destroy(lastEntity);
assert.equal(entities.has(lastEntity), false);
assert.equal([...entities.query(required)].length, 79);
const reusedEntity = entities.create(required);
assert.equal(reusedEntity, lastEntity);
assert.equal(entities.health[reusedEntity], 0);
assert.equal(entities.x[reusedEntity], 0);
assert.equal(entities.getAIState(reusedEntity), 'idle');

const dungeonA = dungeonFloorBlueprint('crypt_alpha', 2);
const dungeonB = dungeonFloorBlueprint('crypt_alpha', 2);
assert.deepEqual(dungeonA, dungeonB);
assert.equal(dungeonA.rooms.length, 4);
assert.equal(dungeonA.areas.length, 7);
const dungeonNextFloor = dungeonFloorBlueprint('crypt_alpha', 3);
assert.notDeepEqual(dungeonA, dungeonNextFloor);
const containsPoint = (area, [x, z]) => Math.abs(x - area.x) <= area.w / 2 && Math.abs(z - area.z) <= area.d / 2;
assert.ok(dungeonA.areas.some(area => containsPoint(area, dungeonA.next)));
assert.ok(dungeonA.rooms.some(area => containsPoint(area, dungeonA.bossSpawn)));
assert.ok(dungeonA.rooms.some(area => containsPoint(area, dungeonA.secretChest)));
let dungeonFloorCount = 0;
for (const dungeon of Object.values(DUNGEONS)) for (let floor = 0; floor < dungeon.floors; floor++) {
  dungeonFloorCount++;
  const layout = dungeonFloorBlueprint(dungeon.id, floor);
  assert.deepEqual(layout, dungeonFloorBlueprint(dungeon.id, floor), `${dungeon.id} floor ${floor} should be deterministic`);
  const spawnPoints = [
    [0, 15], layout.next, layout.bossSpawn, layout.secretChest, [-6, 11],
    [layout.hub.x - 5, layout.hub.z + 1], [layout.hub.x + 5, layout.hub.z + 1],
    [layout.side.x - layout.branch * 2.5, layout.side.z + 2.5],
    [-6, -32], [6, -32], [-7, -36], [7, -36],
  ];
  for (const [index, point] of spawnPoints.entries()) {
    assert.ok(layout.areas.some(area => containsPoint(area, point)), `${dungeon.id} floor ${floor} point ${index} must be walkable`);
  }
  const overlaps = (a, b) => Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) > 1e-4 &&
    Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2) > 1e-4;
  const connected = new Set([0]);
  const pendingAreas = [0];
  while (pendingAreas.length) {
    const current = pendingAreas.pop();
    for (let index = 0; index < layout.areas.length; index++) {
      if (!connected.has(index) && overlaps(layout.areas[current], layout.areas[index])) {
        connected.add(index);
        pendingAreas.push(index);
      }
    }
  }
  assert.equal(connected.size, layout.areas.length, `${dungeon.id} floor ${floor} must have no isolated rooms`);
}
assert.equal(dungeonFloorCount, 65, 'validate every authored dungeon floor');
const wolfCave = DUNGEONS.cueva_lobos;
assert.deepEqual([0, 1, 2, 3].map(index => dungeonEncounterLevel(wolfCave, 0, index)), [5, 6, 7, 5]);
assert.deepEqual(dungeonFloorLevelRange(wolfCave, 2, 6), [9, 11]);
assert.ok(dungeonEncounterLevel(wolfCave, 2, 0) > dungeonEncounterLevel(wolfCave, 0, 0));
assert.deepEqual(scaleDungeonRewards({ level: 2, xp: 14, gold: [3, 7] }, 6), { xp: 42, gold: [9, 21] });
assert.deepEqual(scaleDungeonRewards({ level: 2, xp: 14, gold: [3, 7] }, 6, true), { xp: 63, gold: [14, 32] });
assert.equal(raidDue(VILLAGE_RAID_INTERVAL - 1, 0, 12, false), false);
assert.equal(raidDue(VILLAGE_RAID_INTERVAL, 0, 12, false), true);
assert.equal(raidDue(VILLAGE_RAID_INTERVAL * 3, 0, 11, false), false);
assert.equal(raidDue(VILLAGE_RAID_INTERVAL * 3, 0, 60, true), false);
const nearbyVillage = { id: 'pueblo_roble', regionId: 'aldea_mistral', radius: 30, x: 10, z: 5 };
assert.equal(nearestRaidSettlement([
  { id: 'aldoria', regionId: 'aldoria', radius: 110, x: 0, z: 0 },
  { id: 'ciudad_ceniza', regionId: 'imperio_demoniaco', radius: 40, x: 5, z: 0 },
  nearbyVillage,
], 12, 8)?.id, 'pueblo_roble');
assert.deepEqual(raidSpawnPoints(nearbyVillage, 900), raidSpawnPoints(nearbyVillage, 900));
assert.equal(raidSpawnPoints(nearbyVillage, 900).length, 4);
const raidManager = new VillageRaidManager();
const activeRaid = raidManager.start(nearbyVillage.id, 500, 2);
assert.ok(activeRaid);
assert.equal(raidManager.recordKill(['village_raid', `raid_${activeRaid.id}`]), undefined);
const repelled = raidManager.recordKill(['village_raid', `raid_${activeRaid.id}`]);
assert.equal(repelled?.outcome, 'repelled');
assert.equal(raidManager.priceMultiplier(nearbyVillage.id), 1);
const unresolved = new VillageRaidManager();
unresolved.start(nearbyVillage.id, 1000, 1);
const failedRaid = unresolved.update(1120);
assert.equal(failedRaid?.outcome, 'failed');
assert.equal(unresolved.priceMultiplier(nearbyVillage.id), 1.12);
assert.equal(unresolved.damageLevel(nearbyVillage.id), 1);
const restoredRaid = new VillageRaidManager();
restoredRaid.load(unresolved.serialize());
assert.equal(restoredRaid.priceMultiplier(nearbyVillage.id), 1.12);
const malformedRaid = new VillageRaidManager();
malformedRaid.load({ active: { id: 'broken', townId: nearbyVillage.id, startedAt: 10, resolveAt: 130, remaining: 0 }, damagedVillages: {} });
assert.equal(malformedRaid.current, undefined, 'invalid empty raid saves must not later damage a village');
assert.equal(malformedRaid.damageLevel(nearbyVillage.id), 0, 'malformed damage data should be ignored');
const boundedRaid = new VillageRaidManager();
assert.equal(boundedRaid.start(nearbyVillage.id, 200, 99)?.remaining, 4, 'restored raid capacity matches spawn reconstruction');
assert.equal(unresolved.repairOne(nearbyVillage.id), 0);
assert.equal(unresolved.priceMultiplier(nearbyVillage.id), 1);
const reconstructionManager = new VillageRaidManager();
reconstructionManager.start(nearbyVillage.id, 2000, 1);
reconstructionManager.update(2120);
const repairResults = [];
const repairEconomy = { spendGold: amount => amount === 420 };
const repairChoice = villageReconstructionChoice(nearbyVillage.id, reconstructionManager, repairEconomy, result => repairResults.push(result));
assert.equal(repairChoice.text, 'Contribuir a la reconstrucción · 420 monedas');
repairChoice.onPick();
assert.equal(repairResults[0].kind, 'repaired');
assert.equal(reconstructionManager.damageLevel(nearbyVillage.id), 0);
const aftermathTown = {
  id: nearbyVillage.id,
  group: new THREE.Group(),
  buildings: ['house', 'smith'].map((kind, index) => ({
    id: `site_${index}`, kind, name: kind, pos: new THREE.Vector3(index * 8, 0, 0), rot: 0, w: 7, d: 6, h: 4.5,
  })),
};
const aftermath = new VillageAftermath();
aftermath.apply(aftermathTown, 2);
assert.equal(aftermathTown.group.children[0].children.length, 2, 'raid damage should leave visible debris at two buildings');
aftermath.apply(aftermathTown, 0);
assert.equal(aftermathTown.group.children.length, 0, 'rebuilding should clear village damage visuals');
const guildMarket = new RpgSystems({
  items: [{ id: 'ore_sample', name: 'Mena de prueba', kind: 'material', price: 100 }],
  npcs: [{ id: 'gremio_prueba', name: 'Gremio', services: ['guild'] }],
  quests: [], initialGold: 1000,
});
guildMarket.inventory.add('ore_sample', 2);
assert.equal(guildMarket.quoteBuy('gremio_prueba', 'ore_sample'), undefined);
assert.ok((guildMarket.quoteSell('gremio_prueba', 'ore_sample')?.unitPrice ?? 0) > 0);
assert.equal(guildMarket.sellTo('gremio_prueba', 'ore_sample', 1).ok, true);
assert.equal(guildMarket.inventory.count('ore_sample'), 1);
const nara = NPCS.find(npc => npc.id === 'nara_hunter');
const romanceGame = new RpgSystems({ items: [], npcs: [nara], quests: [], initialGold: 300 });
const romanceSystem = new RomanceSystem(romanceGame.npcs, romanceGame.economy);
assert.equal(romanceSystem.dinner('nara_hunter', 1, 12).ok, false);
assert.equal(romanceSystem.dinner('nara_hunter', 1, 18).ok, true);
assert.equal(romanceSystem.dinner('nara_hunter', 1, 19).ok, false);
for (let day = 2; day <= 5; day++) assert.equal(romanceSystem.dinner('nara_hunter', day, 18).ok, true);
assert.equal(romanceSystem.begin('nara_hunter').ok, false);
assert.equal(romanceSystem.dinner('nara_hunter', 6, 18).ok, true);
assert.equal(romanceSystem.begin('nara_hunter').ok, true);
assert.equal(romanceSystem.begin('nara_hunter').ok, false);
assert.equal(romanceGame.economy.gold, 300 - 6 * 30);
const mining = new MiningSystem(new THREE.Scene(), () => 0);
const firstVein = mining.group.children[0];
const veinPosition = firstVein.position;
const veinTarget = mining.nearby(veinPosition.x, veinPosition.z, 0);
assert.ok(veinTarget && !veinTarget.exhausted);
const mined = mining.mine(veinTarget.id, 0);
assert.ok(mined && mined.qty >= 1);
assert.equal(mining.nearby(veinPosition.x, veinPosition.z, 1)?.exhausted, true);
mining.load(mining.serialize());
mining.update(21600);
assert.equal(mining.nearby(veinPosition.x, veinPosition.z, 21600)?.exhausted, false);
mining.load({ malformed: true });
assert.equal(mining.nearby(veinPosition.x, veinPosition.z, 0)?.exhausted, false, 'invalid mining saves should reset safely');
assert.equal(mining.mine(veinTarget.id, Number.NaN), undefined, 'invalid game time must not poison deposit respawn state');
const enemyDef = id => ENEMIES.find(enemy => enemy.id === id);
assert.equal(enemyAttackStyle(enemyDef('lobo_cachorro')), 'pounce');
assert.equal(enemyAttackStyle(enemyDef('slime_verde')), 'hop');
assert.equal(enemyAttackStyle(enemyDef('arania_gigante')), 'web');
assert.equal(enemyAttackStyle(enemyDef('demonio_hechicero')), 'projectile');
assert.equal(enemyAttackStyle(enemyDef('senor_demonio')), 'slam');
assert.equal(doorPromptState({ isOpen: false, isLocked: false }).text, 'Abrir puerta');
assert.equal(doorPromptState({ isOpen: true, isLocked: false }).text, 'Entrar');
assert.equal(doorPromptState({ isOpen: true, isLocked: true, requiredKey: 'Llave del castillo' }).action, 'locked');
assert.equal(romanceStage(25, true, 60, []), 'mutual_interest');
assert.equal(romanceStage(17, true, 100, []), 'unavailable');
assert.equal(romanceStage(25, true, 100, ['romance_partner']), 'partner');
assert.equal(dateAvailableToday([], 4), true);
assert.equal(dateAvailableToday(['romance_date_day_4'], 4), false);
assert.deepEqual(locomotionProfile(false, false, 100), { speed: 3.2, sprinting: false });
assert.deepEqual(locomotionProfile(true, false, 100), { speed: 6.2, sprinting: true });
assert.deepEqual(locomotionProfile(true, false, 0), { speed: 3.2, sprinting: false });
assert.deepEqual(locomotionProfile(true, true, 100), { speed: 2.2, sprinting: false });
const townPoints = npcRoutineWorldPoints({ id: 'mercader', role: 'merchant', home: [-10, 4], work: [8, 12] }, [900, -400]);
assert.deepEqual(townPoints, { home: [890, -396], work: [908, -388] }, 'NPC routines must be offset into their own town');
const royalPost = npcRoutineWorldPoints({ id: 'guardia_real_1', role: 'guard', home: [-8, 52], work: [0, 52] }, [300, 80], [3, 51]);
assert.deepEqual(royalPost, { home: [303, 131], work: [303, 131] }, 'royal guards should use the castle post');
const wallCollision = (x, z, radius) => x + radius > 0.5 && x - radius < 0.8 && Math.abs(z) < 1.1 + radius;
let npcX = 0, npcZ = 0;
for (let i = 0; i < 120; i++) [npcX, npcZ] = resolveNpcStep(npcX, npcZ, 2, 0, 0.08, 1, wallCollision);
assert.ok(npcX < 0.5 + 0.32 || Math.abs(npcZ) >= 1.1, 'NPC should route around solid wall instead of crossing it');
assert.equal(hasNpcLineOfSight(0, 0, 2, 0, (x, z, radius) => wallCollision(x, z, radius)), false, 'NPC attacks must not pass through walls');
assert.equal(hasNpcLineOfSight(0, 2, 2, 2, (x, z, radius) => wallCollision(x, z, radius)), true, 'NPC attacks should work with a clear approach');
assert.equal(getsAdventurerKillRewards('player'), true);
assert.equal(getsAdventurerKillRewards('party'), true, 'companions should share kill progression');
assert.equal(getsAdventurerKillRewards('world'), false, 'guards should not grant passive player XP for every kill');
assert.equal(resolveCombatCredit({ player: 1, party: 0, world: 21 }, 22), 'world', 'a tiny tag should not claim a kill');
assert.equal(resolveCombatCredit({ player: 0, party: 3, world: 19 }, 22), 'party', 'meaningful companion participation should share credit');
const creditScene = new THREE.Scene();
const killCredits = [];
const damageSources = [];
const creditCombat = new CombatSystem(creditScene, combatAudio, {
  playerPosition: () => new THREE.Vector3(), playerRotation: () => 0,
  playerDamage() {}, onDamage: (_amount, _critical, _position, _element, source) => damageSources.push(source),
  onEnemyKilled: (_def, _position, _skill, credit) => killCredits.push(credit),
});
const makeCreditTarget = () => ({ runtime: {
  hp: 22, maxHp: 22, def: ENEMIES.find(enemy => enemy.id === 'slime_verde'), group: new THREE.Group(),
  state: 'idle', timer: 0, exposedTimer: 0,
} });
const guardTarget = makeCreditTarget();
creditCombat.enemies.push(guardTarget);
creditCombat.guardStrike(guardTarget, 100);
assert.deepEqual(killCredits, ['world'], 'a guard kill should be recorded as world defense');
assert.equal(damageSources[0], 'world', 'guard damage should be marked as world combat, not player hits');
const partyTarget = makeCreditTarget();
creditCombat.enemies.push(partyTarget);
creditCombat.companionStrike(partyTarget, 100, 'physical', false, new THREE.Vector3());
assert.deepEqual(killCredits, ['world', 'party'], 'companion kills should be credited to the adventuring party');
assert.equal(damageSources[1], 'party', 'companion hits should be attributed separately from player hits');
const assistedTarget = makeCreditTarget();
assistedTarget.runtime.group.position.set(0, 0, 1);
creditCombat.enemies.push(assistedTarget);
creditCombat.melee({ position: () => new THREE.Vector3(), crit: 0 }, 4, 2);
creditCombat.guardStrike(assistedTarget, 100);
assert.deepEqual(killCredits, ['world', 'party', 'player'], 'meaningful player damage should retain kill credit when a guard lands the final hit');
assert.deepEqual(applyWildlifeDamage(9, 4), { hp: 5, killed: false });
assert.deepEqual(applyWildlifeDamage(4, 8), { hp: 0, killed: true });
assert.ok(WILDLIFE_HUNTING.rabbit.drops.some(drop => drop.id === 'carne_conejo'));
assert.ok(WILDLIFE_HUNTING.boar.drops.some(drop => drop.id === 'carne_jabali'));
assert.equal(ITEMS.find(item => item.id === 'carne_ciervo')?.kind, 'food');
assert.ok(RECIPES.some(recipe => recipe.id === 'r_carne_conejo_asada' && recipe.result === 'carne_asada'));
const wallCombat = new CombatSystem(new THREE.Scene(), combatAudio, {
  playerPosition: () => new THREE.Vector3(), playerRotation: () => 0,
  playerDamage() {}, onDamage() {}, onEnemyKilled() {},
  collides: (x, z, radius) => Math.abs(z - 0.5) < 0.12 + radius && Math.abs(x) < 1.5,
});
const behindWall = { runtime: {
  hp: 100, maxHp: 100, def: { id: 'behind_wall', scale: 1 }, group: new THREE.Group(),
  state: 'chase', timer: 0, exposedTimer: 0,
}};
behindWall.runtime.group.position.set(0, 0, 1);
wallCombat.enemies.push(behindWall);
wallCombat.melee(combatPlayer, 40, 2);
assert.equal(behindWall.runtime.hp, 100, 'player melee must not hit through solid walls');
const romanceCandidates = NPCS.filter(npc => npc.romanceable);
assert.equal(romanceCandidates.length, 7);
assert.ok(romanceCandidates.every(npc => npc.age >= 18 && npc.schedule.some(entry => entry.place === 'tavern')));
assert.deepEqual([enemyBossPhase(4000, 4000, 4), enemyBossPhase(3000, 4000, 4), enemyBossPhase(2000, 4000, 4), enemyBossPhase(1000, 4000, 4), enemyBossPhase(0, 4000, 4)], [0, 1, 2, 3, 3]);
assert.equal(enemyBossPhase(1, 10, 1), 0);
assert.ok(enemyAttackWindup(enemyDef('senor_demonio')) >= 0.28);
assert.ok(enemyAttackImpact(enemyDef('senor_demonio'), 100) > enemyAttackImpact(enemyDef('lobo_cachorro'), 100));
assert.ok(enemyImpactRange(enemyDef('senor_demonio')) > enemyImpactRange(enemyDef('lobo_cachorro')));
assert.equal(enemyTelegraphRadius(enemyDef('demonio_hechicero')), 0);
assert.ok(enemyTelegraphRadius(enemyDef('senor_demonio')) > enemyTelegraphRadius(enemyDef('lobo_cachorro')));
assert.equal(companionRecruitmentResult([], 'nara_hunter', 4, 4, 8), 'available');
assert.equal(companionRecruitmentResult(['nara_hunter'], 'nara_hunter', 10, 4, 8), 'already_recruited');
assert.equal(companionRecruitmentResult(['a', 'b', 'c'], 'mira_hechicera', 10, 3, 9), 'party_full');
assert.equal(companionRecruitmentResult([], 'kael_guerrero', 5, 7, 7), 'level_too_low');
assert.equal(companionRecruitmentResult([], 'grim_bounty', 20, 10, -2), 'relation_too_low');
const archerSupport = companionCombatProfile('archer', 4);
assert.equal(archerSupport.ranged, true);
assert.equal(archerSupport.element, 'physical');
assert.equal(archerSupport.range, 22);
assert.equal(archerSupport.damage, 28);
const mageSupport = companionCombatProfile('mage', 3);
assert.equal(mageSupport.ranged, true);
assert.equal(mageSupport.element, 'fire');
assert.equal(mageSupport.cooldown, 2.1);
const swordsmanSupport = companionCombatProfile('swordsman', 7);
assert.equal(swordsmanSupport.ranged, false);
assert.equal(swordsmanSupport.damage, 47.5);

console.log('Core smoke passed: day/night clock and weather determinism, village raid recovery/aftermath, dungeon thresholds/landmarks, citizen dialogue, market, mining, wildlife hunting, projectile/melee LOS, kill attribution, skill mastery, saves, boss phases, doors, romance, locomotion, and NPC posts.');
