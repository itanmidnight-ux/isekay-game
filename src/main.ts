import { terrainWetness } from './render/TextureGen';
import { RenderPipeline } from './core/RenderPipeline';
import { auditVisibleMeshes } from './render/QualityAudit';
import { Caravans } from './game/Caravans';
import { buildSkyReflections, skyWeather } from './render/SkyReflections';
import { sweepMovement } from './core/SweptMovement';
import { DoorPanel } from './world/DoorPanel';
import * as THREE from 'three';
import './style.css';
import { bus } from './core/Bus';
import { Input } from './core/Input';
import { SaveManager, newPlayer } from './core/Save';
import { GameLoop } from './core/GameLoop';
import { AudioSystem } from './systems/Audio';
import { Player, maxHp, maxMp, attackPower, blockDamageMultiplier, elementalDamageMultiplier, physicalDamage, weaponAttackCooldown, xpNeeded } from './game/Player';
import { World } from './game/World';
import { CombatSystem, getsAdventurerKillRewards, type CombatCredit } from './game/Combat';
import { Progression } from './game/Progression';
import { GameUI, type UIState } from './game/UI';
import { awakenSealedGift, creatorToPlayer, createCreatorState } from './game/Creator';
import { RpgSystems } from './systems/RpgSystems';
import type { TransactionResult } from './systems/Economy';
import { ITEM_BY_ID, ITEMS, RECIPES } from './data/items';
import { NPCS } from './data/npcs';
import { QUESTS } from './data/quests';
import { ENEMIES } from './data/enemies';
import { SKILLS } from './data/skills';
import { REGIONS, POIS, regionAt } from './data/regions';
import { GUILDS, FACTIONS, guildById, guildRank, factionRank } from './data/guilds';
import type { PlayerSave, Settings, NpcDef, EnemyDef, SkillDef } from './data/types';
import { MobileUI } from './ui/mobile/MobileUI';
import { NpcActors, type NpcActor } from './game/NpcActors';
import { citizenGreeting, citizenResponse } from './systems/CitizenDialogue';
import { hasNpcLineOfSight } from './game/NpcCombat';
import { CameraRig } from './game/CameraRig';
import { ViewModel } from './game/ViewModel';
import { AmbientLife, type WildlifeStrikeResult } from './game/AmbientLife';
import { DungeonRoom } from './game/Dungeon';
import { LootSystem } from './game/Loot';
import { MiningSystem } from './game/Mining';
import { JobSystem } from './systems/Jobs';
import { ForgeOrderSystem } from './systems/ForgeOrders';
import { weaponCondition, weaponPowerMultiplier, weaponRepairCost } from './systems/WeaponCondition';
import { SurvivalSystem } from './systems/Survival';
import { dungeonFloorLevelRange, dungeonEncounterLevel, scaleDungeonRewards } from './systems/DungeonProgression';
import { nearestRaidSettlement, raidDue, raidSpawnPoints, VillageRaidManager, type VillageRaidSave } from './systems/VillageRaids';
import { companionRecruitmentResult } from './systems/CompanionParty';
import { companionCombatProfile } from './systems/CompanionCombat';
import { beginGuildExam, guildExamReady, registerAtGuild } from './systems/GuildRegistration';
import { royalAudienceRequirements, royalDebriefReady } from './systems/RoyalAudience';
import { practiceLearnedSkill, skillTrainingQuote } from './systems/SkillTraining';
import { HomeStorageSystem, homePurchasePrice } from './systems/HomeStorage';
import { villageReconstructionChoice } from './systems/VillageReconstruction';
import { canResolveEnding, endingNpcReaction, endingOptions, type EndingId } from './systems/Endings';
import { RomanceSystem, romanceStage } from './systems/Romance';
import { locomotionProfile, terrainSpeedMultiplier, type TravelSurface } from './systems/Locomotion';
import { GuildContracts, type GuildContract } from './systems/GuildContracts';
import { dungeonById, type DungeonDef } from './data/dungeons';
import { makeTextTexture } from './render/Materials';
import { DoorSystem, createDoorFromBuilding } from './game/DoorSystem';
import { InteriorManager, resolveInteriorKind, type InteriorKind } from './game/InteriorManager';
import { gameplayEntityStore } from './core/ECS';
import { advanceWorldClock, REAL_SECONDS_PER_GAME_HOUR, WorldAtmosphere } from './game/Atmosphere';
import { GLB_ASSETS, loadGLB } from './loaders/GLBLoader';

interface ActiveDungeon {
  def: DungeonDef;
  floor: number;
  room: DungeonRoom;
  returnPosition: THREE.Vector3;
  returnRotation: number;
  cleared: boolean;
  secretChestClaimed: boolean;
  checkpointActivated: boolean;
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui') as HTMLElement;
const boot = document.getElementById('boot') as HTMLElement;
const bootMsg = document.getElementById('bootmsg') as HTMLElement;

const settings: Settings = {
  quality: 'high', cameraSens: 1, inversion: false, music: 0.55, sfx: 0.8,
  showDamage: true, autoSave: true, leftHanded: false, uiScale: 1,
  renderScale: 1, showFps: false, language: 'es',
};

class Game {
  renderer!: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera!: THREE.PerspectiveCamera;
  input!: Input;
  save = new SaveManager();
  audio = new AudioSystem();
  world!: World;
  player?: Player;
  combat!: CombatSystem;
  loot!: LootSystem;
  mining!: MiningSystem;
  jobs = new JobSystem();
  forgeOrders = new ForgeOrderSystem();
  survival = new SurvivalSystem();
  contracts!: GuildContracts;
  progression = new Progression();
  rpg!: RpgSystems;
  private romance!: RomanceSystem;
  ui!: GameUI;
  mobile?: MobileUI;
  npcs!: NpcActors;
  life?: AmbientLife;
  rig!: CameraRig;
  viewModel?: ViewModel;
  doors!: DoorSystem;
  interiors!: InteriorManager;
  atmosphere!: WorldAtmosphere;
  dungeon?: ActiveDungeon;
  state: UIState;
  private gameLoop?: GameLoop;
  private previousPlayerPosition = new THREE.Vector3();
  private currentPlayerPosition = new THREE.Vector3();
  private previousPlayerRotation = 0;
  private currentPlayerRotation = 0;
  private interpolatedPlayer?: Player;
  private previousCameraPosition = new THREE.Vector3();
  private currentCameraPosition = new THREE.Vector3();
  private previousCameraQuaternion = new THREE.Quaternion();
  private currentCameraQuaternion = new THREE.Quaternion();
  gameTime = 0;
  private caravans?: Caravans;
  lastRaidAt = 0;
  private villageRaids = new VillageRaidManager();
  private homeStorage = new HomeStorageSystem();
  playerSave?: PlayerSave;
  cameraYaw = Math.PI;
  cameraPitch = 0.26;
  cameraDistance = 7.5;
  interactTarget?: { label: string; action: () => void };
  skillCooldowns = new Map<string, number>();
  fps = 0;
  frameCount = 0;
  fpsTimer = 0;
  /** Resolución dinámica: conserva el detalle y solo baja si el móvil se ahoga. */
  private dynamicScale = 1;
  private adaptTimer = 0;
  private shadowTimer = 0;
  private sunLight?: THREE.DirectionalLight;
  private autosaveTimer = 0;
  private spawnTimer = 0;
  private healerCooldown = 0;
  private beacon?: THREE.Sprite;
  private footstepTimer = 0;
  private footing: TravelSurface = 'grass';
  private groundMoisture = 0;
  private lastRestockHour = -1;
  private gatesClosed = false;
  /** NPC con el que se está negociando (para el panel de tienda). */
  shopNpcId?: string;
  /** Estado de visibilidad de la capa de juego (oculta en el lobby). */
  private gameplayVisible = true;
  private dungeonTransitioning = false;
  private dungeonFade?: HTMLDivElement;

  constructor() {
    this.state = {
      player: newPlayer('Astra'),
      settings, screen: 'title',
      creator: createCreatorState(), activeQuest: '',
    };
  }

  async init() {
    await this.save.init();
    this.state.hasResume = !!await this.save.loadAuto();
    const savedSettings = await this.save.loadSettings();
    if (savedSettings) Object.assign(settings, savedSettings);
    this.setupRenderer();
    this.input = new Input(canvas);
    this.setupScene();
    void this.loadAldoriaGuildHouse();
    this.previousCameraPosition.copy(this.camera.position);
    this.currentCameraPosition.copy(this.camera.position);
    this.previousCameraQuaternion.copy(this.camera.quaternion);
    this.currentCameraQuaternion.copy(this.camera.quaternion);
    this.rpg = new RpgSystems({
      items: ITEMS, npcs: NPCS, quests: QUESTS, initialGold: 120,
      player: {
        addXp: amount => this.addXp(amount),
        addSkillPoints: amount => { this.playerSave!.skillPoints += amount; return true; },
        addReputation: (faction, amount) => {
          const f = this.playerSave!.factions.find(x => x.id === faction);
          if (f) f.rep = Math.max(-100, Math.min(100, f.rep + amount));
          return true;
        },
      },
    });
    this.romance = new RomanceSystem(this.rpg.npcs, this.rpg.economy);
    this.assignRegionalMarkets();
    this.contracts = new GuildContracts({
      gold: amount => this.rpg.economy.addGold(amount),
      xp: amount => this.addXp(amount),
      guildXp: amount => { if (this.playerSave) this.playerSave.guildXp += amount; },
      completed: contract => { this.notify(`Contrato completado: ${contract.title}`, 'quest'); this.audio.questComplete(); this.syncInventory(); },
    });
    this.ui = new GameUI(uiRoot, this.state, {
      newGame: creator => this.startNewGame(creator),
      loadGame: (slot = 0) => this.loadGame(slot),
      saveGame: (slot = 1) => this.saveGame(false, slot),
      listSaveSlots: () => this.save.listSlots(),
      quit: () => this.quitToTitle(),
      learnSkill: id => this.learnSkillWithJobs(id),
      assignStat: (stat, amount) => {
        if (this.playerSave && this.progression.spendStat(this.playerSave, stat as any, amount)) this.notify('Atributo mejorado', 'good');
        else this.notify('No tienes puntos', 'bad');
      },
      equip: id => { if (this.playerSave) { this.rpg.inventory.equip(id); this.syncInventory(); } },
      useItem: id => this.useItem(id),
      craft: id => this.craft(id),
      acceptQuest: id => {
        const result = this.rpg.quests.start(id, this.playerSave?.level ?? 1);
        if (result.ok) { this.notify('Misión aceptada', 'good'); this.rpg.syncCollectObjectives(); this.updateQuestMarkers(); }
        else this.notify('Misión no disponible', 'bad');
      },
      talkNpc: id => this.talkNpc(id),
      trackQuest: id => { this.state.trackedQuest = id; this.updateBeacon(); },
      startGame: () => this.enterGame(),
      setSetting: (key, value) => { (settings as any)[key] = value; this.applySettings(); this.save.saveSettings(settings); },
      quickSkill: slot => this.useQuickSkill(slot),
    });
    this.ui.render();
    this.setupMobileUI();
    this.setupNpcs();
    this.bindEvents();
    boot.style.display = 'none';
    this.gameLoop = new GameLoop(dt => this.fixedUpdate(dt), (alpha, dt) => this.renderFrame(alpha, dt));
    this.gameLoop.start();
  }

  // ---------------------------------------------------------------------------
  // Escena y render
  // ---------------------------------------------------------------------------

  setupRenderer() {
    const width = Math.max(1, window.visualViewport?.width ?? window.innerWidth);
    const height = Math.max(1, window.visualViewport?.height ?? window.innerHeight);
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: settings.quality !== 'low', powerPreference: 'high-performance', alpha: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = settings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
  }

  private pixelRatio() {
    const base = window.devicePixelRatio || 1;
    const cap = settings.quality === 'low' ? 1 : settings.quality === 'medium' ? 1.25 : settings.quality === 'high' ? 1.5 : 2;
    return Math.min(base, cap) * (settings.renderScale || 1) * this.dynamicScale;
  }

  private skyReflections?: THREE.WebGLRenderTarget;
  private lastReflection = -100;
  private pipeline?: RenderPipeline;

  private refreshReflections(force = false) {
    if (settings.quality === 'low' || this.dungeon || this.interiors?.current) return;
    const period = settings.quality === 'ultra' ? 9 : 20;
    if (!force && skyWeather.elapsed >= this.lastReflection && skyWeather.elapsed - this.lastReflection < period) return;
    if (!force && this.fps > 0 && this.fps < 15) return;
    const previous = this.skyReflections;
    this.skyReflections = buildSkyReflections(this.renderer);
    this.scene.environment = this.skyReflections.texture;
    this.lastReflection = skyWeather.elapsed;
    previous?.dispose();
  }

  private configureReflections() {
    if (settings.quality === 'low') {
      this.scene.environment = null;
      return;
    }
    if (this.skyReflections) this.scene.environment = this.skyReflections.texture;
    else this.refreshReflections(true);
    this.scene.environmentIntensity = 0.45;
  }

