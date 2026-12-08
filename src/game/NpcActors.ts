import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import type { NpcDef, EnemyDef } from '../data/types';
import { box, cyl, cone, sph, mergedMesh, transform, type Part } from '../world/Build';
import { getDetailTexture, makeTextTexture, surfaceDetail, toonGradient } from '../render/Materials';
import { npcEyeOpenness } from './NpcAppearance';
import { NpcBrain } from './NpcAI';
import type { Enemy } from './Enemy';
import { loadGLB, playAnimation, GLB_ASSETS } from '../loaders/GLBLoader';
import { raceAssetForNpc } from '../loaders/CreatureAssets';
import { hash } from '../core/MathUtils';
import { EntityComponent, gameplayEntityStore } from '../core/ECS';
import { npcRoutineWorldPoints } from './NpcLocation';
import { resolveNpcStep } from './NpcMovement';
import { createAmbientCitizen } from './CitizenRoster';
import { isSceneObjectVisible, type EnemyTargetCandidate } from './EnemyTargeting';

export interface NpcActor {
  entityId: number;
  def: NpcDef;
  group: THREE.Group;
  body: THREE.Group;
  label: THREE.Sprite;
  marker?: THREE.Sprite;
  phase: number;
  wanderTarget?: THREE.Vector3;
  timer: number;
  isVillager: boolean;
  brain: NpcBrain;
  intent: string;
  attackCooldown: number;
  health: number;
  maxHealth: number;
  downTimer: number;
  /** Animation mixer for GLB models. */
  mixer?: THREE.AnimationMixer;
  /** Current animation action. */
  currentAction?: THREE.AnimationAction;
  /** GLB animations. */
  glbAnimations?: THREE.AnimationClip[];
  /** GLB model reference. */
  glbModel?: THREE.Group;
  proceduralRaceDecor?: THREE.Object3D[];
  /** Combined procedural fallback mesh and shared in-flight GLB request. */
  proceduralMesh?: THREE.Mesh;
  articulatedBody: THREE.Group;
  head: THREE.Group;
  eyes: THREE.Mesh;
  glbEyes?: THREE.Object3D;
  blinkClock: number;
  blinkInterval: number;
  limbs: THREE.Mesh[];
  stepPhase: number;
  stride: number;
  glbLoad?: Promise<void>;
  /** Rutina ya expresada en coordenadas globales del mundo. */
  homePosition: THREE.Vector3;
  workPosition: THREE.Vector3;
  saluteArm?: THREE.Group;
  saluteTimer: number;
  saluteCooldown: number;
}

export interface NpcActorOptions {
  groundY: (x: number, z: number) => number;
  townOffset?: (townId: string) => [number, number];
  townAnchor?: (townId: string, anchor: 'gate' | 'castle' | 'bakery' | 'smith' | 'market0') => [number, number] | undefined;
  collides?: (x: number, z: number, radius: number) => boolean;
  villagersPerTown?: number;
}

export interface NpcActorSave {
  id: string;
  position: [number, number, number];
  rotation: number;
  intent: string;
  activity: string;
  health?: number;
  downTimer?: number;
}

/** Etiqueta flotante reutilizable para NPCs y enemigos. */
export class FloatingLabel {
  private static pool: FloatingLabel[] = [];
  private static labelTexture: THREE.CanvasTexture | null = null;
  public sprite: THREE.Sprite;
  public inUse = false;