  setupScene() {
    const width = Math.max(1, window.visualViewport?.width ?? window.innerWidth);
    const height = Math.max(1, window.visualViewport?.height ?? window.innerHeight);
    this.scene.background = new THREE.Color(0x8db9df);
    this.configureReflections();
    this.scene.fog = new THREE.FogExp2(0xa9c8df, 0.0042);
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 700);
    this.camera.position.set(0, 8, 18);
    this.scene.add(this.camera);
    const renderSize = this.renderer.getSize(new THREE.Vector2());
    this.pipeline = new RenderPipeline(this.renderer, this.scene, this.camera);
    this.pipeline.resize(renderSize.x, renderSize.y, this.renderer.getPixelRatio());
    this.pipeline.configure(settings.quality);
    this.viewModel = new ViewModel({
      camera: this.camera,
      skin: this.state.player.appearance.skin ? new THREE.Color(this.state.player.appearance.skin).getHex() : 0xf2c9a6,
      outfit: new THREE.Color(this.state.player.appearance.outfitColor).getHex(),
    });
    const hemi = new THREE.HemisphereLight(0xc9e3ff, 0x4b4238, 1.5);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffefd0, 2.2);
    sun.position.set(70, 110, 45);
    this.sunLight = sun;
    this.configureShadows();
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 2.1;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.atmosphere = new WorldAtmosphere(this.scene, sun, hemi, this.audio, settings.quality);
    this.world = new World(this.scene, { quality: settings.quality });
    this.mining = new MiningSystem(this.scene, (x, z) => this.world.height(x, z));
    this.interiors = new InteriorManager(this.scene);
    this.loot = new LootSystem(this.scene);
    this.rig = new CameraRig({
      camera: this.camera,
      input: this.input,
      world: this.world,
      groundHeight: (x, z) => this.groundAt(x, z),
      collides: (x, z, radius) => this.collisionAt(x, z, radius),
      playerPosition: () => this.player?.root.position ?? new THREE.Vector3(),
      playerEyeHeight: () => 1.63 * (this.player?.root.scale.y ?? 1),
      playerRotation: () => this.player?.root.rotation.y ?? 0,
      setPlayerRotation: (angle) => { if (this.player) this.player.root.rotation.y = angle; },
    });
    this.doors = new DoorSystem(this.input, this.camera);
    // Registrar puertas de todos los edificios una sola vez. Los modelos
    // procedurales pueden seguir cambiando sin romper el contrato de puerta.
    for (const place of this.world.towns.values()) {
      for (const building of place.instance.buildings) {
        const worldDoor = building.door.clone();
        worldDoor.x += place.center.x;
        worldDoor.z += place.center.z;
        if (building.doorMesh) {
          this.doors.registerExistingDoor(building.id, worldDoor, building.rot, building.doorMesh);
        } else {
          const door = createDoorFromBuilding(building.id, worldDoor, building.rot);
          // Los edificios sin panel propio reciben uno local al grupo de ciudad.
          door.doorMesh.position.copy(building.door);
          place.instance.group.add(door.doorMesh);
          this.doors.registerDoor(door);
        }
      }
    }
    this.combat = new CombatSystem(this.scene, this.audio, {
      playerPosition: () => this.player?.root.position ?? new THREE.Vector3(),
      playerRotation: () => this.player?.root.rotation.y ?? 0,
      playerAimDirection: () => this.camera.getWorldDirection(new THREE.Vector3()),
      playerDamage: (amount, element) => this.damagePlayer(amount, element),
      playerDash: distance => this.skillDash(distance),
      playerBuff: skill => this.applySkillBuff(skill),
      playerStatus: (status, duration, factor) => {
        if (status !== 'slow' || !this.player) return;
        this.player.runtime.slowTimer = Math.max(this.player.runtime.slowTimer, duration);
        this.player.runtime.slowFactor = Math.min(this.player.runtime.slowFactor, factor);
        this.notify('La telaraña te ralentiza. Esquiva para escapar.', 'warn');
      },
      onEnemyKilled: (def, position, _skillId, credit) => this.enemyKilled(def, position, credit),
      onDamage: (amount, crit, position, _element, source) => {
        this.showDamage(amount, crit, position);
        if (source === 'player') this.mobile?.hitConfirm(crit);
      },
      onSkillUse: (skillId, hit, killed) => this.handleSkillMastery(skillId, hit, killed),
      onWildlifeHit: (position, damage, radius) => this.strikeWildlifeProjectile(position, damage, radius),
      combatTargets: () => this.npcs?.combatTargets() ?? [],
      groundHeight: (x, z) => this.groundAt(x, z),
      collides: (x, z, radius) => this.collisionAt(x, z, radius),
    });
  }

  private async loadAldoriaGuildHouse() {
    const town = this.world.towns.get('aldoria')?.instance;
    const building = town?.buildings.find(entry => entry.id === 'aldoria_guild');
    if (!town || !building) return;
    try {
      const asset = await loadGLB(GLB_ASSETS.guildHouse);
      const structure = new THREE.Group();
      structure.name = 'aldoria-guildhouse-glb';
      structure.position.copy(building.pos);
      structure.rotation.y = building.rot;
      structure.scale.set(building.w / 10, building.h / 8, building.d / 8);
      const hinge = asset.scene.getObjectByName('GuildDoorHinge');
      if (!hinge?.parent) throw new Error('El modelo del gremio no contiene la bisagra de la puerta.');
      const door = new DoorPanel();
      door.position.set(0, 0, hinge.position.z);
      hinge.parent.add(door);
      const hingeX = hinge.position.x;
      hinge.position.x = 0;
      hinge.position.z = 0;
      door.addLeaf(hingeX, -1, hinge);
      structure.add(asset.scene);
      town.group.add(structure);
      this.doors.replaceDoorPanel(`door_${building.id}`, door);
      building.visualRoot && (building.visualRoot.visible = false);
    } catch (error) {
      console.warn('No se pudo cargar el modelo detallado del gremio; se conserva el modelo procedural.', error);
    }
  }

  setupNpcs() {
    this.npcs = new NpcActors(this.scene, NPCS, {
      groundY: (x, z) => this.world.height(x, z),
      townOffset: townId => {
        const center = this.world.towns.get(townId)?.center;
        return center ? [center.x, center.z] : [0, 0];
      },
      townAnchor: (townId, anchor) => {
        const pos = this.world.towns.get(townId)?.instance.anchors.get(anchor)?.pos;
        return pos ? [pos.x, pos.z] : undefined;
      },
      collides: (x, z, radius) => this.dungeon ? false : this.world.collide(x, z, radius),
    });
    // Habitantes de relleno en cada ciudad.
    for (const place of this.world.towns.values()) {
      this.npcs.spawnVillagers(place.instance.id, place.instance.wander, place.radius > 45 ? 5 : 3);
    }
    this.caravans = new Caravans(this.world.group, id => this.npcs.cloneForInterior(id));
    // Vida ambiental: animales, aves y vecinos que pasean.
    this.life = new AmbientLife(this.scene, {
      groundY: (x, z) => this.world.height(x, z),
      biome: () => {
        if (!this.player) return 'temperate';
        return regionAt(this.player.root.position.x, this.player.root.position.z).biome;
      },
      inTown: () => !!(this.player && this.world.townAt(this.player.root.position.x, this.player.root.position.z, 12)),
      collides: (x, z, radius) => this.world.collide(x, z, radius),
    });
  }

  setupMobileUI() {
    const adapter = {
      vitals: () => this.playerSave ? {
        name: this.playerSave.name, level: this.playerSave.level,
        hp: this.playerSave.hp, maxHp: maxHp(this.playerSave),
        mp: this.playerSave.mp, maxMp: maxMp(this.playerSave),
        xp: this.playerSave.xp, xpNext: xpNeeded(this.playerSave.level),
        gold: this.playerSave.gold, region: this.currentRegionName(),
        hunger: this.playerSave.hunger ?? 100,
        day: this.playerSave.day, hour: this.playerSave.hour,
        heading: this.cameraYaw, weather: this.currentWeather(),
      } : null,
      skills: () => this.quickSkills(),
      learnedSkills: () => this.playerSave ? this.playerSave.skills.map(s => {
        const def = SKILLS.find(d => d.id === s.id);
        if (!def) return null;
        const m = this.progression.getSkillMastery(this.playerSave!, s.id);
        return {
          id: s.id, name: def.name, icon: def.icon, rank: s.rank, mana: def.mana,
          masteryXp: m?.xp ?? s.xp, masteryXpNext: m?.xpNext ?? Progression.skillXpForRank(s.rank),
          powerMult: m?.powerMultiplier ?? 1, cdReduction: m ? (1 - m.cooldownFactor) : 0,
        };
      }).filter(Boolean) as any : [],
      targetEnemy: () => this.targetEnemyView(),
      allSkills: () => SKILLS.map(def => ({
        id: def.id, name: def.name, icon: def.icon,
        rank: this.playerSave?.skills.find(s => s.id === def.id)?.rank ?? 0, mana: def.mana,
      })),
      inventory: () => this.playerSave ? this.playerSave.inventory.map(stack => {
        const item = ITEMS.find(i => i.id === stack.id);
        if (!item) return null;
        const equipped = Object.values(this.playerSave!.equipped).some(e => e?.id === item.id);
        return {
          id: item.id, name: item.name, icon: item.icon, qty: stack.qty, kind: item.kind,
          rarity: item.rarity, desc: item.desc, level: item.level, slot: item.slot,
          equipped, price: item.price, effect: item.effect,
        };
      }).filter(Boolean) as any : [],
      quests: () => this.playerSave ? this.playerSave.quests.active.map(a => {
        const q = QUESTS.find(x => x.id === a.id);
        if (!q) return null;
        return {
          id: q.id, name: q.name, type: q.type, level: q.level, desc: q.desc,
          objectives: q.objectives.map((o, i) => ({ label: o.label, done: a.objectives[i]?.done ?? 0, count: o.count ?? 1 })),
          rewards: q.rewards, tracked: this.state.trackedQuest === q.id,
        };
      }).filter(Boolean) as any : [],
      recipes: () => RECIPES.slice(0, 40).map(r => {
        const output = ITEMS.find(i => i.id === r.result);
        const laborCost = this.forgeLaborCost(r);
        const stationReady = this.isAtRecipeStation(r.station);
        return {
        id: r.id, name: output?.name ?? r.result, output: r.result, outputCount: r.qty,
        ingredients: r.mats.map(m => ({ itemId: m.id, count: m.qty })),
        icon: output?.icon, station: r.station, level: r.level,
        laborCost, workHours: r.time, stationReady, stationName: this.stationKind(r.station),
        canCraft: stationReady && this.rpg.economy.gold >= laborCost && r.mats.every(m => this.rpg.inventory.has(m.id, m.qty)),
        result: {
          itemId: r.result, name: output?.name ?? r.result,
          icon: output?.icon ?? '📦', count: r.qty, qty: r.qty,
        },
        mats: r.mats.map(m => ({
          itemId: m.id, count: m.qty, name: ITEMS.find(i => i.id === m.id)?.name ?? m.id,
          icon: ITEMS.find(i => i.id === m.id)?.icon ?? '📦', qty: m.qty,
          have: this.playerSave?.inventory.find(i => i.id === m.id)?.qty ?? 0,
        })),
      }; }),
      character: () => this.playerSave ? {
        name: this.playerSave.name,
        stats: Object.entries(this.playerSave.stats).map(([key, value]) => ({ key: key as any, value })),
        equipment: Object.entries(this.playerSave.equipped).filter(([, v]) => v).map(([slot, v]) => ({
          slot, name: ITEMS.find(i => i.id === v!.id)?.name ?? v!.id,
          icon: ITEMS.find(i => i.id === v!.id)?.icon ?? '📦',
        })),
        freePoints: this.playerSave.freePoints, skillPoints: this.playerSave.skillPoints,
        affinity: this.playerSave.affinity, difficulty: this.playerSave.difficulty,
      } : null,
      map: () => ({
        terrain: this.world.cartography(),
        regions: REGIONS.map(r => ({
          id: r.id, name: r.name, discovered: this.playerSave?.discovered.includes(r.id),
          danger: r.danger, level: r.level, center: r.center, radius: r.radius,
        })),
        pois: POIS.map(p => ({
          id: p.id, name: p.name, x: p.pos[0], z: p.pos[1], kind: p.kind,
        })),
        player: this.playerSave ? [this.playerSave.position[0], this.playerSave.position[2]] : [0, 0],
      }),
      settings: () => settings,
      interactLabel: () => this.interactTarget?.label ?? '',
      compass: () => this.cameraYaw,
      minimap: () => this.minimapData(),
      toggleLock: () => this.toggleLock(),
      isLocked: () => !!this.rig?.isLocked,
      toggleCameraMode: () => this.toggleCameraMode(),
      isFirstPerson: () => true,
      shop: () => this.shopView(),
      guild: () => this.guildView(),
      forgeOrders: () => this.forgeOrderView(),
      claimForgeOrder: id => this.claimForgeOrder(id),
      weaponCondition: () => this.weaponConditionView(),
      repairWeapon: () => this.repairEquippedWeapon(),
      reputation: () => this.reputationView(),
      buyItem: id => this.buyItem(id),
      sellItem: id => this.sellItem(id),
      donateToGuild: amount => this.donateToGuild(amount),
      joinGuild: (id, cardName) => this.joinGuild(id, cardName),
      startGuildExam: () => this.startGuildExam(),
      openShop: (npcId?: string) => { if (npcId) this.shopNpcId = npcId; this.openPanel('shop'); },
      openGuild: () => this.openPanel('guild'),
      openReputation: () => this.openPanel('reputation'),
      acceptGuildContract: (id: string) => this.acceptGuildContract(id),
      useSkill: slot => this.useQuickSkill(slot),
      assignSkill: (slot: number, skillId: string) => this.assignQuickSkill(slot, skillId),
      useItem: id => this.useItem(id),
      equip: id => { if (this.playerSave) { this.rpg.inventory.equip(id); this.syncInventory(); } },
      unequip: slot => { if (this.playerSave) { this.rpg.inventory.unequip(slot as any); this.syncInventory(); } },
      dropItem: id => {
        if (!this.playerSave) return;
        this.rpg.inventory.remove(id, 1);
        this.syncInventory();
        this.notify('Objeto desechado', 'warn');
      },
      craft: id => this.craft(id),
      learnSkill: id => this.learnSkillWithJobs(id),
      acceptQuest: id => {
        const res = this.rpg.quests.start(id, this.playerSave?.level ?? 1);
        if (res.ok) { this.rpg.syncCollectObjectives(); this.updateQuestMarkers(); }
      },
      abandonQuest: id => { this.rpg.quests.abandon(id); this.syncInventory(); },
      trackQuest: id => { this.state.trackedQuest = id; this.updateBeacon(); },
      saveGame: (slot = 1) => this.saveGame(false, slot),
      loadGame: (slot = 0) => this.loadGame(slot),
      listSaveSlots: () => this.save.listSlots(),
      quitToMenu: () => this.quitToTitle(),
      setSetting: (key: string, value: any) => { (settings as any)[key] = value; this.applySettings(); this.save.saveSettings(settings); },
    };
    this.mobile = new MobileUI({
      root: uiRoot, canvas, input: this.input, bus,
      alwaysShowTouch: false,
      adapter: adapter as any,
    });
    // En el lobby no debe verse el joystick ni los botones de combate.
    this.mobile.setGameplayVisible(false);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    document.addEventListener('pointerdown', () => this.audio.resume(), { once: true });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (this.state.screen === 'game') {
          if (this.mobile?.handleBack()) return;
          this.mobile?.togglePanel('pause');
        }
      }
    });
    // Botón físico "atrás" de Android.
    window.addEventListener('popstate', () => {
      if (this.state.screen === 'game') this.mobile?.handleBack();
    });
    // El APK solicita un guardado al pasar a segundo plano.
    window.addEventListener('isekai-save', () => this.saveGame(true));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.saveGame(true);
    });
    bus.on('notify', p => this.notify(p?.message ?? String(p ?? ''), p?.kind));
    bus.on('quest', p => {
      if (p?.event === 'completed') {
        this.notify('Misión completada: ' + (p.quest?.name ?? ''), 'quest');
        this.audio.quest();
        this.updateQuestMarkers();
      }
    });
  }

  private configureShadows() {
    const sun = this.sunLight;
    if (!sun) return;
    sun.castShadow = settings.quality !== 'low';
    this.renderer.shadowMap.enabled = sun.castShadow;
    const size = settings.quality === 'ultra' ? 1536 : settings.quality === 'high' ? 1024 : 512;
    const reach = settings.quality === 'ultra' ? 70 : settings.quality === 'high' ? 55 : 37;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(size, size);
    }
    const camera = sun.shadow.camera;
    camera.left = camera.bottom = -reach;
    camera.right = camera.top = reach;
    camera.far = 260;
    camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = sun.castShadow;
  }

  applySettings() {
    this.dynamicScale = 1;
    this.renderer.setPixelRatio(this.pixelRatio());
    this.pipeline?.configure(settings.quality);
    const size = this.renderer.getSize(new THREE.Vector2());
    this.pipeline?.resize(size.x, size.y, this.renderer.getPixelRatio());
    this.configureShadows();
    this.world?.setQuality(settings.quality);
    this.configureReflections();
    this.audio.setVolumes(settings.music, settings.sfx);
    this.mobile?.applySettings(settings);
  }

  resize() {
    const width = Math.max(1, window.visualViewport?.width ?? window.innerWidth);
    const height = Math.max(1, window.visualViewport?.height ?? window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(width, height, false);
    this.pipeline?.resize(width, height, this.renderer.getPixelRatio());
  }

  // ---------------------------------------------------------------------------
  // Flujo
  // ---------------------------------------------------------------------------

  startNewGame(creator: UIState['creator']) {
    this.playerSave = creatorToPlayer(creator);
    this.homeStorage.load(this.playerSave.homeStorage);
    this.jobs.load(null);
    this.forgeOrders.load([]);
    this.survival.load(this.playerSave.hunger);
    this.contracts.load(null);
    this.state.player = this.playerSave;
    this.rpg.inventory.clear();
    this.rpg.inventory.load({ inventory: this.playerSave.inventory, equipped: this.playerSave.equipped });
    this.rpg.economy.setGold(this.playerSave.gold);
    this.mining.load([]);
    this.rpg.quests.startAutoStart(this.playerSave.level);
    this.rpg.syncCollectObjectives();
  }

  async loadGame(slot = 0) {
    const save = slot === 0 ? await this.save.loadAuto() : await this.save.loadGame(slot);
    if (!save) { this.notify('No hay partida guardada', 'bad'); return; }
    if (this.dungeon) this.exitDungeon();
    if (this.interiors.current) this.exitBuilding(true);
    this.playerSave = save;
    this.awakenPrivateGift(save);
    this.homeStorage.load(save.homeStorage);
    this.gameTime = Number.isFinite(save.worldState?.gameTime) ? Math.max(0, save.worldState!.gameTime) : 0;
    this.mining.load(save.worldState?.mines);
    this.lastRaidAt = Number.isFinite(save.worldState?.lastRaidAt) ? Math.max(0, save.worldState!.lastRaidAt!) : this.gameTime;
    this.villageRaids.load(save.worldState?.villageRaid as VillageRaidSave | undefined);
    this.jobs.load(save.jobs);
    this.forgeOrders.load(save.forgeOrders);
    this.survival.load(save.hunger);
    this.contracts.load(save.guildContracts);
    this.state.player = save;
    this.rpg.load(save);
    this.refreshGuildRank();
    this.rpg.syncCollectObjectives();
    this.state.screen = 'game';
    this.ui.setState(this.state);
    this.ui.render();
    this.enterGame();
    this.doors.loadState(save.worldState?.doors);
    this.npcs.restoreActors(save.worldState?.npcs);
    this.npcs.restoreCompanionReturns(save.worldState?.companionReturns);
    this.loot.restore(save.worldState?.loot);
    this.restoreDungeonState(save.worldState?.dungeon);
    this.restoreActiveVillageRaid();
    this.applyVillageEconomy();
    this.notify('Partida cargada', 'good');
  }

  enterGame() {
    if (!this.playerSave) return;
    this.mobile?.closePanel();
    this.mobile?.hideDialogue();
    this.pendingStrike = this.queuedAttack = undefined;
    if (this.caravans) this.caravans.passenger = undefined;
    this.npcs.setParty(this.playerSave.companions ?? []);
    if (this.player) {
      this.scene.remove(this.player.root);
      gameplayEntityStore.destroy(this.player.runtime.entityId);
    }
    this.player = new Player(this.playerSave.appearance);
    this.player.root.position.set(...this.playerSave.position);
    this.player.root.rotation.y = this.playerSave.rotation;
    this.syncPlayerEntity();
    this.scene.add(this.player.root);
    this.player.equipWeapon(this.playerSave.equipped.weapon?.id ?? 'espada_oxidada');
    this.viewModel?.setWeapon(this.playerSave.equipped.weapon?.id ?? 'espada_oxidada');
    this.viewModel?.setShield(this.playerSave.equipped.offhand?.id);
    this.viewModel && (this.viewModel.group.visible = this.rig.mode === 'first');
    this.player.root.visible = this.rig.mode !== 'first';
    this.world.update(this.playerSave.position[0], this.playerSave.position[2]);
    this.spawnLocalEnemies();
    this.audio.resume();
    this.audio.setMood(this.currentRegionMusic());
    this.rig.yaw = this.playerSave.rotation + Math.PI;
    this.rig.snap(this.player.root.position);
    this.state.screen = 'game';
    this.ui.setState(this.state);
    this.ui.render();
    document.body.classList.add('in-game');
    this.updateQuestMarkers();
    this.updateBeacon();
    this.notify('Bienvenido a ' + this.currentRegionName(), 'good');
  }

  spawnLocalEnemies() {
    this.combat.clearEnemies();
    if (!this.playerSave || !this.player) return;
    if (this.villageRaids.current) return;
    const p = this.player.root.position;
    // Ciudades y pueblos son zonas seguras protegidas por guardias.
    if (this.world.townAt(p.x, p.z, 24)) return;
    const region = regionAt(p.x, p.z);
    // Los enemigos nacen en "puntos de aparición": cerca de mazmorras, en
    // claros de bosque o en los límites de la región.
    const poi = this.world.nearestPoi(p.x, p.z, 140);
    const poiDist = poi ? Math.hypot(poi.pos[0] - p.x, poi.pos[1] - p.z) : 999;
    const atDungeon = !!poi && (poi.kind === 'dungeon' || poi.kind === 'boss') && poiDist < 110;
    const distFromOrigin = Math.hypot(p.x, p.z);
    // Los jefes ocultos mandan en su guarida/claro; los bosques tienen enemigos escalados para combatir.
    const defs = ENEMIES.filter(e => {
      const levelCap = distFromOrigin < 260 ? 10 : region.level[1] + 4;
      return region.enemies.includes(e.id) && !this.playerSave?.defeatedBosses?.includes(e.id) &&
        (atDungeon || (e.behaviour !== 'boss' && !e.boss && e.level <= levelCap));
    });
    if (poi?.kind === 'boss' && poiDist < 110) {
      const hiddenBoss = ENEMIES.find(e => e.id === poi.id || (poi.region === 'aldoria' && e.id === 'claro_rey_lobo') || (poi.region === 'bosque_ancestral' && e.id === 'bosque_sombra_alfa'));
      if (hiddenBoss && !this.playerSave.defeatedBosses?.includes(hiddenBoss.id)) {
        const by = this.world.height(poi.pos[0], poi.pos[1]);
        this.combat.spawn(hiddenBoss, new THREE.Vector3(poi.pos[0], by, poi.pos[1]));
      }
    }
    if (!defs.length) return;
    const anchor = atDungeon ? { x: poi.pos[0], z: poi.pos[1] } : { x: p.x, z: p.z };
    const count = atDungeon ? 6 : 5;

    for (let i = 0; i < count; i++) {
      const def = defs[i % defs.length];
      const angle = (i / count) * Math.PI * 2 + Math.random();
      const radius = atDungeon ? 10 + Math.random() * 26 : 18 + i * 5;
      const x = anchor.x + Math.cos(angle) * radius;
      const z = anchor.z + Math.sin(angle) * radius;
      const y = this.world.height(x, z);
      this.combat.spawn(def, new THREE.Vector3(x, y, z));
    }
  }

  spawnEnemy(defId: string, distance = 8) {
    const def = ENEMIES.find(e => e.id === defId);
    if (!def || !this.player) return;
    const a = Math.random() * Math.PI * 2;
    const x = this.player.root.position.x + Math.cos(a) * distance;
    const z = this.player.root.position.z + Math.sin(a) * distance;
    this.combat.spawn(def, new THREE.Vector3(x, this.world.height(x, z), z));
  }

  // ---------------------------------------------------------------------------
  // Bucle principal
  // ---------------------------------------------------------------------------

  private fixedUpdate(dt: number) {
    if (this.player) {
      this.previousPlayerPosition.copy(this.player.root.position);
      this.previousPlayerRotation = this.player.root.rotation.y;
      this.interpolatedPlayer = this.player;
    }
    this.previousCameraPosition.copy(this.camera.position);
    this.previousCameraQuaternion.copy(this.camera.quaternion);
    this.input.update();
    const inGame = this.state.screen === 'game';
    if (inGame !== this.gameplayVisible) {
      this.gameplayVisible = inGame;
      // En el lobby, creación y carga NO se ven joystick ni botones de combate.
      this.mobile?.setGameplayVisible(inGame);
    }
    if (inGame && this.mobile?.controlsBlocked) {
      this.input.takeLook();
      if (this.input.consume('menu')) this.mobile.handleBack();
      this.input.clearPresses();
      return;
    }
    if (inGame && this.player && this.playerSave) {
      this.gameTime += dt;
      this.updateGame(dt);
      this.syncPlayerEntity();
    }
  }

  private renderFrame(alpha: number, rawDt: number) {
    const player = this.player;
    const inGame = this.state.screen === 'game';
    if (player && this.interpolatedPlayer !== player) {
      this.previousPlayerPosition.copy(player.root.position);
      this.previousPlayerRotation = player.root.rotation.y;
      this.interpolatedPlayer = player;
    }
    if (player) {
      this.currentPlayerPosition.copy(player.root.position);
      this.currentPlayerRotation = player.root.rotation.y;
      player.root.position.lerpVectors(this.previousPlayerPosition, this.currentPlayerPosition, alpha);
      const rotationDelta = Math.atan2(Math.sin(this.currentPlayerRotation - this.previousPlayerRotation), Math.cos(this.currentPlayerRotation - this.previousPlayerRotation));
      player.root.rotation.y = this.previousPlayerRotation + rotationDelta * alpha;
    }
    this.currentCameraPosition.copy(this.camera.position);
    this.currentCameraQuaternion.copy(this.camera.quaternion);
    this.camera.position.lerpVectors(this.previousCameraPosition, this.currentCameraPosition, alpha);
    this.camera.quaternion.slerpQuaternions(this.previousCameraQuaternion, this.currentCameraQuaternion, alpha);
    this.shadowTimer += rawDt;
    const shadowRefresh = this.fps > 0 && this.fps < 30 ? 0.16 : 0.075;
    if (this.renderer.shadowMap.enabled && inGame && this.shadowTimer >= shadowRefresh) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowTimer = 0;
    }
    this.renderer.info.reset();
    try {
      if (inGame) this.refreshReflections();
      this.pipeline?.render(rawDt, inGame);
    } finally {
      if (player) {
        player.root.position.copy(this.currentPlayerPosition);
        player.root.rotation.y = this.currentPlayerRotation;
      }
      this.camera.position.copy(this.currentCameraPosition);
      this.camera.quaternion.copy(this.currentCameraQuaternion);
    }
    this.frameCount++;
    this.fpsTimer += rawDt;
    this.adaptTimer += rawDt;
    if (this.fpsTimer >= 1) {
      this.fps = Math.round(this.frameCount / this.fpsTimer);
      this.frameCount = 0; this.fpsTimer = 0;
      if (settings.showFps) this.showFps();
    }
    // Ajuste cada 4 s: evita tirones puntuales y recupera toda la nitidez
    // automáticamente cuando vuelve a haber margen de GPU.
    if (this.adaptTimer >= 4) {
      this.adaptTimer = 0;
      if (inGame) {
        const before = this.dynamicScale;
        if (this.fps > 0 && this.fps < 30) this.dynamicScale = Math.max(0.55, this.dynamicScale - 0.10);
        else if (this.fps > 43) this.dynamicScale = Math.min(1, this.dynamicScale + 0.05);
        if (before !== this.dynamicScale) {
          this.renderer.setPixelRatio(this.pixelRatio());
          const size = this.renderer.getSize(new THREE.Vector2());
          this.pipeline?.resize(size.x, size.y, this.renderer.getPixelRatio());
        }
      }
    }
  }

  updateGame(dt: number) {
    const p = this.player!;
    const save = this.playerSave!;
    save.playTime += dt;
    this.updateClock(dt);
    this.mining.update(this.gameTime);
    if (this.interiors?.current) this.interiors.update(dt);
    if (!this.dungeon && !this.interiors.current) {
      this.caravans?.update(this.gameTime, this.exteriorGround, p.root.position);
    }
    if (this.caravans?.passenger) {
      this.updateCaravanPassenger();
      if (this.input.consume('menu')) this.openPanel('pause');
      else if (this.input.consume('map')) this.openPanel('map');
      if (this.input.consume('interact') && this.caravans.passenger) this.disembarkCaravan(false);
      this.input.clearPresses();
    } else {
      this.handleMovement(dt);
      this.handleActions(dt);
    }
    this.combat.update(dt, {
      position: () => p.root.position,
      crit: save.stats.per + save.stats.luk,
      heal: amount => { save.hp = Math.min(maxHp(save), save.hp + amount); },
      resist: element => save.passives.includes('pasiva_resistencia') ? 0.2 : 0,
    });
    const raidOutcome = this.villageRaids.update(this.gameTime);
    if (raidOutcome) this.resolveVillageRaid(raidOutcome);
    this.loot.update(dt, p.root.position, drop => this.collectLoot(drop));
    if (!this.dungeon) {
      this.world.update(p.root.position.x, p.root.position.z);
      this.npcs.update(dt, p.root.position, this.combat.enemies, save.hour, save.hp / maxHp(save), save.day, p.root.rotation.y);
      this.updateNpcCombatAndServices(dt);
      this.life?.update(dt, p.root.position);
      if (!this.interiors.current) {
        this.world.updateWaterAnimation(this.gameTime, p.root.position.x, p.root.position.z);
        this.doors.updateVisual(dt, p.root.position, p.root.rotation.y);
      }
    } else {
      this.npcs.update(dt, p.root.position, this.combat.enemies, save.hour, save.hp / maxHp(save), save.day, p.root.rotation.y);
      this.updateNpcCombatAndServices(dt);
      this.dungeon.room.update(dt);
      this.updateDungeonClear();
    }
    this.updateCamera(dt);
    this.updateRegion();
    this.updateInteraction();
    this.updateSkillCooldowns(dt);
    this.updateAutSave(dt);
    this.updateSpawns(dt);
    this.mobile?.update(dt);
    const moving = p.runtime.velocity.lengthSq() > 0.2;
    const sprinting = p.runtime.velocity.length() > 5.4;
    p.update(dt, moving, sprinting);
    this.viewModel?.update(dt, moving, sprinting);
  }

  private syncPlayerEntity() {
    if (!this.player || !this.playerSave) return;
    const runtime = this.player.runtime;
    const id = runtime.entityId;
    gameplayEntityStore.x[id] = this.player.root.position.x;
    gameplayEntityStore.y[id] = this.player.root.position.y;
    gameplayEntityStore.z[id] = this.player.root.position.z;
    gameplayEntityStore.vx[id] = runtime.velocity.x;
    gameplayEntityStore.vy[id] = runtime.vy;
    gameplayEntityStore.vz[id] = runtime.velocity.z;
    gameplayEntityStore.health[id] = this.playerSave.hp;
    gameplayEntityStore.maxHealth[id] = maxHp(this.playerSave);
    gameplayEntityStore.setAIState(id, runtime.action);
  }

  /** Suelo activo: mundo exterior o sala actual. */
  groundAt(x: number, z: number) {
    if (this.dungeon || this.interiors.current) return 0;
    return this.exteriorGround(x, z);
  }

  private readonly exteriorGround = (x: number, z: number) => {
    const terrain = this.world.height(x, z);
    const bridge = this.world.getBridgeAt(x, z);
    return bridge ? Math.max(terrain, bridge.start.y) : terrain;
  }

  /** Colisiones activas: mundo exterior o sala actual. */
  collisionAt(x: number, z: number, radius: number) {
    if (this.interiors?.current) return this.interiors.collide(x, z, radius);
    return this.dungeon ? this.dungeon.room.collide(x, z, radius) : this.world.collide(x, z, radius);
  }

  /** Guardias que defienden de verdad y curanderos que atienden al jugador. */
  private updateNpcCombatAndServices(dt: number) {
    const save = this.playerSave!;
    const player = this.player!;
    this.healerCooldown = Math.max(0, this.healerCooldown - dt);
    for (const actor of this.npcs.actors.values()) {
      if (this.dungeon && !this.npcs.isCompanion(actor.def.id)) continue;
      if (!actor.group.visible) continue;
      if (this.npcs.isCompanion(actor.def.id) && actor.attackCooldown <= 0) {
        const profile = companionCombatProfile(actor.def.class, actor.def.level ?? 1);
        let target: (typeof this.combat.enemies)[number] | undefined;
        let nearestSq = profile.range * profile.range;
        for (const enemy of this.combat.enemies) {
          if (enemy.runtime.hp <= 0) continue;
          if (Math.abs(actor.group.position.y - enemy.runtime.group.position.y) > 3.5) continue;
          const distanceSq = actor.group.position.distanceToSquared(enemy.runtime.group.position);
          if (distanceSq < nearestSq && this.hasActorLineOfSight(actor.group.position, enemy.runtime.group.position)) {
            nearestSq = distanceSq;
            target = enemy;
          }
        }
        if (target) {
          this.combat.companionStrike(target, profile.damage, profile.element, profile.ranged, actor.group.position.clone().add(new THREE.Vector3(0, 1, 0)));
          actor.attackCooldown = profile.cooldown;
          actor.body.rotation.y = Math.atan2(target.runtime.group.position.x - actor.group.position.x, target.runtime.group.position.z - actor.group.position.z);
          actor.intent = profile.ranged ? 'Apoyando a distancia' : 'Protegiendo al grupo';
        }
      }
      if ((actor.def.role === 'guard' || actor.def.role === 'adventurer') && actor.attackCooldown <= 0) {
        for (const enemy of this.combat.enemies) {
          if (enemy.runtime.hp <= 0) continue;
          if (actor.group.position.distanceToSquared(enemy.runtime.group.position) < 2.7 * 2.7
            && this.hasActorLineOfSight(actor.group.position, enemy.runtime.group.position)) {
            this.combat.guardStrike(enemy, 7 + (actor.def.level ?? 2) * 2.2);
            actor.attackCooldown = actor.def.role === 'guard' ? 1.05 : 1.35;
            break;
          }
        }
      }
      if (actor.def.role === 'priest' && this.healerCooldown <= 0
        && save.hp / maxHp(save) < 0.55 && actor.group.position.distanceToSquared(player.root.position) < 3.2 * 3.2) {
        const amount = Math.round(maxHp(save) * 0.18);
        save.hp = Math.min(maxHp(save), save.hp + amount);
        this.healerCooldown = 20;
        this.notify(`${actor.def.name} restaura ${amount} de vida`, 'good');
        this.audio.cast('light');
      }
    }
  }

  private hasActorLineOfSight(from: THREE.Vector3, to: THREE.Vector3) {
    return hasNpcLineOfSight(from.x, from.z, to.x, to.z, (x, z, radius) => this.collisionAt(x, z, radius));
  }

  private readonly playerCollision = (x: number, z: number, radius: number) => {
    if (this.collisionAt(x, z, radius)) return true;
    const player = this.player;
    if (!player || this.dungeon || this.interiors.current) return false;
    if (this.caravans?.collides(x, z, radius)) return true;
    const distance = Math.hypot(x - player.root.position.x, z - player.root.position.z);
    const step = this.groundAt(x, z) - player.root.position.y;
    return step > (player.runtime.grounded ? Math.max(0.23, distance * 0.92) : 0.22);
  };

  handleMovement(dt: number) {
    const p = this.player!;
    const save = this.playerSave!;
    p.runtime.slowTimer = Math.max(0, p.runtime.slowTimer - dt);
    if (p.runtime.slowTimer <= 0) p.runtime.slowFactor = 1;
    p.runtime.skillDamageTimer = Math.max(0, p.runtime.skillDamageTimer - dt);
    if (p.runtime.skillDamageTimer <= 0) p.runtime.skillDamageMultiplier = 1;
    p.runtime.skillDefenseTimer = Math.max(0, p.runtime.skillDefenseTimer - dt);
    if (p.runtime.skillDefenseTimer <= 0) p.runtime.skillDamageReduction = 0;
    // El arrastre táctil lo consume CameraRig una sola vez por frame.
    // No llamar aquí a takeLook(): antes descartaba el gesto y la cámara
    // parecía completamente bloqueada al jugar con el dedo derecho.
    this.cameraYaw = this.rig.yaw;
    const controlsBlocked = this.mobile?.controlsBlocked;
    const mx = controlsBlocked ? 0 : this.input.move.x, my = controlsBlocked ? 0 : this.input.move.y;
    const len = Math.hypot(mx, my);
    if (len > 0.08) {
      // forward es la dirección a la que MIRA la cámara, no la posición
      // orbital detrás del personaje. Así arriba siempre significa avanzar.
      const forward = new THREE.Vector3(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
      const right = new THREE.Vector3(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));
      const dir = forward.multiplyScalar(my).add(right.multiplyScalar(mx)).normalize();
      const blocking = !this.mobile?.controlsBlocked && this.input.isDown('block') && p.runtime.stamina > 0;
      const locomotion = locomotionProfile(this.input.isDown('sprint'), blocking, p.runtime.stamina);
      const sprint = locomotion.sprinting;
      const position = p.root.position;
      const grade = p.runtime.grounded && !this.dungeon && !this.interiors.current
        ? this.groundAt(position.x + dir.x, position.z + dir.z) - this.groundAt(position.x, position.z) : 0;
      const speed = locomotion.speed * THREE.MathUtils.clamp(len, 0, 1) *
        terrainSpeedMultiplier(this.footing, grade, sprint) *
        (p.runtime.slowTimer > 0 ? p.runtime.slowFactor : 1);
      const [x, z] = sweepMovement(position.x, position.z, dir.x * speed * dt, dir.z * speed * dt, 0.45, this.playerCollision, true);
      const dx = x - position.x, dz = z - position.z;
      const moved = Math.abs(dx) + Math.abs(dz) > 0.0001;
      position.x = x; position.z = z;
      if (moved && !blocking && sprint) p.runtime.stamina = Math.max(0, p.runtime.stamina - dt * 12);
      else if (!blocking) p.runtime.stamina = Math.min(100, p.runtime.stamina + dt * 5);
      p.runtime.velocity.set(dx / dt, 0, dz / dt);
      p.turnTo(Math.atan2(dir.x, dir.z), dt);
      if (moved && p.runtime.grounded) {
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          this.footstepTimer = sprint ? 0.23 : 0.34;
          this.audio.footstep();
        }
      }
    } else {
      p.runtime.velocity.multiplyScalar(Math.max(0, 1 - dt * 10));
      if (!this.input.isDown('block')) p.runtime.stamina = Math.min(100, p.runtime.stamina + dt * 12);
    }
    const ground = this.groundAt(p.root.position.x, p.root.position.z);
    if (p.runtime.grounded && p.root.position.y - ground > 0.28) p.runtime.grounded = false;
    if (this.input.consume('jump') && p.runtime.grounded && !controlsBlocked) {
      p.runtime.vy = 7.5; p.runtime.grounded = false; this.audio.jump();
    }
    if (!p.runtime.grounded) {
      p.runtime.vy -= 18 * dt;
      p.root.position.y += p.runtime.vy * dt;
      if (p.root.position.y <= ground) {
        p.root.position.y = ground; p.runtime.vy = 0; p.runtime.grounded = true; this.audio.land();
      }
    } else {
      p.root.position.y = ground;
    }

    if (this.input.consume('dodge') && p.runtime.stamina >= 25 && !controlsBlocked) {
      p.runtime.stamina -= 25; p.runtime.dodgeTimer = 0.42; p.runtime.invulnerable = 0.35;
      const dir = p.runtime.velocity.lengthSq() > 0.2
        ? p.runtime.velocity.clone().normalize()
        : new THREE.Vector3(Math.sin(p.root.rotation.y), 0, Math.cos(p.root.rotation.y));
      const pos = p.root.position;
      const [x, z] = sweepMovement(pos.x, pos.z, dir.x * 2.2, dir.z * 2.2, 0.45, this.playerCollision);
      pos.set(x, p.runtime.grounded ? this.groundAt(x, z) : pos.y, z);
      this.audio.dodge();
    }
    save.position = [p.root.position.x, p.root.position.y, p.root.position.z];
    save.rotation = p.root.rotation.y;
  }

  private queuedAttack?: { heavy: boolean; expires: number };
  private pendingStrike?: { at: number; finish: () => void };

  private beginWeaponAttack(player: Player, heavy: boolean) {
    const save = this.playerSave!;
    const weaponId = save.equipped.weapon?.id ?? 'espada_oxidada';
    const weapon = ITEM_BY_ID.get(weaponId);
    const speed = weapon?.weapon?.speed ?? 1;
    const ranged = !!weapon?.weapon?.projectile;
    const target = this.currentTarget();
    if (target) this.rig.faceTowards(target, this.rig.isLocked ? Math.PI : 1.25);
    const duration = (heavy ? 0.72 : 0.55) / THREE.MathUtils.clamp(speed, 0.65, 1.6);
    const cooldown = weaponAttackCooldown(speed, heavy, ranged);
    player.playAction(heavy ? 'heavy' : 'attack', duration);
    player.runtime.attackCooldown = cooldown;
    this.viewModel?.strike(heavy, speed, duration);
    const room = this.dungeon?.room;
    const interior = this.interiors.current;
    this.pendingStrike = {
      at: this.gameTime + duration * (heavy ? 0.55 : 0.47),
      finish: () => {
        if (this.player !== player || this.playerSave !== save || this.dungeon?.room !== room ||
          this.interiors.current !== interior || (save.equipped.weapon?.id ?? 'espada_oxidada') !== weaponId || save.hp <= 0) return;
        if (ranged && !this.consumeWeaponAmmo(weapon)) return;
        const condition = this.rpg.inventory.currentWeaponCondition();
        const power = attackPower(save, weapon?.weapon?.damage ?? 9) * weaponPowerMultiplier(condition)
          * player.runtime.skillDamageMultiplier * (heavy ? 1.65 : 1);
        const range = (weapon?.weapon?.reach ?? 2.6) + (heavy ? 0.5 : 0);
        this.wearEquippedWeapon(weaponId, heavy ? 0.6 : 0.25);
        if (ranged) this.combat.shootWeapon(power, range, weapon?.element ?? 'physical', heavy);
        else {
          const hit = this.combat.melee({ position: () => player.root.position, crit: save.stats.per + save.stats.luk }, power, range, heavy, cooldown);
          if (!hit) this.strikeWildlife(power, range);
        }
      },
    };
  }

  handleActions(dt: number) {
    const p = this.player!;
    this.input.consume('block');
    const blocking = !this.mobile?.controlsBlocked && this.input.isDown('block') && p.runtime.stamina > 0;
    this.viewModel?.setBlocking(blocking);
    if (blocking) p.runtime.stamina = Math.max(0, p.runtime.stamina - dt * 7);
    const heavyPressed = this.input.consume('heavy');
    const lightPressed = this.input.consume('attack');
    if (heavyPressed || lightPressed) this.queuedAttack = { heavy: heavyPressed, expires: this.gameTime + 0.18 };

    const interrupted = blocking || p.runtime.dodgeTimer > 0 || p.runtime.hitFlash > 0 || this.mobile?.controlsBlocked;
    if (interrupted) this.pendingStrike = undefined;
    if (this.pendingStrike && this.pendingStrike.at <= this.gameTime) {
      const strike = this.pendingStrike;
      this.pendingStrike = undefined;
      strike.finish();
    }
    const queued = this.queuedAttack;
    if (queued && (this.gameTime > queued.expires || this.mobile?.controlsBlocked)) this.queuedAttack = undefined;
    else if (queued && !interrupted && p.runtime.attackCooldown <= 0 && !this.pendingStrike) {
      this.queuedAttack = undefined;
      this.beginWeaponAttack(p, queued.heavy);
    }
    if (this.input.consume('use') && !this.mobile?.controlsBlocked) this.useBestPotion();
    for (let i = 0; i < 4; i++) {
      if (this.input.consume(('skill' + (i + 1)) as any) && !this.mobile?.controlsBlocked) this.useQuickSkill(i);
    }
    if (this.input.consume('interact') && !this.mobile?.controlsBlocked) this.doInteract();
    if (this.input.consume('inventory')) this.openPanel('inventory');
    if (this.input.consume('map')) this.openPanel('map');
    if (this.input.consume('quests')) this.openPanel('quests');
    if (this.input.consume('skills')) this.openPanel('skills');
    if (this.input.consume('menu')) this.openPanel('pause');
  }

  openPanel(id: any) {
    if (this.mobile) this.mobile.openPanel(id);
  }

  /** La cámara de juego es fija en primera persona. */
  toggleCameraMode(): boolean {
    this.rig.setMode('first');
    if (this.viewModel) this.viewModel.group.visible = true;
    if (this.player) this.player.root.visible = false;
    if (this.player) this.rig.snap(this.player.root.position);
    return true;
  }

  /** Objetivo actual: el fijado o el enemigo más cercano. */
  currentTarget(): THREE.Vector3 | undefined {
    if (this.rig?.lockedObject) return this.rig.lockedObject.position;
    if (!this.player) return undefined;
    const e = this.combat.nearestEnemy(this.player.root.position, 5);
    return e?.runtime.group.position;
  }

  /** Fija o suelta el objetivo de combate (botón 🎯). */
  toggleLock(): boolean {
    if (!this.player) return false;
    if (this.rig.isLocked) { this.rig.clearLock(); return false; }
    const candidates = this.combat.enemies
      .filter(e => e.runtime.hp > 0)
      .map(e => e.runtime.group);
    const picked = this.rig.pickTarget(candidates);
    if (!picked) {
      const near = this.combat.nearestEnemy(this.player.root.position, 18);
      if (!near) { this.notify('No hay ningún enemigo a la vista', 'warn'); return false; }
      this.rig.lockOn({ object: near.runtime.group });
      this.audio.ui();
      return true;
    }
    this.rig.lockOn({ object: picked });
    this.audio.ui();
    return true;
  }

  notify(text: string, kind: 'info' | 'good' | 'bad' | 'quest' | 'warn' = 'info') {
    if (this.mobile) this.mobile.notify(text, kind as any);
    else this.ui.toast(text, (kind === 'quest' || kind === 'warn') ? 'info' : kind);
  }

  // ---------------------------------------------------------------------------
  // Habilidades
  // ---------------------------------------------------------------------------

  private quickSlotSkills: string[] = [];

  assignQuickSkill(slot: number, skillId: string) {
    if (slot < 0) {
      this.quickSlotSkills = [];
      for (const s of this.playerSave?.skills ?? []) {
        if (this.quickSlotSkills.length < 4) this.quickSlotSkills.push(s.id);
      }
      this.notify('Ranuras restauradas', 'good');
      return;
    }
    while (this.quickSlotSkills.length < 4) this.quickSlotSkills.push('');
    this.quickSlotSkills[slot] = skillId;
    this.notify('Habilidad asignada', 'good');
  }

  useQuickSkill(slot: number) {
    const save = this.playerSave;
    if (!save) return;
    if (!this.quickSlotSkills.length) {
      for (const s of save.skills.filter(x => x.rank > 0)) {
        if (this.quickSlotSkills.length < 4) this.quickSlotSkills.push(s.id);
      }
    }
    const skillId = this.quickSlotSkills[slot];
    if (!skillId) { this.notify('Ranura vacía', 'bad'); return; }
    const state = save.skills.find(s => s.id === skillId);
    const def = SKILLS.find(s => s.id === skillId);
    if (!state || !def) { this.notify('Habilidad no disponible', 'bad'); return; }
    if (def.passive || def.tags?.includes('passive')) { this.notify('Esta habilidad es pasiva y no se lanza manualmente.', 'info'); return; }
    const cd = this.skillCooldowns.get(def.id) ?? 0;
    if (cd > 0) { this.notify('Habilidad en enfriamiento', 'bad'); return; }
    if (save.mp < def.mana) { this.notify('Maná insuficiente', 'bad'); return; }
    save.mp -= def.mana;
    const rankMult = Progression.skillPowerMultiplier(state.rank);
    const cdFactor = Progression.skillCooldownFactor(state.rank);
    this.skillCooldowns.set(def.id, def.cooldown * cdFactor);
    this.player!.playCast(0.5);
    this.viewModel?.playCast();
    this.combat.cast(def, { position: () => this.player!.root.position, crit: save.stats.per + save.stats.luk }, attackPower(save, 10) * rankMult * this.player!.runtime.skillDamageMultiplier);
    this.rpg.reportSkill(def.id);
  }

  quickSkills() {
    const save = this.playerSave;
    if (!save) return [];
    if (!this.quickSlotSkills.length) {
      for (const s of save.skills.filter(x => x.rank > 0)) {
        if (this.quickSlotSkills.length < 4) this.quickSlotSkills.push(s.id);
      }
    }
    const out: any[] = [];
    for (let i = 0; i < 4; i++) {
      const id = this.quickSlotSkills[i];
      const def = id ? SKILLS.find(d => d.id === id) : undefined;
      const state = id ? save.skills.find(s => s.id === id && s.rank > 0) : undefined;
      if (!def || !state) continue;
      const cd = this.skillCooldowns.get(def.id) ?? 0;
      const cdMax = def.cooldown * Progression.skillCooldownFactor(state.rank);
      out.push({
        id: def.id, name: def.name, icon: def.icon, rank: state.rank,
        mana: def.mana, cooldown: cd, cooldownMax: cdMax, disabled: cd > 0 || save.mp < def.mana,
      });
    }
    return out;
  }

  updateSkillCooldowns(dt: number) {
    for (const [id, cd] of [...this.skillCooldowns]) {
      const next = cd - dt;
      if (next <= 0) this.skillCooldowns.delete(id); else this.skillCooldowns.set(id, next);
    }
  }

  // ---------------------------------------------------------------------------
  // Cámara, reloj, regiones
  // ---------------------------------------------------------------------------

  updateCamera(dt: number) {
    const p = this.player!;
    const sprinting = p.runtime.velocity.lengthSq() > 29.2;
    this.rig.update(dt, sprinting);
    this.cameraYaw = this.rig.yaw;
  }

  updateClock(dt: number) {
    const save = this.playerSave!;
    this.world.setGuildGateAccess(!!save.guildId && !!guildById(save.guildId));
    const hungerDamage = this.survival.update(dt, REAL_SECONDS_PER_GAME_HOUR);
    save.hunger = this.survival.hunger;
    if (hungerDamage > 0) {
      for (let hit = 0; hit < hungerDamage; hit++) this.damagePlayer(2);
      this.notify('El hambre te debilita. Come algo pronto.', 'bad');
    }
    const clock = advanceWorldClock(save.hour, dt);
    save.hour = clock.hour;
    save.day += clock.days;
    const shouldCloseGates = save.hour >= 18 || save.hour < 6;
    if (shouldCloseGates !== this.gatesClosed) {
      this.gatesClosed = shouldCloseGates;
      this.world.setGatesClosed(shouldCloseGates);
      this.notify(shouldCloseGates ? 'Las puertas se cierran hasta las 06:00. Los guardias protegen la ciudad.' : 'Amanece: las puertas de la ciudad vuelven a abrirse.', 'info');
    }
    for (const order of this.forgeOrders.advance(this.gameHour())) {
      const recipe = RECIPES.find(item => item.id === order.recipeId);
      this.notify(`Encargo listo: ${ITEMS.find(item => item.id === recipe?.result)?.name ?? recipe?.result ?? 'equipo'}. Vuelve al taller para recogerlo.`, 'quest');
    }
    const player = this.player!;
    this.world.updateTownGates(dt, player.root.position.x, player.root.position.z);
    this.world.updateTownLights(save.hour);
    const wholeHour = Math.floor(save.hour);
    if (wholeHour !== this.lastRestockHour) {
      this.lastRestockHour = wholeHour;
      this.rpg.economy.processGlobalRestock(1);
    }
    const region = regionAt(player.root.position.x, player.root.position.z);
    const weather = this.currentWeatherKey();
    const rain = weather === 'rain' || weather === 'storm' || weather === 'magic_storm';
    this.groundMoisture = THREE.MathUtils.clamp(this.groundMoisture + dt * (rain ? 0.09 : -0.02), 0, 1);
    terrainWetness.value = this.groundMoisture;
    this.atmosphere.update({
      dt, hour: save.hour, elapsed: this.gameTime, region,
      player: player.root.position,
      indoors: !!this.interiors?.current,
      dungeon: this.dungeon ? this.dungeon.room.atmosphere : undefined,
    });
  }

  updateRegion() {
    if (this.dungeon) {
      this.audio.setMood('dark');
      this.audio.setBattle(this.combat.enemies.some(e => e.runtime.hp > 0 && e.runtime.state === 'chase'));
      return;
    }
    const p = this.player!;
    const region = regionAt(p.root.position.x, p.root.position.z);
    if (!this.playerSave!.discovered.includes(region.id)) {
      this.playerSave!.discovered.push(region.id);
      this.notify(`Región descubierta: ${region.name}`, 'good');
      bus.emit('region', region);
    }
    this.audio.setMood(this.currentRegionMusic());
    this.audio.setBattle(this.combat.enemies.some(e => e.runtime.hp > 0 && e.runtime.state === 'chase'));
    this.updateAmbience();
    this.rpg.updatePosition(p.root.position.x, p.root.position.z);
  }

  /** Ajusta el ambiente sonoro a la región, el clima y el entorno. */
  updateAmbience() {
    if (!this.player) return;
    if (this.dungeon) {
      this.audio.setSoundscape('cavern');
      this.audio.setIndoor(true);
      this.footing = 'stone';
      this.audio.setSurface(this.footing);
      this.audio.setRain(false);
      this.audio.setAmbience('town', false);
      this.audio.setAmbience('birds', false);
      this.audio.setAmbience('cave', true);
      this.audio.setForgeAmbient(false);
      return;
    }
    const r = regionAt(this.player.root.position.x, this.player.root.position.z);
    const inTown = !!this.world.townAt(this.player.root.position.x, this.player.root.position.z, 10);
    const indoors = !!this.interiors?.current;
    this.audio.setIndoor(indoors);
    this.audio.setSoundscape(indoors || inTown ? undefined
      : r.biome === 'forest' ? 'forest'
        : r.biome === 'mountain' || r.biome === 'snow' ? 'mountain'
          : r.biome === 'desert' ? 'desert'
            : r.biome === 'swamp' ? 'wetland'
              : 'meadow');
    const weather = this.currentWeatherKey();
    this.audio.setRain(weather === 'rain' || weather === 'storm' || weather === 'magic_storm');
    this.audio.setAmbience('town', inTown);
    this.audio.setAmbience('birds', r.biome === 'forest' || r.biome === 'temperate');
    this.audio.setAmbience('cave', r.biome === 'mountain' && !inTown);
    this.audio.setForgeAmbient(inTown);
    const { x, z } = this.player.root.position;
    if (indoors || this.world.getBridgeAt(x, z)) this.footing = 'wood';
    else if (this.world.getWaterBodyAt(x, z) && this.groundAt(x, z) < 0) this.footing = 'water';
    else if (r.biome === 'snow') this.footing = 'snow';
    else if (inTown || r.biome === 'desert' || r.biome === 'mountain' || r.biome === 'volcanic') this.footing = 'stone';
    else if (r.biome === 'swamp' || this.groundMoisture > 0.65) this.footing = 'mud';
    else this.footing = 'grass';
    this.audio.setSurface(this.footing);
  }

  /** Clave de clima de la región actual ('clear', 'rain', 'snow'...). */
  currentWeatherKey(): string {
    if (!this.player) return 'clear';
    const r = regionAt(this.player.root.position.x, this.player.root.position.z);
    return this.atmosphere.getWeather(r, this.gameTime).key;
  }

  currentRegionName() {
    if (this.dungeon) return `${this.dungeon.def.name} · Piso ${this.dungeon.floor + 1}/${this.dungeon.def.floors}`;
    if (!this.player) return 'Aldoria';
    const r = regionAt(this.player.root.position.x, this.player.root.position.z);
    return r.name;
  }

  currentRegionMusic() {
    if (this.dungeon) return 'dark';
    if (!this.player) return 'town';
    const r = regionAt(this.player.root.position.x, this.player.root.position.z);
    return r.music as any;
  }

  currentWeather() {
    if (this.dungeon) {
      const last = this.dungeon.floor === this.dungeon.def.floors - 1;
      const count = last ? 4 : Math.min(7, 4 + this.dungeon.floor);
      const [min, max] = dungeonFloorLevelRange(this.dungeon.def, this.dungeon.floor, count);
      return `Piso ${this.dungeon.floor + 1} · Nv ${min}${max > min ? `–${max}` : ''} · ${this.dungeon.cleared ? 'Despejado' : 'Infestado'}`;
    }
    const w = this.currentWeatherKey();
    return w === 'clear' ? 'Despejado' : w === 'rain' ? 'Lluvia' : w === 'snow' ? 'Nieve'
      : w === 'fog' ? 'Niebla' : w === 'storm' ? 'Tormenta' : 'Tormenta arcana';
  }

  // ---------------------------------------------------------------------------
  // Interacción y misiones
  // ---------------------------------------------------------------------------

  updateInteraction() {
    this.interactTarget = undefined;
    const p = this.player!;
    if (this.caravans?.passenger) {
      this.interactTarget = { label: 'Bajar de la caravana', action: () => this.disembarkCaravan(false) };
      return;
    }
    if (this.interiors?.current) {
      const exitRadius = this.interiors.current.kind === 'house' ? 1.15 : 3.2;
      if (p.root.position.distanceToSquared(this.interiors.exitPosition) < exitRadius ** 2) {
        if (!this.interiors.exitDoorOpen) {
          this.interactTarget = { label: 'Abrir puerta de salida', action: () => { this.interiors.openExitDoor(); this.audio.door(); } };
        } else if (!this.interiors.exitDoorReady) {
          this.interactTarget = { label: 'La puerta se está abriendo…', action: () => undefined };
        } else {
          this.interactTarget = { label: 'Salir al mundo abierto', action: () => this.exitBuilding() };
        }
        return;
      }
      const feature = this.interiors.nearbyFeature(p.root.position.x, p.root.position.z, this.interiors.current.kind === 'house' ? 1.1 : 2.7);
      if (feature) {
        const action = feature.id === 'bed' ? () => this.restAtInn()
          : feature.id === 'guild_board' ? () => this.openPanel('guild')
            : feature.id === 'anvil' ? () => this.openPanel('craft')
              : feature.id === 'training' ? () => this.openPanel('skills')
                : feature.id === 'chest' ? () => this.openHomeStorage()
                  : () => this.prayAtAltar();
        this.interactTarget = { label: feature.label, action };
        return;
      }
      if (p.root.position.distanceToSquared(new THREE.Vector3(0, 0, -1.1)) < 3.0 * 3.0) {
        const kind = this.interiors.current.kind;
        const registeredWithoutCard = kind === 'guild' && !!this.playerSave?.guildId &&
          !!guildById(this.playerSave.guildId) && this.rpg.inventory.count('sello_aventurero') === 0;
        const currentHomeOwned = kind === 'house' && (this.playerSave?.ownedHomes.includes(this.interiors.current.buildingId) ?? false);
        const action = kind === 'house' && !currentHomeOwned ? () => this.offerHomePurchase()
          : registeredWithoutCard ? () => this.reissueGuildCard()
          : this.interiors.current.serviceNpcId
          ? () => this.talkNpc(this.interiors.current?.serviceNpcId ?? '')
          : kind === 'smith' ? () => this.openPanel('craft')
            : kind === 'alchemy' ? () => this.openPanel('craft')
              : kind === 'inn' || kind === 'house' ? () => this.restAtInn()
                  : kind === 'temple' || kind === 'chapel' ? () => this.openPanel('reputation')
                    : kind === 'training' ? () => this.openPanel('skills')
                  : () => this.notify('No hay ningún servicio disponible aquí.', 'info');
        const labels: Record<InteriorKind, string> = { guild: registeredWithoutCard ? 'Solicitar copia de tu tarjeta' : 'Hablar con recepción · Gremio', shop: 'Hablar con el mercader', smith: 'Consultar encargos de forja', alchemy: 'Consultar recetas de alquimia', inn: 'Pedir habitación y descansar', house: currentHomeOwned ? 'Descansar en casa' : 'Comprar esta vivienda', barn: 'Hablar con el mozo del establo', warehouse: 'Hablar con el encargado del almacén', castle: 'Solicitar audiencia real', temple: 'Rezar en el altar', chapel: 'Hablar con el sacerdote', training: 'Hablar con el maestro de armas' };
        this.interactTarget = { label: labels[kind], action };
        return;
      }
      return;
    }
    if (this.dungeon) {
      const d = this.dungeon;
      if (p.root.position.distanceToSquared(d.room.next) < 3.2 * 3.2) {
        const last = d.floor === d.def.floors - 1;
        this.interactTarget = {
          label: d.cleared ? (last ? 'Reclamar botín y salir' : `Bajar al piso ${d.floor + 2}`) : 'Portal sellado: limpia el piso',
          action: () => this.descendDungeon(),
        };
        return;
      }
      if (!d.secretChestClaimed && p.root.position.distanceToSquared(d.room.secretChest) < 2.8 * 2.8) {
        this.interactTarget = { label: 'Abrir cofre oculto', action: () => this.claimDungeonChest() };
        return;
      }
      if (p.root.position.distanceToSquared(d.room.checkpoint) < 3.2 * 3.2) {
        this.interactTarget = { label: d.checkpointActivated ? 'Descansar y guardar en la hoguera' : 'Encender hoguera · activar punto de retorno', action: () => this.activateDungeonCheckpoint() };
        return;
      }
      if (p.root.position.distanceToSquared(d.room.exit) < 5.8 * 5.8) {
        this.interactTarget = { label: 'Salir de la mazmorra', action: () => this.exitDungeon() };
      }
      return;
    }
    const vein = this.mining.nearby(p.root.position.x, p.root.position.z, this.gameTime);
    if (vein) {
      this.interactTarget = { label: vein.label, action: () => this.mineVein(vein.id) };
      return;
    }
    const door = this.doors.nearbyDoor(p.root.position, p.root.rotation.y);
    if (door) {
      const building = this.world.buildingById(door.buildingId)?.building;
      if (door.isLocked) {
        const label = door.requiredKey ? `Necesitas: ${door.requiredKey}` : 'Cerrada con llave';
        this.interactTarget = { label, action: () => this.notify(label, 'warn') };
      } else if (!door.isOpen) {
        this.interactTarget = { label: 'Abrir puerta', action: () => {
          this.doors.openDoor(door.id);
          this.audio.door();
        } };
      } else if (building && this.doors.canEnter(door)) {
        this.interactTarget = { label: `Entrar en ${building.name}`, action: () => this.enterBuilding(door.buildingId) };
      } else if (building) {
        this.interactTarget = { label: 'Abriendo…', action: () => {} };
      }
      return;
    }
    const caravan = this.caravans?.nearby(p.root.position);
    if (caravan) {
      this.interactTarget = { label: 'Hablar con ' + caravan.route.driver, action: () => this.openCaravan(caravan) };
      return;
    }
    const actor = this.npcs.nearest(p.root.position.x, p.root.position.z, 3.6);
    if (actor) {
      this.interactTarget = { label: `Hablar con ${actor.def.name}`, action: () => this.talkNpc(actor.def.id) };
      return;
    }
    const threshold = this.world.nearestDungeonThreshold(p.root.position.x, p.root.position.z);
    const poi = threshold ?? this.world.nearestPoi(p.root.position.x, p.root.position.z, 8);
    const distance = poi ? Math.hypot(poi.pos[0] - p.root.position.x, poi.pos[1] - p.root.position.z) : Infinity;
    if (poi && (threshold || (poi.kind !== 'dungeon' && distance < 8))) {
      const dungeon = dungeonById(poi.dungeon);
      this.interactTarget = {
        label: dungeon ? `Entrar: ${poi.name} (${dungeon.floors} pisos)` : `Investigar ${poi.name}`,
        action: () => {
          this.rpg.reportExplore(poi.id);
          this.contracts.report('explore', poi.id);
          if (dungeon) this.enterDungeon(dungeon);
          else {
            this.notify(`Registras ${poi.name}`, 'good');
            this.updateBeacon();
          }
        },
      };
      return;
    }

  }

  doInteract() {
    if (this.interactTarget) this.interactTarget.action();
  }

  private openCaravan(entry: Caravans['entries'][number]) {
    const destination = 1 - entry.sample.origin;
    const town = entry.route.towns[destination];
    const board = (cargo: boolean) => {
      if (!this.player || !this.caravans || this.caravans.nearby(this.player.root.position) !== entry ||
          this.caravans.passenger || !entry.sample.ready) return;
      if (!cargo && !this.rpg.economy.spendGold(4)) {
        this.notify('El pasaje cuesta 4 monedas.', 'warn');
        return;
      }
      this.caravans.passenger = { id: entry.route.id, destination, cargo };
      this.pendingStrike = this.queuedAttack = undefined;
      this.player.runtime.velocity.set(0, 0, 0);
      this.player.runtime.vy = 0;
      this.player.runtime.grounded = true;
      this.mobile?.hideDialogue();
      this.syncInventory();
      this.notify(`Subiste a la caravana hacia ${town}.`, 'info');
    };
    this.mobile?.setDialogue(entry.route.driver, entry.sample.ready
      ? `Llevo ${entry.route.cargo} a ${town}. Puedes viajar o ayudarme con la entrega.`
      : `Voy hacia ${town} con ${entry.route.cargo}. Puedes subir en la próxima parada.`, [
      ...(entry.sample.ready ? [
        { text: 'Viajar · 4 monedas', onPick: () => board(false) },
        { text: 'Ayudar con la entrega · 8 monedas al llegar', onPick: () => board(true) },
      ] : []),
      { text: 'Hasta luego', onPick: () => this.mobile?.hideDialogue() },
    ]);
  }

  private updateCaravanPassenger() {
    const rider = this.caravans?.passenger;
    const entry = this.caravans?.entries.find(item => item.route.id === rider?.id);
    const p = this.player;
    if (!rider || !p || !entry) return;
    p.root.position.copy(entry.group.position);
    p.root.position.y += 0.82;
    this.playerSave!.position = entry.group.position.toArray();
    if (entry.sample.waiting && entry.sample.origin === rider.destination) this.disembarkCaravan(true);
  }

  private disembarkCaravan(arrived: boolean) {
    const rider = this.caravans?.passenger;
    const entry = this.caravans?.entries.find(item => item.route.id === rider?.id);
    const p = this.player;
    if (!rider || !p || !entry || !this.caravans) return;
    this.caravans.passenger = undefined;
    const { x, z, yaw } = entry.sample;
    const offsets = [1.85, -1.85];
    const side = offsets.find(offset => {
      const sx = x + Math.cos(yaw) * offset;
      const sz = z - Math.sin(yaw) * offset;
      return !this.world.collide(sx, sz, 0.45) && (!this.world.getWaterBodyAt(sx, sz) || this.world.getBridgeAt(sx, sz));
    }) ?? 0;
    const sx = x + Math.cos(yaw) * side, sz = z - Math.sin(yaw) * side;
    p.root.position.set(sx, this.exteriorGround(sx, sz), sz);
    this.rig.snap(p.root.position);
    this.playerSave!.position = p.root.position.toArray();
    if (arrived && rider.cargo) {
      this.rpg.economy.addGold(8);
      this.jobs.award('gathering', 5);
      this.syncInventory();
      this.notify('Mercancía entregada · 8 monedas', 'good');
    }
    if (arrived) void this.saveGame(true);
  }

  enterBuilding(buildingId: string) {
    const p = this.player;
    if (!p || this.dungeon || this.interiors.current) return;
    const owner = this.world.buildingById(buildingId);
    const building = owner?.building;
    if (!owner || !building) { this.notify('No se pudo localizar el interior de esta puerta.', 'warn'); return; }
    const { name } = building;
    const kind = resolveInteriorKind(building.kind);
    if (!kind) { this.notify(`La puerta de ${name} aún no tiene un interior configurado.`, 'warn'); return; }
    const position = p.root.position.clone();
    const rotation = p.root.rotation.y;
    this.doors.hidePrompt();
    this.world.group.visible = false;
    this.mining.setVisible(false);
    this.npcs.group.visible = false;
    this.npcs.setPartyVisible(false);
    if (this.life) this.life.group.visible = false;
    this.combat.clearEnemies();
    this.removeBeacon();
    const townId = owner.townId;
    const roles: Record<InteriorKind, NpcDef['role'][]> = {
      guild: ['guildmaster'], shop: ['merchant'], smith: ['blacksmith'], inn: ['innkeeper'],
      temple: ['priest'], chapel: ['priest'], barn: ['villager'], warehouse: ['merchant'], alchemy: ['alchemist'], training: ['trainer'], castle: ['king'], house: ['villager'],
    };
    const serviceNpc = NPCS.find(n => n.town === townId && roles[kind].includes(n.role))
      ?? NPCS.find(n => roles[kind].includes(n.role));
    const staff = serviceNpc && kind !== 'house' ? this.npcs.cloneForInterior(serviceNpc.id) : undefined;
    this.interiors.enter({ buildingId, name, kind, returnPosition: position,
      returnRotation: rotation, serviceNpcId: kind === 'house' ? undefined : serviceNpc?.id,
      footprint: { width: building.w, depth: building.d } }, p.root, staff);
    p.runtime.velocity.set(0, 0, 0); p.runtime.vy = 0; p.runtime.grounded = true;
    this.rig.setIndoor(true); this.rig.yaw = 0; this.rig.snap(p.root.position);
    this.audio.door(); this.audio.setIndoor(true);
    this.notify(kind === 'house' ? name : `${name}: acércate al mostrador para interactuar.`, 'info');
  }

  private exitBuilding(force = false) {
    const p = this.player;
    if (!p || !this.interiors.current) return;
    if (!force && !this.interiors.exitDoorReady) return;
    const visit = this.interiors.leave(p.root);
    if (!visit) return;
    this.world.group.visible = true; this.npcs.group.visible = true;
    this.mining.setVisible(true);
    this.npcs.setPartyVisible(true);
    if (this.life) this.life.group.visible = true;
    this.doors.openDoor(`door_${visit.buildingId}`);
    p.runtime.velocity.set(0, 0, 0); p.runtime.vy = 0; p.runtime.grounded = true;
    this.world.update(p.root.position.x, p.root.position.z);
    this.spawnLocalEnemies();
    this.rig.setIndoor(false); this.rig.yaw = visit.returnRotation + Math.PI; this.rig.snap(p.root.position);
    this.audio.door(); this.audio.setIndoor(false);
    this.notify(`Has vuelto al mundo abierto desde ${visit.name}.`, 'info');
  }

  private offerHomePurchase() {
    const visit = this.interiors.current;
    const save = this.playerSave;
    const building = visit ? this.world.buildingById(visit.buildingId)?.building : undefined;
    if (!visit || visit.kind !== 'house' || !save || !building) return;
    if (save.ownedHomes.includes(visit.buildingId)) {
      this.openHomeStorage();
      return;
    }
    const price = homePurchasePrice(building.w, building.d, this.world.buildingById(visit.buildingId)?.townId ?? 'aldoria');
    this.mobile?.setDialogue(building.name,
      `La vivienda está disponible por ${price} monedas. La compra incluye cama y baúl personal.`, [
        { text: `Comprar · ${price} monedas`, onPick: () => this.purchaseHome(visit.buildingId, price) },
        { text: 'Ahora no', onPick: () => this.mobile?.hideDialogue() },
      ]);
  }

  private purchaseHome(homeId: string, price: number) {
    const save = this.playerSave;
    if (!save || save.ownedHomes.includes(homeId)) return;
    if (!this.rpg.economy.spendGold(price)) {
      this.notify(`Necesitas ${price} monedas para comprar la casa.`, 'bad');
      return;
    }
    save.ownedHomes.push(homeId);
    this.mobile?.hideDialogue();
    this.syncInventory();
    this.notify('Vivienda comprada. Su cama y su baúl ya son tuyos.', 'good');
    void this.saveGame(true);
  }

  private openHomeStorage() {
    const visit = this.interiors.current;
    const save = this.playerSave;
    if (!visit || visit.kind !== 'house' || !save) return;
    if (!save.ownedHomes.includes(visit.buildingId)) {
      this.notify('El baúl pertenece al residente. Compra la vivienda para usarlo.', 'info');
      return;
    }
    const choices: { text: string; onPick?: () => void }[] = [];
    for (const stack of this.rpg.inventory.entries()) {
      const item = ITEMS.find(candidate => candidate.id === stack.id);
      choices.push({
        text: `Guardar ${item?.icon ?? '📦'} ${item?.name ?? stack.id} ×${stack.qty}`,
        onPick: () => this.transferHomeItem(visit.buildingId, stack.id, 'deposit', stack.qty),
      });
    }
    for (const stack of this.homeStorage.entries(visit.buildingId)) {
      const item = ITEMS.find(candidate => candidate.id === stack.id);
      choices.push({
        text: `Retirar ${item?.icon ?? '📦'} ${item?.name ?? stack.id} ×${stack.qty}`,
        onPick: () => this.transferHomeItem(visit.buildingId, stack.id, 'withdraw', stack.qty),
      });
    }
    if (!choices.length) choices.push({ text: 'El baúl y la mochila están vacíos.' });
    choices.push({ text: 'Cerrar', onPick: () => this.mobile?.hideDialogue() });
    this.mobile?.setDialogue('Baúl de la vivienda', 'Guarda o retira objetos. El contenido se conserva en esta casa.', choices);
  }

  private transferHomeItem(homeId: string, itemId: string, direction: 'deposit' | 'withdraw', quantity: number) {
    const moved = direction === 'deposit'
      ? this.homeStorage.deposit(homeId, itemId, quantity, this.rpg.inventory)
      : this.homeStorage.withdraw(homeId, itemId, quantity, this.rpg.inventory);
    if (!moved) {
      this.notify(direction === 'deposit' ? 'No hay espacio de inventario para retirar esos objetos.' : 'No se pudo guardar el objeto.', 'warn');
      return;
    }
    this.syncInventory();
    void this.saveGame(true);
    this.notify(`${direction === 'deposit' ? 'Guardaste' : 'Retiraste'} ${ITEMS.find(item => item.id === itemId)?.name ?? itemId} ×${moved}.`, 'good');
    this.openHomeStorage();
  }

  private restAtInn() {
    if (!this.playerSave) return;
    const inInn = this.interiors.current?.kind === 'inn';
    const inHouse = this.interiors.current?.kind === 'house';
    if (inInn && !this.rpg.economy.spendGold(15)) {
      this.notify('La habitación cuesta 15 monedas.', 'bad');
      return;
    }
    this.playerSave.hp = maxHp(this.playerSave); this.playerSave.mp = maxMp(this.playerSave);
    if (inInn || inHouse) {
      this.survival.sleep(8);
      this.playerSave.hunger = this.survival.hunger;
      this.playerSave.hour += 8;
      while (this.playerSave.hour >= 24) { this.playerSave.hour -= 24; this.playerSave.day++; }
      this.updateClock(0);
      this.syncInventory();
    }
    this.notify(inInn ? 'Descansaste en la posada. Recuperaste fuerzas y pasaron ocho horas.'
      : inHouse ? 'Dormiste en casa. Recuperaste fuerzas y pasaron ocho horas.' : 'Descansas y recuperas fuerzas.', 'good');
  }

  private prayAtAltar() {
    if (!this.playerSave || !['temple', 'chapel'].includes(this.interiors.current?.kind ?? '')) return;
    if (!this.rpg.economy.spendGold(40)) { this.notify('La ofrenda para una bendición cuesta 40 monedas.', 'bad'); return; }
    this.playerSave.hp = Math.min(maxHp(this.playerSave), this.playerSave.hp + Math.ceil(maxHp(this.playerSave) * 0.5));
    this.playerSave.mp = Math.min(maxMp(this.playerSave), this.playerSave.mp + Math.ceil(maxMp(this.playerSave) * 0.5));
    this.syncInventory();
    this.notify('La bendición del templo restaura parte de tu vida y maná.', 'good');
  }

  private reissueGuildCard() {
    if (this.interiors.current?.kind !== 'guild' || !this.playerSave?.guildId || !guildById(this.playerSave.guildId)) return;
    if (this.rpg.inventory.add('sello_aventurero', 1) === 0) {
      this.notify('No tienes espacio libre para recibir la tarjeta.', 'warn');
      return;
    }
    this.syncInventory();
    this.notify('La recepción ha emitido una copia de tu tarjeta.', 'good');
  }

  /** Entra en una guarida real, conservando el punto exacto de regreso. */
  enterDungeon(def: DungeonDef) {
    const p = this.player;
    if (!p || this.dungeon) return;
    if (this.villageRaids.current) {
      this.notify('La aldea está bajo ataque. Resuelve la incursión antes de entrar en una mazmorra.', 'warn');
      return;
    }
    this.combat.clearEnemies();
    this.rig.clearLock();
    this.removeBeacon();
    const returnPosition = p.root.position.clone();
    const returnRotation = p.root.rotation.y;
    this.doors.hidePrompt();
    this.world.group.visible = false;
    this.mining.setVisible(false);
    this.npcs.group.visible = false;
    if (this.life) this.life.group.visible = false;
    const room = new DungeonRoom(this.scene, def, 0);
    this.dungeon = { def, floor: 0, room, returnPosition, returnRotation, cleared: false, secretChestClaimed: false, checkpointActivated: false };
    p.root.position.copy(room.entrance);
    p.root.rotation.y = Math.PI;
    p.runtime.velocity.set(0, 0, 0);
    p.runtime.vy = 0;
    p.runtime.grounded = true;
    this.npcs.setDungeonMode(true, p.root.position, p.root.rotation.y);
    this.rig.setIndoor(true);
    this.rig.yaw = 0;
    this.rig.pitch = 0.22;
    this.rig.snap(p.root.position);
    this.spawnDungeonFloor();
    void this.saveGame(true);
    this.audio.door();
    this.audio.setMood('dark');
    this.notify(`${def.name} · Piso 1/${def.floors}`, 'quest');
  }

  private restoreDungeonState(saved: NonNullable<PlayerSave['worldState']>['dungeon']) {
    if (!saved || !this.player) return;
    const validPosition = (value: unknown): value is [number, number, number] =>
      Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
    if (!validPosition(saved.playerPosition) || !validPosition(saved.returnPosition) ||
      !Number.isFinite(saved.playerRotation) || !Number.isFinite(saved.returnRotation) ||
      !Number.isInteger(saved.floor)) return;
    const def = dungeonById(saved.id);
    if (!def) return;
    this.enterDungeon(def);
    const active = this.dungeon;
    if (!active) return;
    const floor = Math.max(0, Math.min(def.floors - 1, Math.floor(saved.floor)));
    if (floor !== active.floor) {
      active.room.dispose(this.scene);
      active.floor = floor;
      active.room = new DungeonRoom(this.scene, def, floor);
      this.player.root.position.copy(active.room.entrance);
      this.spawnDungeonFloor();
    }
    active.returnPosition.set(...saved.returnPosition);
    active.returnRotation = saved.returnRotation;
    this.player.root.position.set(...saved.playerPosition);
    this.player.root.rotation.y = saved.playerRotation;
    active.cleared = saved.cleared;
    active.secretChestClaimed = saved.secretChestClaimed === true;
    active.room.setSecretClaimed(active.secretChestClaimed);
    active.checkpointActivated = saved.checkpointActivated === true;
    active.room.setCheckpointActive(active.checkpointActivated);
    if (active.cleared) this.combat.clearEnemies();
    this.rig.snap(this.player.root.position);
  }

  /** Escala los enemigos a la guarida: cada región mantiene su dificultad. */
  private dungeonEnemy(id: string, targetLevel: number, boss = false) {
    const base = ENEMIES.find(e => e.id === id);
    if (!base) return undefined;
    const factor = targetLevel / Math.max(1, base.level);
    const rewards = scaleDungeonRewards(base, targetLevel, boss);
    return {
      ...base,
      level: targetLevel,
      hp: Math.max(12, Math.round(base.hp * factor * (boss ? 1.45 : 1))),
      atk: Math.max(2, Math.round(base.atk * factor * (boss ? 1.15 : 1))),
      def: Math.max(0, Math.round(base.def * factor)),
      xp: rewards.xp,
      gold: rewards.gold,
      aggro: boss ? 30 : Math.min(base.aggro, 18),
    };
  }

  private spawnDungeonFloor() {
    const d = this.dungeon;
    if (!d) return;
    this.combat.clearEnemies();
    const last = d.floor === d.def.floors - 1;
    const points = d.room.spawnPoints;
    const count = last ? 4 : Math.min(7, 4 + d.floor);
    if (last && !this.playerSave?.defeatedBosses?.includes(d.def.boss)) {
      const boss = this.dungeonEnemy(d.def.boss, d.def.level + d.floor * 2 + 4, true);
      if (boss) this.combat.spawn(boss, d.room.bossSpawn.clone());
    }
    for (let i = 0; i < count; i++) {
      const id = d.def.enemies[(i + d.floor) % d.def.enemies.length];
      const def = this.dungeonEnemy(id, dungeonEncounterLevel(d.def, d.floor, i));
      if (def) this.combat.spawn(def, points[(i + (last ? 1 : 0)) % points.length].clone());
    }
  }

  private updateDungeonClear() {
    const d = this.dungeon;
    if (!d || d.cleared) return;
    if (this.combat.enemies.some(e => e.runtime.hp > 0)) return;
    d.cleared = true;
    d.room.setPortalOpen(true);
    const last = d.floor === d.def.floors - 1;
    this.notify(last ? '¡Jefe derrotado! El portal del botín está abierto.' : 'Piso despejado. La escalera está abierta.', 'quest');
    this.audio.questComplete();
    void this.saveGame(true);
  }

  /** Baja un piso o reclama el botín después del jefe. */
  async descendDungeon() {
    const d = this.dungeon;
    const p = this.player;
    if (!d || !p || this.dungeonTransitioning) return;
    if (!d.cleared) {
      const left = this.combat.enemies.filter(e => e.runtime.hp > 0).length;
      this.notify(`El portal está sellado: quedan ${left} enemigos.`, 'warn');
      return;
    }
    this.dungeonTransitioning = true;
    const fade = this.dungeonFade ??= this.createDungeonFade();
    fade.style.opacity = '1';
    await new Promise<void>(resolve => window.setTimeout(resolve, 220));
    if (d.floor >= d.def.floors - 1) {
      const gold = d.def.level * 18 + d.def.floors * 30;
      this.rpg.economy.addGold(gold);
      this.addXp(d.def.level * 12);
      this.audio.victory();
      this.notify(`Botín de ${d.def.name}: ${gold} monedas.`, 'good');
      this.exitDungeon();
      await this.saveGame(true);
      fade.style.opacity = '0';
      await new Promise<void>(resolve => window.setTimeout(resolve, 220));
      this.dungeonTransitioning = false;
      return;
    }
    d.room.dispose(this.scene);
    d.floor++;
    d.cleared = false;
    d.secretChestClaimed = false;
    d.checkpointActivated = false;
    d.room = new DungeonRoom(this.scene, d.def, d.floor);
    p.root.position.copy(d.room.entrance);
    p.runtime.velocity.set(0, 0, 0);
    this.rig.snap(p.root.position);
    this.spawnDungeonFloor();
    void this.saveGame(true);
    this.audio.gateOpen();
    this.notify(`${d.def.name} · Piso ${d.floor + 1}/${d.def.floors}`, 'quest');
    fade.style.opacity = '0';
    await new Promise<void>(resolve => window.setTimeout(resolve, 220));
    this.dungeonTransitioning = false;
  }

  private createDungeonFade() {
    const overlay = document.createElement('div');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none;opacity:0;background:radial-gradient(circle at center,#171020 0%,#05040a 72%);transition:opacity 220ms ease';
    document.body.appendChild(overlay);
    return overlay;
  }

  private claimDungeonChest() {
    const dungeon = this.dungeon;
    if (!dungeon || dungeon.secretChestClaimed) return;
    const { id, qty } = dungeon.room.secretReward;
    const added = this.rpg.inventory.add(id, qty);
    if (added !== qty) {
      if (added > 0) this.rpg.inventory.remove(id, added);
      this.notify('La mochila está llena; libera espacio para abrir el cofre.', 'warn');
      return;
    }
    dungeon.secretChestClaimed = true;
    dungeon.room.setSecretClaimed(true);
    this.syncInventory();
    void this.saveGame(true);
    this.notify(`Cofre oculto: ${ITEMS.find(item => item.id === id)?.name ?? id} ×${qty}`, 'good');
  }

  private activateDungeonCheckpoint() {
    const dungeon = this.dungeon;
    if (!dungeon || !this.playerSave) return;
    dungeon.checkpointActivated = true;
    dungeon.room.setCheckpointActive(true);
    this.playerSave.hp = maxHp(this.playerSave);
    this.playerSave.mp = maxMp(this.playerSave);
    this.notify('La hoguera queda encendida. Recuperaste vida y maná; este piso será tu punto de retorno.', 'good');
    void this.saveGame(true);
  }

  exitDungeon() {
    const d = this.dungeon;
    const p = this.player;
    if (!d || !p) return;
    const position = d.returnPosition.clone();
    const rotation = d.returnRotation;
    d.room.dispose(this.scene);
    this.combat.clearEnemies();
    this.dungeon = undefined;
    this.npcs.setDungeonMode(false, position);
    this.world.group.visible = true;
    this.mining.setVisible(true);
    this.npcs.group.visible = true;
    if (this.life) this.life.group.visible = true;
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = 0.0042;
    p.root.position.copy(position);
    p.root.rotation.y = rotation;
    p.runtime.velocity.set(0, 0, 0);
    p.runtime.vy = 0;
    p.runtime.grounded = true;
    this.world.update(position.x, position.z);
    this.spawnLocalEnemies();
    this.rig.setIndoor(false);
    this.rig.snap(position);
    this.updateClock(0);
    this.audio.door();
    this.audio.setIndoor(false);
    this.audio.setAmbience('cave', false);
    this.notify('Has vuelto al mundo abierto.', 'info');
  }

  /** Identificador de la ciudad en la que está el jugador. */
  currentTownId(): string | undefined {
    if (!this.player) return undefined;
    const town = this.world.townAt(this.player.root.position.x, this.player.root.position.z, 30);
    return town?.instance.id;
  }

  talkNpc(id: string) {
    const npc = NPCS.find(n => n.id === id);
    if (!npc) {
      const resident = this.npcs.actors.get(id);
      if (resident?.isVillager) this.talkResident(resident);
      return;
    }
    this.rpg.npcs.meet(id);
    const royalQuest = id === 'rey_aldric'
      ? this.playerSave?.quests.active.find(quest => quest.id === 'convocatoria_real' && !quest.completed)
      : undefined;
    const finalQuest = id === 'rey_aldric'
      ? this.playerSave?.quests.active.find(quest => quest.id === 'guerra_final' && !quest.completed)
      : undefined;
    if (!finalQuest && (!royalQuest || royalDebriefReady(royalQuest.objectives.map(objective => objective.done)))) {
      this.rpg.reportTalk(id);
    }
    const relation = this.rpg.npcs.relation(id);
    const savedEnding = this.playerSave?.story.startsWith('ending_')
      ? this.playerSave.story.slice('ending_'.length) as EndingId : undefined;
    const endingLine = savedEnding ? endingNpcReaction(savedEnding, npc.role, npc.race) : undefined;
    const quests = QUESTS.filter(q => q.giver === id && q.id !== 'convocatoria_real' && !this.playerSave!.quests.completed.includes(q.id));
    const companionLine = npc.companion
      ? npc.class === 'archer' ? 'Vigilaré el camino y cubriré al grupo desde lejos. Avísame cuando quieras avanzar.'
        : npc.class === 'mage' ? 'Puedo apoyar con magia elemental. Conserva espacio para que pueda lanzar mis hechizos.'
          : 'Iré al frente y contendré a los enemigos que se acerquen. Mantén el ritmo.'
      : undefined;
    const line = companionLine ?? endingLine ?? (relation >= 25
      ? 'Tu reputación me precede. Si necesitas una mano, cuenta conmigo.'
      : relation <= -10
        ? 'No confío en ti... aún. Demuestra tu valor primero.'
        : 'Bienvenido. Este mundo necesita gente capaz de levantarse y seguir caminando.');
    const actor = this.npcs.actors.get(id);
    const occupationLine = npc.id === 'ines_panadera'
      ? 'El pan sale al alba. Llevo la hornada a la plaza antes de que abran los demás puestos.'
      : npc.role === 'blacksmith' ? 'Puedo revisar tu equipo o preparar una pieza por encargo.'
      : npc.role === 'guard' ? 'Patrullamos por turnos. Si ves criaturas cerca de las puertas, avísanos.'
      : undefined;
    const activity = actor ? ` Ahora: ${actor.intent.toLowerCase()}.` : '';
    const text = `${occupationLine ?? line}${activity} ${quests.length ? `Tengo ${quests.length === 1 ? 'un encargo' : quests.length + ' encargos'} para ti.` : 'Hoy no tengo encargos, pero mis servicios siguen abiertos.'}`;
    this.audio.ui();
    const choices: { text: string; onPick?: () => void }[] = [];
    const reconstruction = npc.town && villageReconstructionChoice(npc.town, this.villageRaids, this.rpg.economy, result => {
      if (result.kind === 'insufficient') { this.notify(`Necesitas ${result.cost} monedas para financiar la reparación.`, 'warn'); return; }
      if (result.kind === 'already_repaired') { this.mobile?.hideDialogue(); this.notify('La aldea ya está reconstruida.', 'info'); return; }
      const faction = this.playerSave?.factions.find(entry => entry.id === 'guardia');
      if (faction) faction.rep = Math.min(100, faction.rep + 1);
      this.applyVillageEconomy(); this.syncInventory(); this.syncWorldState();
      this.notify(`La comunidad de ${result.townId.replaceAll('_', ' ')} ha recibido materiales para reconstruir.`, 'good');
      this.mobile?.hideDialogue(); void this.saveGame(true);
    });
    if (reconstruction) choices.push(reconstruction);
    if (quests.length) {
      choices.push({
        text: `Misiones (${quests.length})`,
        onPick: () => {
          const q = quests[0];
          const res = this.rpg.quests.start(q.id, this.playerSave?.level ?? 1);
          if (res.ok) {
            this.notify('Misión aceptada: ' + q.name, 'quest');
            this.state.trackedQuest = q.id;
            this.rpg.syncCollectObjectives();
            this.updateQuestMarkers();
            this.updateBeacon();
          } else {
            this.notify('Misión no disponible todavía', 'bad');
          }
          this.openPanel('quests');
        },
      });
    }
    if (npc.shop?.length || npc.services?.includes('guild')) {
      choices.push({
        text: npc.id === 'ines_panadera' ? 'Comprar pan y raciones' : npc.shop?.length ? 'Abrir mercado · comprar y vender' : 'Vender botín al gremio',
        onPick: () => {
          this.shopNpcId = npc.id;
          this.openPanel('shop');
        },
      });
    }
    if (npc.services?.includes('forge')) {
      choices.push({ text: 'Ver encargos de forja', onPick: () => this.openPanel('craft') });
    }
    if (npc.services?.includes('alchemy')) {
      choices.push({ text: 'Consultar alquimia', onPick: () => this.openPanel('craft') });
    }
    if (npc.services?.includes('inn')) {
      choices.push({ text: 'Alquilar habitación · 15 monedas', onPick: () => {
        if (this.interiors.current?.kind !== 'inn') this.notify('La habitación se alquila dentro de la posada.', 'info');
        else this.restAtInn();
      } });
    }
    if (npc.services?.includes('heal')) {
      choices.push({ text: 'Solicitar bendición', onPick: () => {
        if (this.interiors.current?.kind !== 'temple') this.notify('Las bendiciones se reciben dentro de un templo.', 'info');
        else this.prayAtAltar();
      } });
    }
    if (npc.services?.includes('guild')) {
      choices.push({ text: 'Gremio', onPick: () => this.openPanel('guild') });
    }
    if (npc.services?.includes('train')) {
      const save = this.playerSave!;
      const trainable = save.skills
        .map(state => ({ state, def: SKILLS.find(skill => skill.id === state.id) }))
        .filter((entry): entry is { state: typeof save.skills[number]; def: typeof SKILLS[number] } =>
          !!entry.def && entry.state.rank < entry.def.maxRank)
        .sort((a, b) => a.state.rank - b.state.rank || a.state.xp - b.state.xp);
      if (trainable.length) {
        for (const { state, def } of trainable) {
          const cost = skillTrainingQuote(state.rank).cost;
          choices.push({
            text: `Entrenar ${def.name} · ${cost} monedas · 2 h`,
            onPick: () => this.trainSkillWithNpc(npc.id, state.id),
          });
        }
      } else {
        choices.push({ text: 'Revisar habilidades disponibles', onPick: () => this.openPanel('skills') });
      }
    }
    if (npc.role === 'king') {
      if (npc.id === 'rey_aldric') {
        const save = this.playerSave!;
        const active = save.quests.active.some(quest => quest.id === 'convocatoria_real' && !quest.completed);
        const completed = save.quests.completed.includes('convocatoria_real');
        const unmet = royalAudienceRequirements({
          level: save.level,
          guildRank: save.guildRank,
          learnedSkills: save.skills.filter(skill => skill.rank > 0).length,
          kills: save.kills,
        });
        const audienceLabel = completed ? 'Consultar la estrategia real'
          : active ? 'Revisar la orden de investigación'
            : unmet.length ? 'Estado de la convocatoria real' : 'Escuchar la convocatoria real';
        choices.push({ text: audienceLabel, onPick: () => {
          if (completed) { this.openPanel('quests'); return; }
          if (active) {
            this.state.trackedQuest = 'convocatoria_real';
            this.updateBeacon();
            this.openPanel('quests');
            return;
          }
          if (unmet.length) {
            this.notify(`El Rey aún espera pruebas de tu progreso: ${unmet.join(', ')}.`, 'info');
            return;
          }
          const result = this.rpg.quests.start('convocatoria_real', save.level);
          if (result.ok) {
            this.state.trackedQuest = 'convocatoria_real';
            this.updateQuestMarkers();
            this.updateBeacon();
            this.notify('El Rey te confía una misión clasificada: investiga el Primer Sello Demoníaco.', 'quest');
            void this.saveGame(true);
          } else this.notify('La orden real no está disponible.', 'warn');
          this.openPanel('quests');
        } });
        const finalMission = save.quests.active.find(quest => quest.id === 'guerra_final' && !quest.completed);
        const chosenEnding = save.flags.find(flag => flag.startsWith('ending_'));
        if (chosenEnding) {
          const epilogue = endingOptions(0, 0).find(option => `ending_${option.id}` === chosenEnding);
          if (epilogue) choices.push({ text: 'Recordar el desenlace', onPick: () => {
            this.mobile?.setDialogue(npc.name, epilogue.epilogue, [{ text: 'Adiós', onPick: () => this.mobile?.hideDialogue() }]);
          } });
        } else if (finalMission) {
          const ready = (finalMission.objectives[0]?.done ?? 0) > 0 && (finalMission.objectives[1]?.done ?? 0) > 0;
          choices.push({
            text: ready ? 'Decidir el futuro de los reinos' : 'Consultar la ofensiva final',
            onPick: () => ready ? this.openEndingChoice() : this.openPanel('quests'),
          });
        } else if (save.quests.completed.includes('guerra_final')) {
          // Older saves completed the finale before branching endings existed.
          choices.push({ text: 'Elegir el legado de la victoria', onPick: () => this.openEndingChoice() });
        } else if (save.flags.includes('demon_lord_defeated')) {
          // La campaña real es opcional: si el jugador llegó al trono por su cuenta,
          // puede decidir el desenlace sin haber aceptado la cadena de guerra.
          choices.push({ text: 'Decidir el futuro tras la victoria', onPick: () => this.openEndingChoice() });
        }
      } else {
        choices.push({ text: 'Solicitar audiencia', onPick: () => this.openPanel('reputation') });
      }
    }
    const relationState = this.rpg.npcs.relationState(id);
    const romance = romanceStage(npc.age, !!npc.romanceable, relation, relationState?.flags ?? []);
    if (romance === 'friendship') {
      choices.push({ text: 'Invitar a cenar · 30 monedas', onPick: () => this.inviteNpcToDinner(id) });
    } else if (romance === 'mutual_interest') {
      choices.push({ text: 'Confesar tus sentimientos', onPick: () => this.beginRomance(id) });
      choices.push({ text: 'Invitar a cenar · 30 monedas', onPick: () => this.inviteNpcToDinner(id) });
    } else if (romance === 'partner') {
      choices.push({ text: 'Compartir una cena · 30 monedas', onPick: () => this.inviteNpcToDinner(id) });
      choices.push({ text: 'Hablar sobre la relación', onPick: () => this.mobile?.setDialogue(npc.name,
        'La relación se construye con tiempo y decisiones de ambos. ¿Qué quieres hacer?', [
          { text: 'Seguir juntos', onPick: () => this.mobile?.hideDialogue() },
          { text: 'Terminar la relación con respeto', onPick: () => this.endRomance(id) },
        ]) });
    }
    if (npc.companion) {
      const recruited = this.playerSave?.companions.includes(npc.id) ?? false;
      choices.push({
        text: recruited ? 'Pedir que deje el grupo' : 'Invitar al grupo de viaje',
        onPick: () => recruited ? this.dismissCompanion(npc.id) : this.recruitCompanion(npc.id),
      });
    }
    choices.push({ text: 'Reputación', onPick: () => this.openPanel('reputation') });
    choices.push({ text: 'Adiós', onPick: () => this.mobile?.hideDialogue() });
    this.mobile?.setDialogue(npc.name, text, choices);
  }

  private talkResident(actor: NpcActor) {
    const npc = actor.def;
    const town = this.world.towns.get(npc.town)?.instance;
    const townName = town?.name ?? npc.town.replaceAll('_', ' ');
    const day = this.playerSave?.day ?? 0;
    this.rpg.npcs.meet(npc.id);
    const showReply = (text: string) => this.mobile?.setDialogue(npc.name, text, [
      { text: 'Seguir conversando', onPick: () => this.talkNpc(npc.id) },
      { text: 'Despedirme', onPick: () => this.mobile?.hideDialogue() },
    ]);
    const places = town?.buildings.slice(0, 5).map(building => building.name) ?? [];
    const choices: { text: string; onPick?: () => void }[] = [
      { text: '¿Cómo va tu día?', onPick: () => showReply(citizenResponse('day', npc.role, townName, day)) },
      { text: '¿Qué se comenta en los caminos?', onPick: () => showReply(citizenResponse('rumor', npc.role, townName, day)) },
      { text: '¿Qué lugares puedo visitar?', onPick: () => showReply(places.length
        ? `En ${townName} puedes acercarte a ${places.join(', ')}. Los vecinos suelen estar por sus puestos durante el día.`
        : `Este asentamiento es pequeño, pero sus habitantes conocen bien los caminos de la región.`) },
      { text: 'Despedirme', onPick: () => this.mobile?.hideDialogue() },
    ];
    this.mobile?.setDialogue(npc.name, citizenGreeting(npc.role, npc.name, townName), choices);
  }

  private inviteNpcToDinner(npcId: string) {
    const save = this.playerSave;
    if (!save) return;
    const dinner = this.romance.dinner(npcId, save.day, save.hour);
    if (!dinner.ok) { this.notify(dinner.message, 'info'); return; }
    save.hour += 2;
    while (save.hour >= 24) { save.hour -= 24; save.day++; }
    this.survival.sleep(2);
    save.hunger = this.survival.hunger;
    this.updateClock(0);
    this.syncInventory();
    this.notify(dinner.message, 'good');
    void this.saveGame(true);
  }

  private beginRomance(npcId: string) {
    const npc = NPCS.find(candidate => candidate.id === npcId);
    const result = this.romance.begin(npcId);
    if (!result.ok) { this.notify(result.message, 'info'); return; }
    this.notify(result.message, 'good');
    this.mobile?.setDialogue(npc.name,
      'Me alegra que podamos hablar con honestidad. Quiero intentar construir algo contigo, paso a paso.',
      [{ text: 'Compartir el momento', onPick: () => this.mobile?.hideDialogue() }]);
    void this.saveGame(true);
  }

  private endRomance(npcId: string) {
    this.romance.end(npcId);
    this.notify('La relación terminó con respeto. La amistad puede recuperarse con el tiempo.', 'info');
    this.mobile?.hideDialogue();
    void this.saveGame(true);
  }

  private currentEndings() {
    const save = this.playerSave!;
    const allies = ['aventureros', 'guardia', 'magos', 'comerciantes'];
    const reputation = save.factions.reduce((sum, faction) => sum + (allies.includes(faction.id) ? Math.max(0, faction.rep) : 0), 0);
    return endingOptions(reputation, save.companions.length);
  }

  private openEndingChoice() {
    const choices = this.currentEndings().map(ending => ({
      text: ending.available ? ending.title : `${ending.title} · Requisito pendiente`,
      onPick: () => ending.available
        ? this.chooseEnding(ending.id)
        : this.notify(ending.requirement ?? 'Aún no cumples las condiciones de este desenlace.', 'info'),
    }));
    choices.push({ text: 'Pensarlo un poco más', onPick: () => this.mobile?.hideDialogue() });
    this.mobile?.setDialogue('Rey Aldric',
      'La guerra terminó. Tu reputación, tus lazos y tu decisión definirán la era que comienza.', choices);
  }

  private chooseEnding(id: EndingId) {
    const save = this.playerSave;
    const mission = save?.quests.active.find(quest => quest.id === 'guerra_final' && !quest.completed);
    const legacyCompleted = save?.quests.completed.includes('guerra_final') ?? false;
    const defeatedWithoutCampaign = save?.flags.includes('demon_lord_defeated') ?? false;
    const campaignReady = !!mission && (mission.objectives[0]?.done ?? 0) > 0 && (mission.objectives[1]?.done ?? 0) > 0;
    const missionReady = canResolveEnding(defeatedWithoutCampaign, legacyCompleted, campaignReady);
    if (!save || !missionReady) {
      this.notify('Aún debes completar la ofensiva final antes de decidir.', 'warn');
      return;
    }
    const ending = this.currentEndings().find(option => option.id === id);
    if (!ending?.available) {
      this.notify(ending?.requirement ?? 'Ese desenlace no está disponible.', 'warn');
      return;
    }
    const result = campaignReady
      ? this.rpg.reportTalk('rey_aldric')
      : { completed: ['guerra_final'] };
    if (mission && !campaignReady) this.rpg.quests.abandon('guerra_final');
    if (!result.completed.includes('guerra_final')) {
      this.notify('No se pudo registrar la decisión. Revisa los objetivos de la misión.', 'warn');
      return;
    }
    const flag = `ending_${id}`;
    if (!save.flags.includes(flag)) save.flags.push(flag);
    if (!save.flags.includes('war_ended')) save.flags.push('war_ended');
    const endingRep: Record<EndingId, string> = { realm_pact: 'guardia', free_roads: 'aventureros', shadow_crown: 'demonios' };
    const faction = save.factions.find(state => state.id === endingRep[id]);
    if (faction) faction.rep = Math.max(-100, Math.min(100, faction.rep + (id === 'shadow_crown' ? 60 : 20)));
    save.story = flag;
    this.state.trackedQuest = '';
    this.updateQuestMarkers();
    this.updateBeacon();
    this.syncInventory();
    this.mobile?.setDialogue('Rey Aldric', ending.epilogue, [{ text: 'Adiós', onPick: () => this.mobile?.hideDialogue() }]);
    this.notify('El desenlace quedó guardado. El mundo libre permanece abierto.', 'quest');
    void this.saveGame(true);
  }

  private trainSkillWithNpc(npcId: string, skillId: string) {
    const save = this.playerSave;
    const state = save?.skills.find(skill => skill.id === skillId);
    const def = SKILLS.find(skill => skill.id === skillId);
    if (!save || !state || !def || state.rank >= def.maxRank) {
      this.notify('Esa habilidad no está disponible para entrenamiento.', 'warn');
      return;
    }
    if (this.rpg.npcs.relation(npcId) < -10) {
      this.notify('El maestro no acepta entrenarte mientras la relación siga deteriorada.', 'warn');
      return;
    }
    const quote = skillTrainingQuote(state.rank);
    const cost = quote.cost;
    if (!this.rpg.economy.spendGold(cost)) {
      this.notify(`El entrenamiento cuesta ${cost} monedas.`, 'bad');
      return;
    }
    const mastery = practiceLearnedSkill(save, skillId, this.progression);
    if (!mastery) {
      this.rpg.economy.addGold(cost);
      this.notify('No se pudo iniciar la práctica; se devolvió el pago.', 'warn');
      return;
    }
    save.hour += quote.hours;
    while (save.hour >= 24) { save.hour -= 24; save.day++; }
    this.survival.sleep(quote.hours);
    save.hunger = this.survival.hunger;
    this.rpg.npcs.adjustRelation(npcId, 1);
    this.updateClock(0);
    this.syncInventory();
    this.notify(mastery.leveledUp
      ? `${def.name} alcanzó el rango ${mastery.newRank}. La práctica tomó dos horas.`
      : `Práctica completada: ${def.name} ganó ${mastery.xpGained} de maestría.`, 'good');
    void this.saveGame(true);
  }

  private recruitCompanion(id: string) {
    const save = this.playerSave;
    const npc = NPCS.find(candidate => candidate.id === id && candidate.companion);
    if (!save || !npc) return;
    const party = save.companions ??= [];
    const result = companionRecruitmentResult(party, id, save.level, Math.max(3, npc.level ?? 3), this.rpg.npcs.relation(id));
    if (result !== 'available') {
      const message = result === 'party_full' ? 'El grupo ya tiene tres integrantes. Pide a alguien que se retire primero.'
        : result === 'level_too_low' ? `${npc.name} quiere viajar contigo cuando alcances el nivel ${Math.max(3, npc.level ?? 3)}.`
          : result === 'relation_too_low' ? 'La relación está dañada. Repara la confianza antes de invitarle.'
            : `${npc.name} ya forma parte de tu grupo.`;
      this.notify(message, result === 'already_recruited' ? 'info' : 'warn');
      return;
    }
    party.push(id);
    this.rpg.npcs.adjustRelation(id, 2);
    this.npcs.setParty(party);
    this.notify(`${npc.name} se une al grupo. Puede seguirte y luchar a tu lado.`, 'good');
    void this.saveGame(true);
  }

  private dismissCompanion(id: string) {
    const save = this.playerSave;
    if (!save) return;
    const npc = NPCS.find(candidate => candidate.id === id);
    save.companions = save.companions.filter(companion => companion !== id);
    this.npcs.setParty(save.companions);
    this.notify(`${npc?.name ?? id} deja el grupo y vuelve a su rutina.`, 'info');
    void this.saveGame(true);
  }

  updateQuestMarkers() {
    const map = new Map<string, boolean>();
    for (const npc of NPCS) {
      const has = QUESTS.some(q => q.giver === npc.id && this.rpg.quests.canStart(q.id, this.playerSave?.level ?? 1, this.playerSave?.quests.completed ?? []));
      if (has) map.set(npc.id, true);
    }
    this.npcs.setQuestMarkers(map);
  }

  /** Baliza 3D sobre el objetivo de la misión rastreada. */
  updateBeacon() {
    const quest = QUESTS.find(q => q.id === this.state.trackedQuest);
    const target = quest?.objectives.find(o => o.type === 'reach' || o.type === 'explore');
    const poi = target?.type === 'explore'
      ? POIS.find(p => p.id === target.target)
      : target ? { pos: [target.x ?? 0, target.z ?? 0] } : undefined;
    if (!poi) { this.removeBeacon(); return; }
    if (!this.beacon) {
      this.beacon = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeTextTexture('▼', '#ffe36b', 44), transparent: true, depthTest: false,
      }));
      this.beacon.scale.set(2.2, 2.2, 1);
      this.beacon.renderOrder = 25;
      this.scene.add(this.beacon);
    }
    const x = poi.pos[0], z = poi.pos[1];
    this.beacon.position.set(x, this.world.height(x, z) + 6, z);
    this.beacon.visible = true;
  }

  private removeBeacon() {
    if (this.beacon) { this.scene.remove(this.beacon); this.beacon = undefined; }
  }

  // ---------------------------------------------------------------------------
  // Combate
  // ---------------------------------------------------------------------------

  damagePlayer(amount: number, element = 'physical') {
    const save = this.playerSave!;
    if (!this.player || this.player.runtime.invulnerable > 0) return;
    let damage = physicalDamage(save, amount);
    damage = Math.max(1, Math.round(damage * elementalDamageMultiplier(save, element)));
    if (this.player.runtime.skillDefenseTimer > 0) {
      damage = Math.max(1, Math.round(damage * (1 - this.player.runtime.skillDamageReduction)));
    }
    const blocking = this.input.isDown('block') && this.player.runtime.stamina > 0;
    if (blocking) {
      const shieldArmor = ITEMS.find(item => item.id === save.equipped.offhand?.id)?.armor ?? 0;
      damage = Math.max(1, Math.round(damage * blockDamageMultiplier(shieldArmor)));
      const staminaCost = amount * (shieldArmor > 0 ? Math.max(0.45, 0.8 - Math.min(72, shieldArmor) * 0.005) : 0.9);
      this.player.runtime.stamina = Math.max(0, this.player.runtime.stamina - staminaCost);
      this.player.runtime.invulnerable = 0.12;
      this.audio.block();
    } else {
      this.audio.hurt();
    }
    save.hp = Math.max(0, save.hp - damage);
    this.player.damageFlash();
    this.showDamage(damage, false, this.player.root.position.clone());
    if (save.hp <= 0) this.playerDeath();
  }

  playerDeath() {
    if (this.caravans) this.caravans.passenger = undefined;
    const save = this.playerSave!;
    save.deaths++;
    if (this.dungeon?.checkpointActivated && this.player) {
      this.player.root.position.set(this.dungeon.room.checkpoint.x + 1.5, 0, this.dungeon.room.checkpoint.z);
      this.player.runtime.velocity.set(0, 0, 0);
      this.player.runtime.vy = 0;
      this.player.runtime.grounded = true;
      save.hp = Math.max(1, Math.round(maxHp(save) * 0.6));
      save.mp = Math.max(0, Math.round(maxMp(save) * 0.6));
      this.player.runtime.invulnerable = 2;
      this.rig.snap(this.player.root.position);
      this.notify('Caíste en la mazmorra. La hoguera te devuelve al último punto de descanso.', 'bad');
      this.audio.death();
      void this.saveGame(true);
      return;
    }
    if (this.dungeon) this.exitDungeon();
    save.hp = Math.max(1, Math.round(maxHp(save) * 0.35));
    if (this.player) {
      const town = this.world.towns.get('aldoria');
      const x = town ? town.center.x + 8 : 0;
      const z = town ? town.center.z + 14 : 12;
      this.player.root.position.set(x, this.world.height(x, z), z);
      this.player.runtime.vy = 0;
      this.player.runtime.grounded = true;
      this.spawnLocalEnemies();
    }
    this.notify('Has muerto. El Alba te devuelve a Aldoria.', 'bad');
    this.audio.death();
  }

  enemyKilled(def: EnemyDef, position?: THREE.Vector3, credit: CombatCredit = 'player') {
    const save = this.playerSave!;
    const raidOutcome = this.villageRaids.recordKill(def.tags ?? []);
    if (raidOutcome) this.resolveVillageRaid(raidOutcome);
    const playerEarnedKill = getsAdventurerKillRewards(credit);
    if (playerEarnedKill) this.loot.spawnFromEnemy(def, position ?? this.player!.root.position);
    if (playerEarnedKill) {
      save.kills++;
      this.addXp(def.xp);
      this.rpg.reportKill(def.id);
      this.contracts.report('kill', def.id);
      if (def.behaviour === 'boss' || def.boss) {
        this.playerSave.defeatedBosses ??= [];
        if (!this.playerSave.defeatedBosses.includes(def.id)) this.playerSave.defeatedBosses.push(def.id);
        this.rpg.reportBoss(def.id);
      }
      const jobPoints = this.jobs.points;
      this.jobs.awardKill(def);
      if (this.jobs.points > jobPoints) this.notify('¡Rango de cazador elevado! +1 punto de oficio', 'quest');
      if (def.id === 'senor_demonio' && !save.flags.includes('demon_lord_defeated')) {
        save.flags.push('demon_lord_defeated');
        this.rpg.economy.addGold(5000);
        this.addXp(2500);
        this.notify('El Señor Demonio cayó. Regresa ante Aldric para decidir el futuro de los reinos.', 'quest');
        this.audio.victory();
      } else {
        this.notify(`${def.name} derrotado · +${def.xp} EXP`, 'good');
      }
    } else if (raidOutcome) this.notify(`La guardia repelió el ataque en ${raidOutcome.townId}.`, 'good');
    this.syncInventory();
    this.syncWorldState();
  }

  private syncWorldState() {
    if (!this.playerSave) return;
    this.playerSave.worldState = {
      gameTime: this.gameTime,
      lastRaidAt: this.lastRaidAt,
      villageRaid: this.villageRaids.serialize(),
      companionReturns: this.npcs.serializeCompanionReturns(),
      mines: this.mining.serialize(),
      doors: this.doors.saveState(),
      npcs: this.npcs.serializeActors(),
      loot: this.loot.serialize(),
      ...(this.dungeon && this.player ? { dungeon: {
        id: this.dungeon.def.id,
        floor: this.dungeon.floor,
        cleared: this.dungeon.cleared,
        secretChestClaimed: this.dungeon.secretChestClaimed,
        checkpointActivated: this.dungeon.checkpointActivated,
        playerPosition: [this.player.root.position.x, this.player.root.position.y, this.player.root.position.z],
        playerRotation: this.player.root.rotation.y,
        returnPosition: [this.dungeon.returnPosition.x, this.dungeon.returnPosition.y, this.dungeon.returnPosition.z],
        returnRotation: this.dungeon.returnRotation,
      } } : {}),
    };
  }

  private mineVein(id: string) {
    const result = this.mining.mine(id, this.gameTime);
    if (!result) { this.notify('Esta veta ya se agotó.', 'info'); return; }
    const added = this.rpg.inventory.add(result.itemId, result.qty);
    if (added !== result.qty) {
      if (added > 0) this.rpg.inventory.remove(result.itemId, added);
      this.mining.restoreDeposit(id);
      this.notify('La mochila está llena; la veta sigue disponible.', 'warn');
      return;
    }
    this.jobs.awardGather(1);
    this.contracts.report('collect', result.itemId, result.qty);
    this.syncInventory();
    this.syncWorldState();
    const item = ITEMS.find(entry => entry.id === result.itemId);
    this.notify(`Minería: ${item?.name ?? result.itemId} ×${result.qty}`, 'good');
    this.audio.hit();
    void this.saveGame(true);
  }

  private collectLoot(drop: { id: string; qty: number }) {
    if (drop.id === 'moneda_cobre' || drop.id === 'moneda_plata' || drop.id === 'moneda_oro') {
      const mult = drop.id === 'moneda_oro' ? 10000 : drop.id === 'moneda_plata' ? 100 : 1;
      const copper = drop.qty * mult;
      this.rpg.economy.addGold(copper);
      this.notify(`+${LootSystem.formatCoins(copper)}`, 'good');
      this.audio.coin();
      this.syncInventory();
      return;
    }
    const added = this.rpg.inventory.add(drop.id, drop.qty);
    if (added > 0) {
      this.jobs.awardGather(1);
      this.contracts.report('collect', drop.id, added);
      this.notify(`${ITEMS.find(i => i.id === drop.id)?.name ?? drop.id} ×${added}`, 'good');
      this.audio.coin();
      this.syncInventory();
    } else this.notify('La mochila está llena', 'warn');
  }

  private consumeWeaponAmmo(weapon: (typeof ITEMS)[number] | undefined) {
    const options = weapon?.weapon?.type === 'crossbow'
      ? ['perno_ballesta', 'flecha_hueso']
      : ['flecha_cazador', 'flecha_hueso'];
    const ammo = options.find(id => this.rpg.inventory.has(id));
    if (!ammo) {
      this.notify(weapon?.weapon?.type === 'crossbow' ? 'No tienes pernos para la ballesta.' : 'No tienes flechas para el arco.', 'warn');
      return false;
    }
    this.rpg.inventory.remove(ammo, 1);
    this.syncInventory();
    return true;
  }

  private strikeWildlife(damage: number, range: number) {
    if (!this.player || !this.life || this.dungeon || this.interiors?.current) return false;
    const result = this.life.strike(this.player.root.position, this.player.root.rotation.y, damage, range);
    if (!result) return false;
    this.resolveWildlifeStrike(result);
    return true;
  }

  private strikeWildlifeProjectile(position: THREE.Vector3, damage: number, radius: number) {
    if (!this.player || !this.life || this.dungeon || this.interiors?.current) return false;
    const result = this.life.strikeProjectile(position, damage, radius);
    if (!result) return false;
    this.resolveWildlifeStrike(result);
    return true;
  }

  private resolveWildlifeStrike(result: WildlifeStrikeResult) {
    this.audio.hit();
    if (result.killed) {
      this.addXp(result.xp);
      for (const drop of result.drops) this.loot.spawn(drop.id, drop.qty, result.position);
      this.notify(`Caza: ${result.kind} · +${result.xp} EXP`, 'good');
      this.syncWorldState();
    } else this.notify(`La presa herida huye: ${result.kind}.`, 'warn');
  }

  /** Los puntos de oficio también pueden aprender o mejorar habilidades. */
  learnSkillWithJobs(id: string) {
    const save = this.playerSave;
    if (!save) return;
    const def = SKILLS.find(s => s.id === id);
    if (!def) return;
    const existing = save.skills.find(s => s.id === id);
    const cost = existing ? 1 : def.cost ?? 1;
    if (save.skillPoints < cost && this.jobs.spendPoint()) save.skillPoints = cost;
    if (this.progression.learnSkill(save, id)) {
      this.notify('Habilidad aprendida o mejorada', 'good');
      this.syncInventory();
    } else this.notify('No cumples el nivel, rango o coste necesario', 'bad');
  }

  addXp(amount: number) {
    const save = this.playerSave!;
    const result = this.progression.addXp(save, amount);
    save.guildXp += Math.floor(amount * 0.4);
    this.refreshGuildRank();
    if (result.levelUps > 0) {
      save.hp = maxHp(save); save.mp = maxMp(save);
      this.notify(`¡Nivel ${save.level}! Has mejorado tus capacidades`, 'good');
      this.audio.levelup();
      this.awakenPrivateGift(save);
    }
  }

  private awakenPrivateGift(save: PlayerSave) {
    const gift = awakenSealedGift(save);
    if (gift) this.notify(`Tu don privado ha despertado: ${gift.name}. Puedes asignarlo en Habilidades.`, 'quest');
  }

  private refreshGuildRank() {
    const save = this.playerSave;
    if (!save?.guildId) return;
    const guild = guildById(save.guildId);
    const rank = guildRank(guild, save.guildXp);
    if (!rank || rank.index <= save.guildRank) return;
    save.guildRank = rank.index;
    this.notify(`¡El gremio te asciende a rango ${rank.name}!`, 'quest');
    this.audio.levelup();
  }

  syncInventory() {
    const save = this.playerSave!;
    const snap = this.rpg.inventory.serialize();
    save.inventory = snap.inventory;
    save.equipped = snap.equipped;
    save.gold = this.rpg.economy.gold;
    save.hunger = this.survival.hunger;
    save.quests = this.rpg.quests.serialize();
    save.relations = this.rpg.npcs.serializeRelations();
    save.jobs = this.jobs.serialize();
    save.guildContracts = this.contracts.serialize();
    save.forgeOrders = this.forgeOrders.serialize();
    save.homeStorage = this.homeStorage.serialize();
    this.rpg.syncCollectObjectives();
    const weaponId = save.equipped.weapon?.id ?? 'espada_oxidada';
    if (this.player) this.player.equipWeapon(weaponId);
    this.viewModel?.setWeapon(weaponId);
    this.viewModel?.setShield(save.equipped.offhand?.id);
  }

  useItem(id: string) {
    const save = this.playerSave!;
    const result = this.rpg.inventory.useItem(id, {
      hp: save.hp, mp: save.mp, maxHp: maxHp(save), maxMp: maxMp(save),
      stamina: this.player?.runtime.stamina ?? 100, stats: save.stats,
    });
    if (result.ok) {
      const item = ITEMS.find(def => def.id === id);
      if (result.effect?.type === 'heal') save.hp = Math.min(maxHp(save), save.hp + result.effect.amount);
      if (result.effect?.type === 'mana') save.mp = Math.min(maxMp(save), save.mp + result.effect.amount);
      if (result.effect?.type === 'stamina' && this.player) this.player.runtime.stamina = Math.min(100, this.player.runtime.stamina + result.effect.amount);
      if (item?.kind === 'food') {
        this.survival.eat(item.nutrition ?? 20);
        save.hunger = this.survival.hunger;
      }
      this.notify(result.message ?? 'Usado', 'good');
      this.audio.drink();
    } else this.notify('No puedes usar ese objeto', 'bad');
    this.syncInventory();
  }

  useBestPotion() {
    const save = this.playerSave!;
    const potion = save.inventory.find(i => ITEMS.find(x => x.id === i.id)?.effect?.type === 'heal');
    if (!potion) { this.notify('No tienes pociones', 'bad'); return; }
    this.useItem(potion.id);
  }

  craft(recipeId: string) {
    const recipe = RECIPES.find(r => r.id === recipeId);
    if (!recipe) return;
    if (!this.isAtRecipeStation(recipe.station)) {
      this.notify('Lleva este encargo al taller correspondiente.', 'warn');
      return;
    }
    for (const mat of recipe.mats) {
      if (!this.rpg.inventory.has(mat.id, mat.qty)) { this.notify('Faltan materiales', 'bad'); return; }
    }
    const laborCost = this.forgeLaborCost(recipe);
    if (this.rpg.economy.gold < laborCost) { this.notify(`El trabajo cuesta ${laborCost} monedas.`, 'bad'); return; }
    const order = this.forgeOrders.commission(recipe, 1, laborCost, this.gameHour());
    if (!order) { this.notify('No se pudo registrar el encargo.', 'bad'); return; }
    for (const mat of recipe.mats) this.rpg.inventory.remove(mat.id, mat.qty);
    this.rpg.economy.spendGold(laborCost);
    this.notify(`Encargo registrado: ${ITEMS.find(i => i.id === recipe.result)?.name}. Estará listo en ${recipe.time} h.`, 'good');
    this.audio.forge();
    this.syncInventory();
  }

  private gameHour() { return (this.playerSave?.day ?? 1) * 24 + (this.playerSave?.hour ?? 8); }

  private stationKind(station: string): InteriorKind {
    if (station === 'alchemy') return 'alchemy';
    if (station === 'cook') return 'inn';
    if (station === 'enchant') return 'temple';
    return 'smith';
  }

  private isAtRecipeStation(station: string) {
    return this.interiors.current?.kind === this.stationKind(station);
  }

  private forgeLaborCost(recipe: typeof RECIPES[number]) {
    const base = ITEMS.find(item => item.id === recipe.result)?.price ?? 0;
    return Math.max(5, Math.round(base * 0.16 + recipe.time * 6));
  }

  private wearEquippedWeapon(itemId: string, amount: number) {
    const save = this.playerSave;
    if (!save || !ITEM_BY_ID.get(itemId)?.weapon) return;
    const equipped = this.rpg.inventory.equippedItem('weapon');
    if (equipped?.id !== itemId) return;
    const before = this.rpg.inventory.currentWeaponCondition();
    const after = this.rpg.inventory.wearEquippedWeapon(amount);
    if (before > 0 && after === 0) {
      this.notify(`${ITEM_BY_ID.get(itemId)?.name ?? 'El arma'} se ha mellado. La forja puede repararla.`, 'warn');
      void this.saveGame(true);
    }
  }

  private weaponConditionView() {
    const save = this.playerSave;
    const weaponId = save?.equipped.weapon?.id;
    if (!weaponId) return null;
    const item = ITEM_BY_ID.get(weaponId);
    if (!item?.weapon) return null;
    const condition = this.rpg.inventory.currentWeaponCondition();
    const repairCost = weaponRepairCost(item.price, condition);
    return {
      name: item.name,
      condition,
      repairCost,
      canRepair: condition < 100 && this.interiors.current?.kind === 'smith' && this.rpg.economy.gold >= repairCost,
    };
  }

  private repairEquippedWeapon() {
    const save = this.playerSave;
    const weaponId = save?.equipped.weapon?.id;
    if (!weaponId) return;
    const item = ITEM_BY_ID.get(weaponId);
    if (!item?.weapon) return;
    if (this.interiors.current?.kind !== 'smith') {
      this.notify('Lleva el arma a una forja para repararla.', 'warn');
      return;
    }
    const condition = this.rpg.inventory.currentWeaponCondition();
    const cost = weaponRepairCost(item.price, condition);
    if (!cost) { this.notify('El arma está en buen estado.', 'info'); return; }
    if (!this.rpg.economy.spendGold(cost)) { this.notify(`La reparación cuesta ${cost} monedas.`, 'bad'); return; }
    if (!this.rpg.inventory.repairEquippedWeapon()) return;
    this.syncInventory();
    void this.saveGame(true);
    this.notify(`${item.name} reparada en la forja por ${cost} monedas.`, 'good');
  }

  private forgeOrderView() {
    const now = this.gameHour();
    return this.forgeOrders.list().filter(order => order.status !== 'claimed').map(order => {
      const recipe = RECIPES.find(item => item.id === order.recipeId);
      return {
        id: order.id,
        itemName: ITEMS.find(item => item.id === recipe?.result)?.name ?? recipe?.result ?? 'Encargo desconocido',
        quantity: recipe?.qty ?? order.quantity,
        status: order.status,
        hoursRemaining: Math.max(0, Math.ceil(order.readyAt - now)),
        canClaim: this.isAtRecipeStation(recipe?.station ?? 'forge'),
      };
    });
  }

  private claimForgeOrder(id: string) {
    const order = this.forgeOrders.list().find(item => item.id === id);
    const recipe = RECIPES.find(item => item.id === order?.recipeId);
    if (!order || !recipe) { this.notify('No encontramos ese encargo.', 'bad'); return; }
    if (!this.isAtRecipeStation(recipe.station)) { this.notify('Recoge el encargo en el taller donde lo solicitaste.', 'warn'); return; }
    this.forgeOrders.advance(this.gameHour());
    const total = recipe.qty * order.quantity;
    const added = this.rpg.inventory.add(recipe.result, total);
    if (added !== total) {
      if (added > 0) this.rpg.inventory.remove(recipe.result, added);
      this.notify('Libera espacio en la mochila para recoger el encargo.', 'warn');
      return;
    }
    const claimed = this.forgeOrders.claim(id, this.gameHour());
    if (!claimed) {
      this.rpg.inventory.remove(recipe.result, total);
      this.notify('El encargo todavía está en proceso.', 'warn');
      return;
    }
    this.jobs.awardCraft(recipe.station, recipe.level);
    this.rpg.reportCraft(recipe.result);
    this.syncInventory();
    this.notify(`Recogiste: ${ITEMS.find(item => item.id === recipe.result)?.name} ×${total}.`, 'good');
  }

  showDamage(amount: number, crit: boolean, position: THREE.Vector3) {
    if (!settings.showDamage) return;
    const el = document.createElement('div');
    el.textContent = `${crit ? '✦' : ''}${Math.round(amount)}`;
    el.style.cssText = 'position:fixed;z-index:20;pointer-events:none;color:#ffd4dc;font-weight:900;font-size:19px;text-shadow:0 2px 4px #000;transition:transform .7s ease-out,opacity .7s';
    document.body.appendChild(el);
    const proj = position.clone().project(this.camera);
    const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    requestAnimationFrame(() => { el.style.transform = 'translateY(-45px) scale(1.25)'; el.style.opacity = '0'; });
    setTimeout(() => el.remove(), 750);
  }

  showFps() {
    let el = document.getElementById('fps-counter') as HTMLDivElement | null;
    if (!el) {
      el = document.createElement('div');
      el.id = 'fps-counter';
      el.style.cssText = 'position:fixed;left:50%;top:4px;transform:translateX(-50%);z-index:60;padding:2px 8px;border-radius:8px;background:#000a;color:#8f8;font:12px monospace;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent = this.fps + ' FPS';
  }

  // ---------------------------------------------------------------------------
  // Mapa / minimapa
  // ---------------------------------------------------------------------------

  minimapData() {
    const p = this.player;
    if (!p) return { player: [0, 0] as [number, number], pois: [], enemies: [], radius: 90, heading: 0 };
    const pois = this.dungeon ? [] : POIS.map(poi => ({ id: poi.id, name: poi.name, x: poi.pos[0], z: poi.pos[1], kind: poi.kind }));
    const enemies = this.combat.enemies
      .filter(e => e.runtime.hp > 0)
      .map(e => ({ x: e.runtime.group.position.x, z: e.runtime.group.position.z, boss: e.runtime.def.behaviour === 'boss' }));
    const towns = this.dungeon ? [] : [...this.world.towns.values()].map(t => ({ x: t.center.x, z: t.center.z, name: t.instance.name }));
    return {
      player: [p.root.position.x, p.root.position.z] as [number, number],
      pois, enemies, towns, radius: this.dungeon ? 24 : 120, heading: this.cameraYaw,
    };
  }

  // ---------------------------------------------------------------------------
  // Tienda, gremio y reputación
  // ---------------------------------------------------------------------------

  shopView() {
    const npcId = this.shopNpcId;
    if (!npcId) return null;
    const npc = NPCS.find(n => n.id === npcId);
    if (!npc) return null;
    const shop = this.rpg.economy.getShop(npcId);
    if (!shop) return null;
    const relation = this.rpg.npcs.relation(npcId);
    const items = shop.entries.filter(entry => this.rpg.economy.quoteBuy(npcId, entry.itemId, 1, relation)).map(entry => {
      const def = ITEMS.find(i => i.id === entry.itemId);
      const quote = this.rpg.economy.quoteBuy(npcId, entry.itemId, 1, relation);
      return {
        id: entry.itemId,
        name: def?.name ?? entry.itemId,
        icon: def?.icon ?? '📦',
        price: quote?.totalPrice ?? def?.price ?? 10,
        desc: def?.desc,
        rarity: def?.rarity,
        level: def?.level,
        kind: def?.kind,
        stock: entry.unlimited ? undefined : this.rpg.economy.stockOf(npcId, entry.itemId),
      };
    });
    const sellPrices = Object.fromEntries((this.playerSave?.inventory ?? []).flatMap(stack => {
      const quote = this.rpg.economy.quoteSell(npcId, stack.id, 1, relation);
      return quote ? [[stack.id, quote.unitPrice] as const] : [];
    }));
    const marketType = shop.marketProfile ? (this.rpg.economy.getMarketProfile(shop.marketProfile)?.name ?? 'Mercado local') : 'Mercado local';
    return { npcName: npc.name, title: npc.title, gold: this.rpg.economy.gold, marketType, items, sellPrices, sellOnly: items.length === 0 };
  }

  private assignRegionalMarkets() {
    for (const npc of NPCS) {
      if (!this.rpg.economy.getShop(npc.id)) continue;
      const t = npc.town;
      const profile = t === 'aldoria' ? 'capital'
        : t === 'kharun' ? 'mining'
        : t === 'porto_oro' || t === 'puerto_neblina' ? 'port'
        : t === 'ciudad_ceniza' || t === 'bastion_vacio' ? 'dark'
        : t === 'villa_elfica' || t === 'fangoria' || t === 'pueblo_rio' ? 'nature'
        : 'village';
      this.rpg.economy.assignMarketProfile(npc.id, profile);
    }
  }

  private skillDash(distance: number) {
    const player = this.player;
    if (!player) return false;
    const direction = new THREE.Vector3(Math.sin(player.root.rotation.y), 0, Math.cos(player.root.rotation.y));
    const pos = player.root.position;
    const [x, z] = sweepMovement(pos.x, pos.z, direction.x * distance, direction.z * distance, 0.45, this.playerCollision);
    if (Math.abs(pos.x - x) + Math.abs(pos.z - z) < 0.0001) return false;
    pos.set(x, player.runtime.grounded ? this.groundAt(x, z) : pos.y, z);
    player.runtime.velocity.set(0, 0, 0);
    player.runtime.dodgeTimer = 0.42;
    player.runtime.invulnerable = Math.max(player.runtime.invulnerable, 0.32);
    this.rig.snap(player.root.position);
    this.audio.dodge();
    return true;
  }

  private applySkillBuff(skill: SkillDef) {
    const runtime = this.player?.runtime;
    if (!runtime) return false;
    const duration = Math.max(4, skill.duration ?? Math.min(30, skill.cooldown * 2.5 + 4));
    if (skill.id.includes('escudo')) {
      runtime.skillDefenseTimer = Math.max(runtime.skillDefenseTimer, duration);
      runtime.skillDamageReduction = Math.max(runtime.skillDamageReduction, 0.32);
    } else {
      runtime.skillDamageTimer = Math.max(runtime.skillDamageTimer, duration);
      runtime.skillDamageMultiplier = Math.max(runtime.skillDamageMultiplier, 1 + Math.min(0.65, Math.max(0.15, skill.power * 0.22)));
    }
    this.notify(`${skill.name}: activo durante ${Math.round(duration)} s`, 'good');
    return true;
  }

  private handleSkillMastery(skillId: string, _hit: boolean, killed: boolean) {
    const save = this.playerSave;
    if (!save) return;
    const res = this.progression.skillUse(save, skillId, 1, killed);
    if (res?.leveledUp) {
      const sk = SKILLS.find(s => s.id === skillId);
      this.notify(`¡${sk?.name ?? skillId} sube a Rango ${res.newRank}!`, 'quest');
      this.audio.levelup();
    }
  }

  private targetEnemyView() {
    if (!this.player) return null;
    const locked = this.rig?.lockedObject;
    let target = locked ? this.combat.enemies.find(e => e.runtime.group === locked && e.runtime.hp > 0) : undefined;
    if (!target) {
      const near = this.combat.nearestEnemy(this.player.root.position, 18);
      if (near && (near.runtime.hp < near.runtime.maxHp || near.runtime.state !== 'idle')) target = near;
    }
    if (!target) return null;
    const r = target.runtime;
    return {
      name: r.def.name,
      level: r.def.level,
      hp: r.hp,
      maxHp: r.maxHp,
      isBoss: r.def.behaviour === 'boss' || !!r.def.boss,
      element: r.def.element,
    };
  }

  buyItem(id: string) {
    const npcId = this.shopNpcId;
    if (!npcId) { this.notify('No estás en ninguna tienda', 'bad'); return; }
    const result = this.rpg.buyFrom(npcId, id, 1);
    if (result.ok) {
      this.notify(`Comprado: ${ITEMS.find(i => i.id === id)?.name ?? id}`, 'good');
      this.audio.coin();
    } else {
      const fail = result as Extract<TransactionResult, { ok: false }>;
      this.notify('No se puede comprar: ' + this.shopError(fail.reason), 'bad');
      this.audio.error();
    }
    this.syncInventory();
  }

  sellItem(id: string) {
    const npcId = this.shopNpcId;
    if (!npcId) { this.notify('No estás en ninguna tienda', 'bad'); return; }
    const result = this.rpg.sellTo(npcId, id, 1);
    if (result.ok) {
      this.notify(`Vendido por ${result.totalPrice} monedas`, 'good');
      this.audio.coin();
    } else {
      const fail = result as Extract<TransactionResult, { ok: false }>;
      this.notify('No se puede vender: ' + this.shopError(fail.reason), 'bad');
      this.audio.error();
    }
    this.syncInventory();
  }

  private shopError(reason: string) {
    switch (reason) {
      case 'insufficient_gold': return 'no tienes oro suficiente';
      case 'out_of_stock': return 'no hay existencias';
      case 'inventory_full': return 'la mochila está llena';
      case 'item_not_sold': return 'ese objeto no se vende aquí';
      default: return 'transacción imposible';
    }
  }

  private guildOfferList(): GuildContract[] {
    const save = this.playerSave;
    if (!save?.guildId || !guildById(save.guildId)) return [];
    const region = this.player ? regionAt(this.player.root.position.x, this.player.root.position.z).id : 'aldoria';
    const guild = guildById(save?.guildId);
    const rank = guild ? (guildRank(guild, save?.guildXp ?? 0)?.index ?? 0) : 0;
    const active = this.contracts.active();
    const offers = this.contracts.offers(save?.day ?? 1, region, rank)
      .filter(offer => !active.some(c => c.id === offer.id));
    return [...active, ...offers];
  }

  acceptGuildContract(id: string) {
    if (!this.playerSave?.guildId || !guildById(this.playerSave.guildId)) {
      this.notify('Primero debes registrarte en el Gremio de Aventureros.', 'warn');
      return;
    }
    const offer = this.guildOfferList().find(c => c.id === id);
    if (!offer) return;
    if (this.contracts.accept(offer)) {
      this.notify(`Contrato aceptado: ${offer.title}`, 'quest');
      this.audio.uiConfirm();
      this.syncInventory();
    } else this.notify('Puedes llevar hasta 3 contratos activos', 'warn');
  }

  guildView() {
    const save = this.playerSave;
    if (!save) return null;
    const guild = guildById(save.guildId);
    if (!guild) {
      return {
        name: 'Sin gremio', rank: '—', rankIndex: 0, xp: 0, xpNext: 100,
        registered: false,
        examStarted: !!save.guildExamStarted,
        examReady: guildExamReady(save),
        cardName: save.guildCardName ?? '',
        guilds: GUILDS.map(g => ({ id: g.id, name: g.name, joined: false, rank: g.ranks[0].name })),
      };
    }
    const rank = guildRank(guild, save.guildXp) ?? guild.ranks[0];
    const next = guild.ranks.find(r => r.xp > save.guildXp);
    const members = NPCS.filter(n => n.faction === guild.id || n.services?.includes('guild')).slice(0, 6).map(n => ({
      name: n.name, level: n.level ?? 1, role: n.title,
    }));
    return {
      name: guild.name,
      rank: rank.name,
      rankIndex: rank.index,
      registered: true,
      examStarted: !!save.guildExamStarted,
      examReady: !!save.guildExamPassed,
      cardName: save.guildCardName ?? save.name,
      xp: save.guildXp,
      xpNext: next ? next.xp : Math.max(100, guild.ranks[guild.ranks.length - 1].xp),
      members,
      perks: guild.unlocks.map(u => ({
        id: u.id, name: u.name, desc: u.desc, cost: u.cost,
        unlocked: save.guildRank >= u.rank,
      })),
      guilds: GUILDS.map(g => ({
        id: g.id, name: g.name, joined: g.id === guild.id, rank: g.id === guild.id ? rank.name : g.ranks[0].name,
      })),
      contracts: this.guildOfferList().map(c => ({
        id: c.id, title: c.title, body: c.body, progress: c.progress, count: c.count,
        accepted: c.accepted, completed: c.completed, gold: c.gold, xp: c.xp,
      })),
      jobPoints: this.jobs.points,
      jobs: Object.entries(this.jobs.view()).map(([id, job]) => ({ id, name: job.name, rank: job.rank, xp: job.xp, next: job.next })),
    };
  }

  startGuildExam() {
    const save = this.playerSave;
    if (!save) return;
    const insideReception = this.interiors.current?.kind === 'guild';
    if (!beginGuildExam(save, insideReception)) {
      if (save.guildId && guildById(save.guildId)) this.notify('Ya tienes una credencial registrada.', 'info');
      else this.notify('La prueba se inicia en recepción, dentro del Gremio de Aventureros.', 'warn');
      return;
    }
    if (!insideReception) {
      this.notify('La prueba se inicia en recepción, dentro del Gremio de Aventureros.', 'warn');
      return;
    }
    this.notify('Prueba iniciada: derrota a un enemigo y vuelve con la prueba de combate.', 'quest');
  }

  joinGuild(id: string, cardName = '') {
    const save = this.playerSave;
    if (!save) return;
    const result = registerAtGuild(save, id, cardName, this.interiors.current?.kind === 'guild');
    if (result.ok === false) {
      const messages = {
        wrong_place: 'La inscripción se formaliza en la recepción del gremio.',
        already_registered: 'Ya tienes una credencial registrada.',
        exam_not_started: 'Primero inicia la prueba de combate en recepción.',
        exam_incomplete: 'Aún no has superado la prueba. Derrota a un enemigo y vuelve.',
        invalid_name: 'Escribe un nombre de al menos dos caracteres para la tarjeta.',
        unknown_guild: 'Este gremio no está disponible para inscripción.',
      } as const;
      this.notify(messages[result.reason], 'warn');
      return;
    }
    this.notify(`Registro aprobado: ${result.cardName} · Rango F`, 'good');
    this.refreshGuildRank();
    if (this.rpg.inventory.add('sello_aventurero', 1) === 0) {
      this.notify('La credencial quedó registrada. Libera un espacio y solicita una copia en recepción.', 'warn');
    }
    this.audio.quest();
    this.syncInventory();
  }

  donateToGuild(amount: number) {
    const save = this.playerSave;
    if (!save) return;
    const gold = this.rpg.economy.gold;
    if (gold < amount) { this.notify('No tienes oro suficiente', 'bad'); return; }
    this.rpg.economy.spendGold(amount);
    save.guildXp += Math.round(amount / 2);
    const guild = guildById(save.guildId);
    const rank = guildRank(guild, save.guildXp);
    if (guild && rank && rank.index > save.guildRank) {
      save.guildRank = rank.index;
      this.notify('¡Nuevo rango: ' + rank.name + '!', 'quest');
      this.audio.levelup();
    } else {
      this.notify('Aportación al gremio: ' + amount + ' monedas', 'good');
    }
    this.syncInventory();
  }

  reputationView() {
    const save = this.playerSave;
    if (!save) return null;
    const factions = FACTIONS.map(f => {
      const state = save.factions.find(s => s.id === f.id);
      const rep = state?.rep ?? 0;
      return { id: f.id, name: f.name, rep, rank: factionRank(f, rep), color: f.color };
    });
    const relations = save.relations
      .filter(r => r.met)
      .map(r => {
        const npc = NPCS.find(n => n.id === r.npc);
        return { id: r.npc, name: npc?.name ?? r.npc, value: r.value, title: npc?.title };
      });
    return { factions, relations };
  }

  // ---------------------------------------------------------------------------
  // Persistencia
  // ---------------------------------------------------------------------------

  updateAutSave(dt: number) {
    if (!settings.autoSave || !this.playerSave) return;
    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 45) { this.autosaveTimer = 0; this.saveGame(true); }
  }

  /** Reaparición de enemigos cerca del jugador para que el mundo no se vacíe. */
  updateSpawns(dt: number) {
    if (this.dungeon) return;
    if (this.villageRaids.current) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = 6;
    const alive = this.combat.enemies.filter(e => e.runtime.hp > 0).length;
    if (alive >= 8 || !this.player || !this.playerSave) return;
    const pos = this.player.root.position;
    if (raidDue(this.gameTime, this.lastRaidAt, this.playerSave.level, this.playerSave.flags.includes('war_ended')) && alive <= 2) {
      const settlements = [...this.world.towns.values()].map(place => ({
        id: place.instance.id, regionId: place.regionId, radius: place.radius,
        x: place.center.x, z: place.center.z,
      }));
      const target = nearestRaidSettlement(settlements, pos.x, pos.z);
      if (target) {
        const region = regionAt(target.x, target.z);
        const encounterLevel = Math.min(60, Math.max(region.level[0], this.playerSave.level + 3));
        const raid = this.villageRaids.start(target.id, this.gameTime, 4);
        if (!raid) return;
        for (const [x, z] of raidSpawnPoints(target, this.gameTime, 4, pos.x, pos.z)) {
          const demon = this.dungeonEnemy('demonio_menor', encounterLevel);
          if (demon) {
            demon.tags = [...(demon.tags ?? []), 'village_raid', `raid_${raid.id}`];
            this.combat.spawn(demon, new THREE.Vector3(x, this.world.height(x, z), z));
          }
        }
        this.lastRaidAt = this.gameTime;
        this.notify(`¡Incursión demoníaca en ${target.id.replaceAll('_', ' ')}! Los guardias piden ayuda.`, 'quest');
        this.audio.setMood('battle');
        return;
      }
    }
    if (this.world.townAt(pos.x, pos.z, 28)) return;
    const region = regionAt(pos.x, pos.z);
    const pool = ENEMIES.filter(e => region.enemies.includes(e.id) && e.behaviour !== 'boss');
    if (!pool.length) return;
    const def = pool[Math.floor(Math.random() * pool.length)];
    this.spawnEnemy(def.id, 22 + Math.random() * 10);
  }

  private restoreActiveVillageRaid() {
    const raid = this.villageRaids.current;
    const player = this.player;
    if (!raid || !player || raid.remaining <= 0 || this.dungeon) return;
    const place = this.world.towns.get(raid.townId);
    if (!place) return;
    const settlement = { id: raid.townId, regionId: place.regionId, radius: place.radius, x: place.center.x, z: place.center.z };
    const region = regionAt(settlement.x, settlement.z);
    const encounterLevel = Math.min(60, Math.max(region.level[0], this.playerSave?.level ?? 12 + 3));
    const points = raidSpawnPoints(settlement, raid.startedAt, 4, player.root.position.x, player.root.position.z);
    for (const [x, z] of points.slice(4 - raid.remaining)) {
      const demon = this.dungeonEnemy('demonio_menor', encounterLevel);
      if (!demon) continue;
      demon.tags = [...(demon.tags ?? []), 'village_raid', `raid_${raid.id}`];
      this.combat.spawn(demon, new THREE.Vector3(x, this.world.height(x, z), z));
    }
    this.notify(`La incursión contra ${place.instance.name} sigue activa: quedan ${raid.remaining} demonios.`, 'warn');
  }

  private applyVillageEconomy() {
    if (!this.rpg) return;
    for (const npc of NPCS) {
      if (npc.town) this.rpg.economy.setRegionalMultiplier(npc.id, this.villageRaids.priceMultiplier(npc.town), 1);
    }
    for (const townId of this.world.towns.keys()) this.world.setTownDamage(townId, this.villageRaids.damageLevel(townId));
  }

  private resolveVillageRaid(outcome: { townId: string; outcome: 'repelled' | 'failed' }) {
    const town = this.world.towns.get(outcome.townId);
    const name = town?.instance.name ?? outcome.townId.replaceAll('_', ' ');
    if (outcome.outcome === 'repelled') {
      const save = this.playerSave;
      if (save) {
        const reward = 180 + save.level * 8;
        this.rpg.economy.addGold(reward);
        this.addXp(120 + save.level * 12);
        for (const id of ['guardia', 'aventureros']) {
          const faction = save.factions.find(entry => entry.id === id);
          if (faction) faction.rep = Math.min(100, faction.rep + 5);
        }
      }
      this.applyVillageEconomy();
      this.notify(`Incursión repelida en ${name}. La guardia reconoce tu ayuda: recompensa y reputación obtenidas.`, 'good');
      this.audio.questComplete();
    } else {
      const faction = this.playerSave?.factions.find(entry => entry.id === 'guardia');
      if (faction) faction.rep = Math.max(-100, faction.rep - 5);
      this.applyVillageEconomy();
      this.notify(`${name} sufrió daños por la incursión. Los precios locales subieron un 12 %; ayuda a reconstruirla.`, 'bad');
    }
    this.syncInventory();
    this.syncWorldState();
    void this.saveGame(true);
  }

  async saveGame(silent = false, slot = 1) {
    if (!this.playerSave) return;
    this.syncInventory();
    this.syncWorldState();
    // Una recarga siempre devuelve al exterior, nunca a una sala temporal.
    const roomPos = [...this.playerSave.position] as [number, number, number];
    const roomRot = this.playerSave.rotation;
    if (this.dungeon) {
      this.playerSave.position = [this.dungeon.returnPosition.x, this.dungeon.returnPosition.y, this.dungeon.returnPosition.z];
      this.playerSave.rotation = this.dungeon.returnRotation;
    } else if (this.interiors.current) {
      const visit = this.interiors.current;
      this.playerSave.position = [visit.returnPosition.x, visit.returnPosition.y, visit.returnPosition.z];
      this.playerSave.rotation = visit.returnRotation;
    }
    const saved = silent
      ? await this.save.saveAuto(this.playerSave, { region: this.currentRegionName() })
      : await this.save.saveGame(slot, this.playerSave, { region: this.currentRegionName() });
    if (this.dungeon || this.interiors.current) {
      this.playerSave.position = roomPos;
      this.playerSave.rotation = roomRot;
    }
    await this.save.saveSettings(settings);
    if (!saved) { this.notify('Ranura de guardado no válida', 'bad'); return; }
    if (silent || slot === 1) this.state.hasResume = true;
    bus.emit('save', { slot: silent ? 0 : slot });
    if (!silent) this.notify(`Partida guardada en ranura ${slot}`, 'good');
  }

  async quitToTitle() {
    this.state.screen = 'title';
    this.audio.setSoundscape();
    await this.saveGame(true);
    if (this.dungeon) this.exitDungeon();
    if (this.interiors.current) this.exitBuilding(true);
    if (this.player) {
      if (this.playerSave) {
        this.playerSave.position = [this.player.root.position.x, this.player.root.position.y, this.player.root.position.z];
        this.playerSave.rotation = this.player.root.rotation.y;
      }
      this.scene.remove(this.player.root);
      gameplayEntityStore.destroy(this.player.runtime.entityId);
    }
    this.player = undefined;
    this.combat.clearEnemies();
    this.removeBeacon();
    this.state.screen = 'title';
    this.ui.setState(this.state);
    this.ui.render();
    document.body.classList.remove('in-game');
  }
}