  static getLabel(text: string, color: string, size: number, yOffset: number): FloatingLabel {
    let label = this.pool.find(l => !l.inUse);
    if (!label) {
      const material = new THREE.SpriteMaterial({
        map: this.getTexture(),
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      label = new FloatingLabel(new THREE.Sprite(material));
      this.pool.push(label);
    }
    label.inUse = true;
    label.update(text, color, size, yOffset);
    return label;
  }

  static release(label: FloatingLabel) {
    label.inUse = false;
    label.sprite.visible = false;
  }

  static releaseAll() {
    for (const l of this.pool) { l.inUse = false; l.sprite.visible = false; }
  }

  private static getTexture(): THREE.CanvasTexture {
    if (!this.labelTexture) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      this.labelTexture = new THREE.CanvasTexture(canvas);
      this.labelTexture.needsUpdate = true;
    }
    return this.labelTexture;
  }

  constructor(sprite: THREE.Sprite) {
    this.sprite = sprite;
    this.sprite.renderOrder = 20;
    this.sprite.visible = false;
  }

  update(text: string, color: string, size: number, yOffset: number) {
    const texture = FloatingLabel.getTexture();
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `bold ${size}px 'Noto Sans', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillText(text, canvas.width / 2 + 1, canvas.height / 2 + 1);
    // Texto
    ctx.fillStyle = color;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    texture.needsUpdate = true;
    this.sprite.scale.set(size * 0.08, size * 0.02, 1);
    this.sprite.position.y = yOffset;
    this.sprite.visible = true;
  }
}

/**
 * NPC visibles en el mundo 3D. Cada actor es un único mesh fusionado
 * (1 draw call) más una etiqueta opcional, para no castigar el rendimiento
 * en Android. Los aldeanos son figuras de relleno con nombres genéricos.
 */
export class NpcActors {
  readonly group = new THREE.Group();
  readonly partyGroup = new THREE.Group();
  readonly actors = new Map<string, NpcActor>();
  private opts: NpcActorOptions;
  private labels: THREE.Sprite[] = [];
  private enemyLabels = new Map<string, FloatingLabel>();
  private companionIds: string[] = [];
  private dungeonMode = false;
  private partyVisible = true;
  private companionReturnPositions = new Map<string, THREE.Vector3>();
  private readonly combatTargetCache = new Map<string, EnemyTargetCandidate & { receiveDamage(amount: number, element: string): void }>();
  private readonly combatTargetBuffer: (EnemyTargetCandidate & { receiveDamage(amount: number, element: string): void })[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, defs: readonly NpcDef[], opts: NpcActorOptions) {
    this.scene = scene;
    this.opts = opts;
    scene.add(this.group);
    this.partyGroup.name = 'companion-party';
    scene.add(this.partyGroup);
    for (const def of defs) this.spawn(def);
  }

  setParty(ids: readonly string[]) {
    this.companionIds = ids.filter((id, index) => ids.indexOf(id) === index && this.actors.get(id)?.def.companion).slice(0, 3);
    for (const actor of this.actors.values()) {
      const parent = this.companionIds.includes(actor.def.id) ? this.partyGroup : this.group;
      if (actor.group.parent !== parent) parent.add(actor.group);
    }
    this.partyGroup.visible = this.partyVisible;
  }

  isCompanion(id: string) { return this.companionIds.includes(id); }

  setPartyVisible(visible: boolean) {
    this.partyVisible = visible;
    this.partyGroup.visible = visible;
  }

  setDungeonMode(active: boolean, playerPosition: THREE.Vector3, playerRotation = 0) {
    if (active === this.dungeonMode) return;
    this.dungeonMode = active;
    if (active) {
      this.companionIds.forEach((id, index) => {
        const actor = this.actors.get(id);
        if (!actor) return;
        if (!this.companionReturnPositions.has(id)) this.companionReturnPositions.set(id, actor.group.position.clone());
        this.setFormationPosition(actor, playerPosition, playerRotation, index);
      });
      this.setPartyVisible(true);
    } else {
      for (const [id, position] of this.companionReturnPositions) {
        const actor = this.actors.get(id);
        if (actor) actor.group.position.copy(position);
      }
      this.companionReturnPositions.clear();
    }
  }

  serializeCompanionReturns() {
    return [...this.companionReturnPositions].map(([id, position]) => ({
      id, position: [position.x, position.y, position.z] as [number, number, number],
    }));
  }

  restoreCompanionReturns(entries: readonly { id: string; position: [number, number, number] }[] = []) {
    this.companionReturnPositions.clear();
    for (const entry of entries) {
      if (this.companionIds.includes(entry.id) && entry.position.length === 3 && entry.position.every(Number.isFinite)) {
        this.companionReturnPositions.set(entry.id, new THREE.Vector3(...entry.position));
      }
    }
  }

  private setFormationPosition(actor: NpcActor, player: THREE.Vector3, rotation: number, slot: number) {
    const side = slot === 0 ? -1 : slot === 1 ? 1 : 0;
    const back = slot === 2 ? 2.5 : 2.0;
    const x = Math.sin(rotation), z = Math.cos(rotation);
    const tx = player.x - x * back + z * side * 1.1;
    const tz = player.z - z * back - x * side * 1.1;
    actor.group.position.set(tx, this.dungeonMode ? 0 : this.opts.groundY(tx, tz), tz);
  }

  serializeActors(): NpcActorSave[] {
    return [...this.actors.values()].map(actor => ({
      id: actor.def.id,
      position: [actor.group.position.x, actor.group.position.y, actor.group.position.z],
      rotation: actor.body.rotation.y,
      intent: actor.intent,
      activity: actor.brain.decision.intent,
      health: actor.health,
      downTimer: actor.downTimer,
    }));
  }

  restoreActors(saves: readonly NpcActorSave[] = []): void {
    for (const saved of saves) {
      if (!saved || typeof saved.id !== 'string' || !Array.isArray(saved.position) || saved.position.length !== 3) continue;
      const actor = this.actors.get(saved.id);
      if (!actor || saved.position.length !== 3 || !saved.position.every(Number.isFinite)) continue;
      actor.group.position.set(...saved.position);
      actor.body.rotation.y = Number.isFinite(saved.rotation) ? saved.rotation : 0;
      actor.intent = saved.intent || actor.intent;
      actor.health = Number.isFinite(saved.health) ? Math.max(0, Math.min(actor.maxHealth, saved.health!)) : actor.maxHealth;
      actor.downTimer = Number.isFinite(saved.downTimer) ? Math.max(0, saved.downTimer!) : 0;
      actor.group.visible = actor.health > 0;
      gameplayEntityStore.health[actor.entityId] = actor.health;
      gameplayEntityStore.setAIState(actor.entityId, saved.activity || 'idle');
      gameplayEntityStore.x[actor.entityId] = saved.position[0];
      gameplayEntityStore.y[actor.entityId] = saved.position[1];
      gameplayEntityStore.z[actor.entityId] = saved.position[2];
    }
  }

  /** Clona un NPC con su apariencia actual, incluido el modelo de guardia si ya cargó. */
  cloneForInterior(id: string): THREE.Group | undefined {
    const actor = this.actors.get(id);
    if (!actor) return undefined;
    const display = new THREE.Group();
    const body = actor.articulatedBody.clone(true);
    body.scale.copy(actor.body.scale);
    body.visible = true;
    display.add(body);
    display.position.set(0, 0, -3.15);
    display.rotation.y = 0;
    display.visible = true;
    return display;
  }

  async spawnWithGLB(def: NpcDef, townOffset?: [number, number]): Promise<NpcActor> {
    const actor = this.spawn(def, townOffset);
    if (def.role === 'guard') await this.attachGuardModel(actor);
    else if (raceAssetForNpc(def)) await this.attachRaceModel(actor);
    return actor;
  }

  private attachRaceModel(actor: NpcActor): Promise<void> {
    const asset = raceAssetForNpc(actor.def);
    if (!asset || actor.glbModel) return Promise.resolve();
    if (actor.glbLoad) return actor.glbLoad;
    actor.glbLoad = (async () => {
      try {
        const glb = await loadGLB(asset);
        if (this.actors.get(actor.def.id) !== actor) return;
        actor.glbModel = glb.scene;
        actor.glbModel.visible = false;
        this.attachNpcModel(actor, glb.scene);
        actor.mixer = glb.mixer ?? undefined;
        actor.glbAnimations = glb.animations;
        actor.currentAction = playAnimation(glb.mixer, glb.animations, 'Idle', THREE.LoopRepeat, 0) ?? undefined;
      } catch (error) {
        console.warn(`No se pudo cargar el modelo de raza ${actor.def.id}; se conserva el procedural.`, error);
      } finally {
        actor.glbLoad = undefined;
      }
    })();
    return actor.glbLoad;
  }

  private attachGuardModel(actor: NpcActor): Promise<void> {
    if (actor.glbModel) return Promise.resolve();
    if (actor.glbLoad) return actor.glbLoad;
    actor.glbLoad = (async () => {
      try {
        const glb = await loadGLB(GLB_ASSETS.guildGuard);
        if (this.actors.get(actor.def.id) !== actor) return;
        actor.glbModel = glb.scene;
        actor.glbModel.visible = false;
        this.attachNpcModel(actor, glb.scene);
        actor.mixer = glb.mixer ?? undefined;
        actor.glbAnimations = glb.animations;
        actor.currentAction = playAnimation(glb.mixer, glb.animations, 'Idle', THREE.LoopRepeat, 0) ?? undefined;
      } catch (error) {
        console.warn(`No se pudo cargar el modelo de guardia ${actor.def.id}; se conserva el procedural.`, error);
      } finally {
        actor.glbLoad = undefined;
      }
    })();
    return actor.glbLoad;
  }

  private attachNpcModel(actor: NpcActor, model: THREE.Group) {
    const bounds = new THREE.Box3().setFromObject(model);
    const modelHeight = bounds.max.y - bounds.min.y;
    if (Number.isFinite(modelHeight) && modelHeight > 0.1) {
      const correction = (actor.def.role === 'guard' ? 1.98 : 1.93) / modelHeight;
      model.scale.multiplyScalar(correction);
      model.position.y -= bounds.min.y * correction;
    }
    actor.glbEyes = model.getObjectByName('head_EYE_WHITE_LOD0');
    actor.body.add(model);
  }

  spawn(def: NpcDef, townOffset?: [number, number]) {
    const [ox, oz] = townOffset ?? this.opts.townOffset?.(def.town) ?? [0, 0];
    const points = npcRoutineWorldPoints(def, [ox, oz], this.opts.townAnchor?.(def.town, 'castle'));
    const bakery = def.id === 'ines_panadera' ? this.opts.townAnchor?.(def.town, 'bakery') : undefined;
    const post = def.dialogue === 'aldoria_local_smith' ? 'smith'
      : def.dialogue === 'aldoria_local_merchant' ? 'market0' : undefined;
    const workAnchor = post && this.opts.townAnchor?.(def.town, post);
    if (workAnchor) points.work = [workAnchor[0] + ox, workAnchor[1] + oz];
    const schedule = bakery ? def.schedule.map(entry => entry.place === 'market' ? { ...entry, pos: bakery } : entry) : def.schedule;
    if (bakery) points.work = [bakery[0] + ox, bakery[1] + oz];
    const x = points.work[0];
    const z = points.work[1];
    const y = this.opts.groundY(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.userData.entityType = 'npc';
    group.userData.npcId = def.id;

    const body = new THREE.Group();
    const skin = new THREE.Color(def.appearance.skin).getHex();
    const hair = new THREE.Color(def.appearance.hairColor).getHex();
    const outfit = new THREE.Color(def.appearance.outfitColor).getHex();
    const isDwarf = def.race === 'enano';
    const isElf = def.race === 'elfo';
    const isDemon = def.race === 'demonio';
    const isBeastkin = def.race === 'semihumano';
    const age = def.age;
    const raceScale = isDwarf ? 0.84 : isElf || isBeastkin ? 1.04 : isDemon ? 1.08 : 1;
    const minimumHeight = age < 14 ? 0.76 : age < 18 ? 0.89 : 0.93;
    const height = THREE.MathUtils.clamp(def.appearance.height, minimumHeight, 1.14);
    const variation = (hash(def.id) % 7 - 3) * 0.012;
    const scale = raceScale * (Math.min(age < 14 ? 0.81 : age < 18 ? 0.95 : 1.14, height) + variation);

    const parts: Part[] = [];
    const proceduralRaceDecor: THREE.Object3D[] = [];
    const guard = def.role === 'guard';
    const cloth = guard ? 0x536981 : outfit;
    const metal = 0xaebdca;
    const leather = 0x4b3428;
    const gold = 0xc08a4a;
    const royalBlue = 0x2a3a5a;
    const demonHorn = 0x2b1a3a;
    const demonWing = 0x3a1a2a;

    const tunic = [[0.31, 0.63], [0.33, 0.67], [0.29, 0.76], [0.23, 0.91],
      [0.25, 1.13], [0.288, 1.34], [0.268, 1.43], [0.118, 1.48], [0.096, 1.47]]
      .map(([radius, y]) => new THREE.Vector2(radius, y));
    parts.push({ geo: new THREE.LatheGeometry(tunic, 16).scale(1, 1, 0.72), color: cloth });
    parts.push({ geo: transform(new THREE.TorusGeometry(0.105, 0.017, 5, 16),
      0, 1.474, 0.007, Math.PI / 2), color: leather });
    parts.push(cyl(0.237, 0.25, 0.063, 14, 0, 0.879, 0, leather));
    parts.at(-1)!.geo.scale(1, 1, 0.77);
    const buckle = new THREE.TorusGeometry(0.046, 0.009, 4, 6).scale(1, 0.75, 0.43);
    parts.push({ geo: transform(buckle, 0, 0.88, 0.191, 0, 0, Math.PI / 6), color: gold });

    const limbParts: { x: number; y: number; parts: Part[] }[] = [];
    for (const side of [-1, 1]) {
      const hip = side * 0.13;
      const shoulder = side * 0.33;
      limbParts.push(
        { x: hip, y: 0.75, parts: [
          cyl(0.08, 0.095, 0.57, 8, hip, 0.45, 0, 0x30354a),
          { geo: transform(new THREE.SphereGeometry(1, 10, 7), hip, 0.11, 0.055,
            0, 0, 0, 0.087, 0.092, 0.143), color: leather },
          { geo: transform(new THREE.SphereGeometry(1, 10, 5), hip, 0.043, 0.057,
            0, 0, 0, 0.089, 0.029, 0.148), color: 0x2c221d },
        ] },
        { x: shoulder, y: 1.4, parts: [
          cyl(0.07, 0.09, 0.5, 8, shoulder, 1.16, 0, cloth),
          cyl(0.075, 0.069, 0.047, 9, shoulder, 0.93, 0, leather),
          { geo: transform(new THREE.SphereGeometry(1, 9, 7), shoulder, 0.868, 0.013,
            0, 0, -side * 0.13, 0.047, 0.071, 0.036), color: skin },
        ] },
      );
      // Hombreras para guardias y nobles
      if (guard || def.role === 'noble' || def.role === 'guildmaster') {
        parts.push(sph(0.12, side * 0.29, 1.42, 0, guard ? metal : gold, 10));
      } else {
        parts.push(sph(0.105, side * 0.29, 1.42, 0, cloth, 10));
      }
    }
    
    const headParts: Part[] = [
      { geo: transform(new THREE.SphereGeometry(1, 16, 12), 0, 1.665, 0, 0, 0, 0, 0.163, 0.218, 0.153), color: skin },
      { geo: transform(new THREE.SphereGeometry(1, 14, 10), 0, 1.765, -0.04, 0, 0, 0, 0.17, 0.142, 0.165), color: hair },
      sph(0.023, 0, 1.634, 0.155, skin, 10),
      box(0.058, 0.009, 0.012, 0, 1.577, 0.144, 0, 0x8a4b4b),
    ];
    const hairstyle = def.appearance.hairStyle % 3;
    if (hairstyle === 1) {
      headParts.push(sph(0.069, -0.086, 1.752, 0.092, hair, 10));
    } else if (hairstyle === 2) {
      headParts.push(sph(0.084, 0.02, 1.72, -0.164, hair, 10));
    }
    const eyeParts: Part[] = [];
    const eyeHeight = 1.693;
    const irisColor = new THREE.Color(def.appearance.eyeColor).getHex();
    for (const side of [-1, 1]) {
      const x = side * 0.065;
      eyeParts.push(
        { geo: transform(new THREE.SphereGeometry(1, 10, 8), x, eyeHeight, 0.136, 0, 0, 0, 0.029, 0.012, 0.014), color: 0xdfd5c5 },
        sph(0.010, x, eyeHeight, 0.153, irisColor, 8),
        sph(0.005, x, eyeHeight, 0.160, 0x141324, 8),
      );
      headParts.push(box(0.059, 0.012, 0.014, x, 1.727, 0.145, side * -0.09, hair));
      if (isElf || isBeastkin) {
        const ear = cone(0.062, isElf ? 0.24 : 0.2, 7, 0, 0, 0, skin);
        transform(ear.geo, side * 0.17, 1.717, -0.016, 0, 0, -side * 1.06);
        headParts.push(ear);
      } else {
        const ear = sph(0.04, side * 0.156, 1.66, -0.01, skin, 8);
        headParts.push(ear);
      }
      if (isDemon) {
        const horn = cone(0.07, 0.42, 7, 0, 0, 0, demonHorn);
        transform(horn.geo, side * 0.134, 1.89, -0.035, -0.12, 0, side * -0.38);
        headParts.push(horn);
      }
    }
    if (isDwarf && age >= 14) {
      headParts.push(sph(0.112, 0, 1.54, 0.126, hair, 10));
      headParts.push(sph(0.071, 0, 1.43, 0.143, hair, 8));
    }

    if (isDemon) {
      // Alas
      for (const side of [-1, 1]) {
        const wing = new THREE.Group();
        wing.name = 'ProceduralDemonWing';
        wing.position.set(side * 0.34, 1.2, -0.22);
        const wingGeo = new THREE.BufferGeometry();
        wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
          0, 0, 0,
          side * 0.92, 0.25, 0,
          side * 0.68, -0.88, 0,
          0, -0.22, 0,
        ], 3));
        wingGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 0.75, 0.7, 0, 0, 0.25], 2));
        wingGeo.setIndex([0, 1, 2, 0, 2, 3]);
        wingGeo.computeVertexNormals();
        wing.add(new THREE.Mesh(wingGeo, finishSurface(new THREE.MeshStandardMaterial({ color: demonWing, side: THREE.DoubleSide }), 'leather')));
        body.add(wing);
        proceduralRaceDecor.push(wing);
      }
    }

    // Variantes por rol
    if (guard) {
      parts.push(box(0.43, 0.39, 0.075, 0, 1.2, 0.25, 0, metal));
      parts.push(box(0.055, 0.39, 0.02, 0, 1.2, 0.295, 0, 0xd8b46a));
      headParts.push(sph(0.19, 0, 1.8, -0.045, metal, 12));
      headParts.push(box(0.36, 0.04, 0.08, 0, 1.749, 0.107, 0, metal));
      headParts.push(cone(0.065, 0.27, 7, 0, 2.02, -0.04, 0xa93445));
      parts.push(cyl(0.025, 0.03, 2.05, 7, 0.43, 1.22, 0.04, 0x6a4a2a));
      parts.push(cone(0.075, 0.27, 7, 0.43, 2.37, 0.04, metal));
      parts.push(box(0.38, 0.54, 0.08, -0.43, 1.08, 0.12, 0, 0x596f89));
      parts.push(box(0.28, 0.42, 0.025, -0.43, 1.08, 0.175, 0, 0xd8b46a));
    } else if (def.role === 'blacksmith' || def.role === 'alchemist') {
      parts.push(box(0.34, 0.47, 0.035, 0, 1.08, 0.275, 0, 0x6a4938));
      if (def.role === 'blacksmith') {
        limbParts[3].parts.push(
          box(0.042, 0.28, 0.047, 0.33, 0.84, 0.075, 0, leather),
          box(0.19, 0.09, 0.105, 0.33, 0.72, 0.075, 0, metal),
        );
      }
    } else if (def.profession === 'cook') {
      parts.push(box(0.37, 0.50, 0.036, 0, 1.07, 0.283, 0, 0xd1c4a4));
      headParts.push(cyl(0.16, 0.18, 0.07, 10, 0, 1.9, 0, 0xdcd3bc));
      limbParts[3].parts.push(sph(0.087, 0.34, 0.88, 0.093, 0xbf7e35, 8));
    } else if (def.role === 'merchant' || def.role === 'noble') {
      parts.push(box(0.34, 0.26, 0.2, 0.36, 0.78, 0.1, 0.2, 0x7a5a3a));
      parts.push(cyl(0.27, 0.27, 0.045, 12, 0, 1.43, 0, 0xd8b46a));
      if (def.role === 'noble') {
        parts.push(box(0.55, 0.06, 1.1, 0, 0.5, -0.2, royalBlue));
      }
    } else if (def.role === 'priest' || def.role === 'guildmaster') {
      parts.push(cyl(0.3, 0.36, 0.88, 12, 0, 1.08, 0, def.role === 'priest' ? 0xe8ddc0 : 0x8a2a3a));
      parts.push(box(0.06, 0.64, 0.025, 0, 1.2, 0.31, 0, 0xd8b46a));
    } else if (def.role === 'mage') {
      parts.push(cyl(0.035, 0.045, 1.55, 8, 0.38, 1.16, 0.05, 0x6a4a2a));
      parts.push(sph(0.11, 0.38, 1.98, 0.05, 0x9fe8ff, 12));
    } else if (def.role === 'king' || def.role === 'trainer') {
      parts.push(cyl(0.3, 0.36, 0.88, 12, 0, 1.08, 0, royalBlue));
      parts.push(box(0.55, 0.06, 1.3, 0, 0.5, -0.2, royalBlue));
      headParts.push(cone(0.04, 0.15, 5, 0, 1.95, 0, gold));
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const spike = cone(0.03, 0.14, 4, 0, 0, 0, gold);
        transform(spike.geo, Math.cos(angle) * 0.142, 1.94, Math.sin(angle) * 0.142, -0.2, 0, 0);
        headParts.push(spike);
      }
    }

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true, map: surfaceDetail(), roughness: 0.88,
      normalMap: getDetailTexture('fabric'), normalScale: new THREE.Vector2(0.14, 0.14),
    });
    const faceMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.77,
      normalMap: getDetailTexture('skin'), normalScale: new THREE.Vector2(0.1, 0.1),
    });
    finishSurface(material, 'fabric');
    finishSurface(faceMaterial, 'skin');
    const farParts = [...parts, ...headParts, ...eyeParts, ...limbParts.flatMap(limb => limb.parts)];
    const mesh = mergedMesh(farParts.map(part => ({ ...part, geo: part.geo.clone() })), material);
    body.add(mesh);
    const articulatedBody = new THREE.Group();
    articulatedBody.visible = false;
    articulatedBody.add(mergedMesh(parts, material));
    const head = new THREE.Group();
    head.name = 'npc-head';
    head.position.y = 1.51;
    const face = mergedMesh(headParts, faceMaterial);
    face.geometry.translate(0, -head.position.y, 0);
    const eyes = mergedMesh(eyeParts, faceMaterial);
    eyes.name = 'npc-eyes';
    eyes.geometry.translate(0, -eyeHeight, 0);
    eyes.position.y = eyeHeight - head.position.y;
    eyes.castShadow = false;
    head.add(face, eyes);
    articulatedBody.add(head);
    const limbs = limbParts.map((limb, index) => {
      const mesh = mergedMesh(limb.parts, material);
      mesh.name = 'npc-limb-' + index;
      mesh.geometry.translate(-limb.x, -limb.y, 0);
      mesh.position.set(limb.x, limb.y, 0);
      mesh.castShadow = false;
      articulatedBody.add(mesh);
      return mesh;
    });
    body.add(articulatedBody);
    let saluteArm: THREE.Group | undefined;
    if (guard) {
      saluteArm = new THREE.Group();
      saluteArm.position.set(0.33, 1.16, 0.02);
      const vambrace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), finishSurface(new THREE.MeshStandardMaterial({ color: metal, metalness: 0.6, roughness: 0.52 }), 'metal'));
      vambrace.position.y = -0.2;
      vambrace.castShadow = true;
      saluteArm.add(vambrace);
      saluteArm.visible = false;
      body.add(saluteArm);
    }
    const buildScale = def.appearance.build;
    body.scale.set(scale * buildScale, scale, scale * buildScale);
    group.add(body);

    const label = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeTextTexture(def.name, '#ffe9c2', 30), transparent: true, depthTest: false, opacity: 0.95,
    }));
    label.scale.set(3.4, 0.85, 1);
    label.position.y = 2.35 * scale;
    label.renderOrder = 18;
    group.add(label);
    this.labels.push(label);

    const entityId = gameplayEntityStore.create(
      EntityComponent.Transform | EntityComponent.Velocity | EntityComponent.Health |
      EntityComponent.Faction | EntityComponent.AIState | EntityComponent.Renderable |
      EntityComponent.Collider | EntityComponent.Interactable | EntityComponent.Inventory | EntityComponent.Schedule,
    );
    gameplayEntityStore.x[entityId] = x;
    gameplayEntityStore.y[entityId] = y;
    gameplayEntityStore.z[entityId] = z;
    const actorMaxHealth = 90 + (def.level ?? 1) * 8;
    gameplayEntityStore.health[entityId] = actorMaxHealth;
    gameplayEntityStore.maxHealth[entityId] = actorMaxHealth;
    gameplayEntityStore.faction[entityId] = def.role === 'guard' ? 1 : def.race === 'demonio' ? 2 : 0;
    gameplayEntityStore.colliderRadius[entityId] = 0.45 * scale;
    gameplayEntityStore.setAIState(entityId, def.role === 'guard' ? 'patrol' : 'work');
    const actor: NpcActor = {
      entityId, def, group, body, label, proceduralMesh: mesh, proceduralRaceDecor, phase: Math.random() * 6.28, timer: 0, isVillager: false,
      brain: new NpcBrain(def.role, def.id.startsWith('guardia_real_') ? [] : schedule, [ox, oz], def.profession), intent: 'Trabajando', attackCooldown: 0,
      health: actorMaxHealth, maxHealth: actorMaxHealth, downTimer: 0,
      homePosition: new THREE.Vector3(points.home[0], y, points.home[1]),
      workPosition: new THREE.Vector3(points.work[0], y, points.work[1]),
      articulatedBody, head, eyes, limbs, blinkClock: 0, blinkInterval: 2.6 + (hash(def.id) % 220) / 100, stepPhase: 0, stride: 0, saluteArm, saluteTimer: 0, saluteCooldown: Math.random() * 5,
    };
    this.group.add(group);
    this.actors.set(def.id, actor);
    return actor;
  }

  /** Spawnea un enemigo con etiqueta flotante (nombre, nivel, jefe). */
  spawnEnemy(def: EnemyDef, position: THREE.Vector3): THREE.Group {
    const group = new THREE.Group();
    group.position.copy(position);
    group.userData.entityType = 'enemy';
    group.userData.enemyId = def.id;

    const isBoss = def.behaviour === 'boss';
    const labelText = `${isBoss ? '👑 JEFE ' : ''}${def.name}  Nv.${def.level}`;
    const labelColor = isBoss ? '#ffd44a' : def.element === 'dark' ? '#d8a8ff' : def.element === 'fire' ? '#ff6a2a' : '#ffe9c2';
    const label = FloatingLabel.getLabel(labelText, labelColor, isBoss ? 42 : 32, isBoss ? 3.5 : 2.5);
    group.add(label.sprite);
    this.enemyLabels.set(def.id, label);

    return group;
  }

  /** Libera etiqueta flotante de enemigo. */
  releaseEnemyLabel(enemyId: string) {
    const label = this.enemyLabels.get(enemyId);
    if (label) { FloatingLabel.release(label); this.enemyLabels.delete(enemyId); }
  }

  /** Residents with distinct names, local roles and working daily routines. */
  spawnVillagers(townId: string, points: THREE.Vector3[], count = 4) {
    const [ox, oz] = this.opts.townOffset?.(townId) ?? [0, 0];
    for (let i = 0; i < count && i < points.length; i++) {
      const p = points[i];
      const def = createAmbientCitizen(townId, i, [p.x, p.z]);
      const actor = this.spawn(def, [ox, oz]);
      actor.isVillager = true;
      actor.group.position.set(p.x + ox, this.opts.groundY(p.x + ox, p.z + oz), p.z + oz);
      actor.homePosition.set(p.x + ox, actor.group.position.y, p.z + oz);
      actor.workPosition.copy(actor.homePosition);
      actor.wanderTarget = new THREE.Vector3(p.x + ox, actor.group.position.y, p.z + oz);
      actor.timer = Math.random() * 3;
      actor.label.visible = false;
    }
  }

  /** Marca visual (!) sobre los NPC que tienen misiones disponibles. */
  setQuestMarkers(map: Map<string, boolean>) {
    for (const actor of this.actors.values()) {
      const has = map.get(actor.def.id) ?? false;
      if (has && !actor.marker) {
        const marker = new THREE.Sprite(new THREE.SpriteMaterial({
          map: makeTextTexture('!', '#ffe36b', 44), transparent: true, depthTest: false,
        }));
        marker.scale.set(0.9, 0.9, 1);
        marker.position.y = 3.1;
        marker.renderOrder = 19;
        actor.group.add(marker);
        actor.marker = marker;
      }
      if (actor.marker) actor.marker.visible = !!map.get(actor.def.id);
    }
  }

  nearest(x: number, z: number, maxDistance = 3.4): NpcActor | undefined {
    let best: NpcActor | undefined;
    let bd = maxDistance * maxDistance;
    for (const actor of this.actors.values()) {
      if (actor.isVillager || !isSceneObjectVisible(actor.group)) continue;
      const dx = actor.group.position.x - x;
      const dz = actor.group.position.z - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = actor; }
    }
    return best;
  }

  update(dt: number, playerPos: THREE.Vector3, enemies: readonly Enemy[] = [], hour = 12, playerHpRatio = 1, day = 1, playerRot = 0) {
    for (const actor of this.actors.values()) {
      if (actor.health <= 0) {
        actor.downTimer = Math.max(0, actor.downTimer - dt);
        if (actor.downTimer <= 0) {
          actor.health = Math.ceil(actor.maxHealth * 0.6);
          actor.group.visible = true;
          actor.intent = 'Recuperándose';
          gameplayEntityStore.health[actor.entityId] = actor.health;
          gameplayEntityStore.setAIState(actor.entityId, 'rest');
        }
        continue;
      }
      actor.phase += dt * 1.6;
      actor.attackCooldown = Math.max(0, actor.attackCooldown - dt);
      actor.saluteCooldown = Math.max(0, actor.saluteCooldown - dt);
      if (actor.saluteArm) {
        const visitor = this.nearestVisitor(actor, playerPos, 4.2);
        if (visitor && actor.saluteCooldown <= 0 && actor.saluteTimer <= 0) {
          actor.saluteTimer = 1.35;
          actor.saluteCooldown = 9 + (actor.phase % 5);
          actor.body.rotation.y = Math.atan2(visitor.x - actor.group.position.x, visitor.z - actor.group.position.z);
        }
        actor.saluteTimer = Math.max(0, actor.saluteTimer - dt);
        actor.saluteArm.visible = actor.saluteTimer > 0;
        const saluteProgress = actor.saluteTimer > 0 ? Math.min(1, (1.35 - actor.saluteTimer) * 5, actor.saluteTimer * 5) : 0;
        actor.saluteArm.rotation.z = -2.35 * saluteProgress;
      }
      
      const dx = playerPos.x - actor.group.position.x;
      const dz = playerPos.z - actor.group.position.z;
      const oldX = actor.group.position.x;
      const oldY = actor.group.position.y;
      const oldZ = actor.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 36 && !actor.glbModel && !actor.glbLoad) {
        if (actor.def.role === 'guard') void this.attachGuardModel(actor);
        else if (raceAssetForNpc(actor.def)) void this.attachRaceModel(actor);
      }
      const atBench = actor.brain.decision.intent === 'work'
        && (actor.def.role === 'blacksmith' || actor.def.profession === 'cook')
        && Math.hypot(actor.brain.decision.target.x - oldX, actor.brain.decision.target.z - oldZ) < 0.65;
      const showGlb = !!actor.glbModel && dist < 36 && !(atBench && dist < 21);
      const showLimbs = !showGlb && dist < 21;
      if (actor.glbModel) actor.glbModel.visible = showGlb;
      if (showLimbs || showGlb && actor.glbEyes) {
        actor.blinkClock = (actor.blinkClock + dt) % actor.blinkInterval;
        const openness = npcEyeOpenness(actor.blinkClock, actor.blinkInterval);
        actor.eyes.scale.y = 0.08 + openness * 0.92;
        if (actor.glbEyes) actor.glbEyes.visible = openness > 0.23;
      }
      if (actor.proceduralMesh) actor.proceduralMesh.visible = !showGlb && !showLimbs;
      actor.articulatedBody.visible = showLimbs;
      actor.proceduralRaceDecor?.forEach(decor => { decor.visible = !showGlb; });
      if (actor.saluteArm && showGlb) actor.saluteArm.visible = false;
      const isCompanion = this.companionIds.includes(actor.def.id);
      const followCompanion = isCompanion && this.partyVisible;
      actor.group.visible = dist < 280 || followCompanion;
      if (dist >= 280 && !followCompanion) { this.syncActor(actor); continue; }
      actor.body.position.y = Math.sin(actor.phase) * 0.008;
      const visible = dist < 26 && !actor.isVillager;
      if (actor.label.visible !== visible) actor.label.visible = visible;
      if (actor.marker) actor.marker.position.y = 3.1 + Math.sin(actor.phase * 2) * 0.08;

      let threat: THREE.Vector3 | undefined;
      let threatDistance = Infinity;
      if (dist < 100) {
        for (const enemy of enemies) {
          if (enemy.runtime.hp <= 0) continue;
          const d = actor.group.position.distanceTo(enemy.runtime.group.position);
          if (d < threatDistance) { threatDistance = d; threat = enemy.runtime.group.position; }
        }
      }
      const decision = actor.brain.update(dt, {
        id: actor.def.id, role: actor.def.role, hour,
        position: actor.group.position,
        home: actor.homePosition,
        work: actor.workPosition,
        player: playerPos, playerHpRatio, threat, threatDistance, day,
      });
      if (followCompanion && decision.intent !== 'defend') {
        const slot = this.companionIds.indexOf(actor.def.id);
        const side = slot === 0 ? -1 : slot === 1 ? 1 : 0;
        const back = slot === 2 ? 2.5 : 2.0;
        const fx = Math.sin(playerRot), fz = Math.cos(playerRot);
        decision.target.set(playerPos.x - fx * back + fz * side * 1.1, 0, playerPos.z - fz * back - fx * side * 1.1);
        decision.speed = 3.2;
        decision.intent = 'mission';
        decision.label = 'Acompañando al grupo';
        if (this.dungeonMode) decision.target.y = 0;
        else decision.target.y = this.opts.groundY(decision.target.x, decision.target.z);
      }
      actor.intent = decision.label;
      gameplayEntityStore.setAIState(actor.entityId, decision.intent);
      
      if (dist < 150) {
        const tx = decision.target.x - actor.group.position.x;
        const tz = decision.target.z - actor.group.position.z;
        const td = Math.hypot(tx, tz);
        if (td > 0.5) {
          const step = Math.min(td, decision.speed * dt);
          const [nextX, nextZ] = this.opts.collides
            ? resolveNpcStep(actor.group.position.x, actor.group.position.z, decision.target.x, decision.target.z, step, actor.def.id.length % 2 ? 1 : -1, this.opts.collides)
            : [actor.group.position.x + tx / td * step, actor.group.position.z + tz / td * step];
          actor.group.position.x = nextX;
          actor.group.position.z = nextZ;
          actor.group.position.y = this.dungeonMode ? 0 : this.opts.groundY(actor.group.position.x, actor.group.position.z);
          const moveX = nextX - oldX, moveZ = nextZ - oldZ;
          if (Math.hypot(moveX, moveZ) > 1e-4 && actor.saluteTimer <= 0) {
            const target = Math.atan2(moveX, moveZ);
            const delta = Math.atan2(Math.sin(target - actor.body.rotation.y), Math.cos(target - actor.body.rotation.y));
            actor.body.rotation.y += delta * -Math.expm1(-dt * 12);
          }
        } else if (dist < 8 && dist > 0.1) actor.body.rotation.y = Math.atan2(dx, dz);
      }
      const inverseDt = dt > 0 ? 1 / dt : 0;
      const moved = Math.hypot(actor.group.position.x - oldX, actor.group.position.z - oldZ);
      const speed = moved * inverseDt;
      if (showGlb && actor.mixer && actor.glbAnimations?.length) {
        const name = speed > 3.2 ? 'Run' : speed > 0.12 ? 'Walk' : 'Idle';
        const clip = actor.glbAnimations.find(clip => clip.name === name)
          ?? actor.glbAnimations.find(clip => clip.name === (speed > 0.12 ? 'Walk' : 'Idle'))
          ?? actor.glbAnimations[0];
        if (actor.currentAction?.getClip() !== clip) {
          actor.currentAction?.fadeOut(0.16);
          const next = actor.mixer.clipAction(clip);
          actor.currentAction = next.reset().setEffectiveWeight(1).fadeIn(0.16).play();
        }
        actor.currentAction.setEffectiveTimeScale(speed > 0.12 && clip.name !== 'Idle'
          ? THREE.MathUtils.clamp(speed / (clip.name === 'Run' ? 3.5 : 1.7), 0.55, 1.65) : 1);
        actor.mixer.update(dt);
      } else if (showLimbs) {
        actor.stepPhase = (actor.stepPhase + moved * 4.5) % (2 * Math.PI);
        const targetStride = THREE.MathUtils.clamp(speed / 2.2, 0, 1);
        actor.stride = THREE.MathUtils.damp(actor.stride, targetStride, 12, dt);
        const step = Math.sin(actor.stepPhase) * actor.stride;
        actor.body.position.y += Math.abs(step) * 0.032;
        actor.head.rotation.x = Math.sin(actor.phase) * 0.018 - Math.abs(step) * 0.05;
        actor.head.rotation.y = Math.sin(actor.phase * 0.63) * 0.13 * (1 - actor.stride);
        actor.head.rotation.z = step * 0.045;
        actor.limbs[0].rotation.x = step * 0.52;
        actor.limbs[1].rotation.x = step * -0.34;
        actor.limbs[2].rotation.x = step * -0.52;
        actor.limbs[3].rotation.x = step * 0.34;
        if (atBench && speed < 0.12) {
          const motion = (Math.sin(actor.phase * 3.6) + 1) * 0.5;
          actor.limbs[1].rotation.x = -0.42 - motion * 0.46;
          actor.limbs[3].rotation.x = -0.48 - motion * (actor.def.role === 'blacksmith' ? 1.36 : 0.48);
        }
      }
      this.syncActor(
        actor,
        (actor.group.position.x - oldX) * inverseDt,
        (actor.group.position.y - oldY) * inverseDt,
        (actor.group.position.z - oldZ) * inverseDt,
      );
    }
  }

  combatTargets() {
    this.combatTargetBuffer.length = 0;
    for (const actor of this.actors.values()) {
      if (actor.health <= 0 || !isSceneObjectVisible(actor.group) ||
        !(actor.def.role === 'guard' || actor.def.role === 'adventurer' || this.companionIds.includes(actor.def.id))) continue;
      let target = this.combatTargetCache.get(actor.def.id);
      if (!target) {
        target = {
          id: actor.def.id,
          position: actor.group.position,
          alive: () => actor.health > 0 && isSceneObjectVisible(actor.group),
          receiveDamage: (amount: number) => {
            actor.health = Math.max(0, actor.health - Math.max(1, Math.floor(amount)));
            gameplayEntityStore.health[actor.entityId] = actor.health;
            if (actor.health <= 0) {
              actor.downTimer = 30;
              actor.group.visible = false;
              actor.intent = 'Herido; evacuado para recibir atención';
              gameplayEntityStore.setAIState(actor.entityId, 'down');
            }
          },
        };
        this.combatTargetCache.set(actor.def.id, target);
      }
      this.combatTargetBuffer.push(target);
    }
    return this.combatTargetBuffer;
  }

  private nearestVisitor(guard: NpcActor, player: THREE.Vector3, radius: number): THREE.Vector3 | undefined {
    if (!isSceneObjectVisible(guard.group)) return undefined;
    let nearest = Math.hypot(player.x - guard.group.position.x, player.z - guard.group.position.z) < radius ? player : undefined;
    let distance = nearest ? Math.hypot(nearest.x - guard.group.position.x, nearest.z - guard.group.position.z) : radius;
    for (const other of this.actors.values()) {
      if (other === guard || other.def.role === 'guard' || other.health <= 0 || !isSceneObjectVisible(other.group)) continue;
      const d = Math.hypot(other.group.position.x - guard.group.position.x, other.group.position.z - guard.group.position.z);
      if (d < distance) { distance = d; nearest = other.group.position; }
    }
    return nearest;
  }

  private syncActor(actor: NpcActor, vx = 0, vy = 0, vz = 0) {
    const id = actor.entityId;
    gameplayEntityStore.x[id] = actor.group.position.x;
    gameplayEntityStore.y[id] = actor.group.position.y;
    gameplayEntityStore.z[id] = actor.group.position.z;
    gameplayEntityStore.vx[id] = vx;
    gameplayEntityStore.vy[id] = vy;
    gameplayEntityStore.vz[id] = vz;
  }

  dispose() {
    for (const actor of this.actors.values()) gameplayEntityStore.destroy(actor.entityId);
    this.actors.clear();
    FloatingLabel.releaseAll();
    this.enemyLabels.clear();
    this.scene.remove(this.group, this.partyGroup);
    for (const root of [this.group, this.partyGroup]) root.traverse(object => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite)) return;
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose();
        material.dispose();
      }
    });
    this.group.clear();
    this.partyGroup.clear();
  }
}