const auditTier = new URLSearchParams(window.location.search).get('quality-audit');
if (auditTier === 'low' || auditTier === 'medium' || auditTier === 'high' || auditTier === 'ultra') settings.quality = auditTier;
const game = new Game();
if (auditTier !== null) {
  Object.assign(window, {
    qualityAuditRegions: () => REGIONS.map(({ id, center }) => ({ id, center })),
    qualityAuditView: (x: number, z: number, yaw: number, hour: number) => {
      if (!game.player || !game.playerSave) return;
      const position = game.player.root.position;
      position.set(x, game.groundAt(x, z), z);
      game.player.runtime.vy = 0;
      game.player.runtime.grounded = true;
      game.playerSave.hour = hour;
      game.rig.yaw = yaw;
      game.rig.snap(position);
    },
    qualityAudit: () => {
      const gl = game.renderer.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        ...auditVisibleMeshes(game.scene, game.camera),
        tier: settings.quality, fps: game.fps, calls: game.renderer.info.render.calls,
        triangles: game.renderer.info.render.triangles,
        ratio: game.renderer.getPixelRatio(),
        renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) as string,
      };
    },
  });
}
game.init().catch(err => {
  console.error(err);
  boot.style.display = 'grid';
  bootMsg.textContent = 'Error al iniciar: ' + (err?.message ?? err) +
    (err?.stack ? '\n' + String(err.stack).split('\n').slice(0, 4).join('\n') : '');
});

window.addEventListener('error', e => console.error('[runtime]', e.error ?? e.message));
window.addEventListener('unhandledrejection', e => console.error('[promise]', e.reason));
