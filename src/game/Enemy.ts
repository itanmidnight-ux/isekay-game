import { finishSurface } from '../render/TextureGen';
import { enemyAppearance } from './EnemyAppearance';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyDef } from '../data/types';
import { getDetailTexture, glowSprite, toonGradient, surfaceDetail, makeTextTexture } from '../render/Materials';
import { clamp, lerp, smoothstep } from '../core/MathUtils';
import { disposeTintedGLBMaterials, loadGLB, playAnimation } from '../loaders/GLBLoader';
import type { GLBAssetConfig } from '../loaders/GLBLoader';
import { creatureAssetForEnemyId } from '../loaders/CreatureAssets';
import { EntityComponent, gameplayEntityStore } from '../core/ECS';
import { enemyAttackWindup, enemyTelegraphRadius } from '../systems/EnemyAttacks';

const TELEGRAPH_GEOMETRY = new THREE.RingGeometry(0.84, 1, 36);
const TELEGRAPH_MATERIAL = finishSurface(new THREE.MeshStandardMaterial({
  color: 0xff4b35, transparent: true, opacity: 0.28, side: THREE.DoubleSide,
  depthWrite: false, emissive: 0xff4b35, emissiveIntensity: 1.2,
}), 'stone');

function enemyVisualAsset(def: EnemyDef): GLBAssetConfig | undefined {
  const asset = creatureAssetForEnemyId(def.id);
  if (!asset) return undefined;
  const tintStrength = def.body === 'slime' ? 0.55 : def.body === 'elemental' ? 0.3 : 0.18;
  const tint = new THREE.Color(def.color).offsetHSL(enemyAppearance(def).colorShift, 0, 0);
  return { ...asset, tint, tintStrength };
}

export type EnemyState = 'idle' | 'chase' | 'windup' | 'attack' | 'hurt' | 'dead';

export interface EnemyRuntime {
  entityId: number;
  def: EnemyDef;
  group: THREE.Group;
  hp: number;
  maxHp: number;
  combatContributions?: { player: number; party: number; world: number };
  state: EnemyState;
  timer: number;
  velocity: THREE.Vector3;
  attackHit: boolean;
  attackLungeDistance: number;
  attackLungeApplied: number;
  phase: number;
  /** Current health-driven boss phase (zero-based). */
  bossPhase: number;
  home: THREE.Vector3;
  healthBar?: THREE.Group;
  /** Grupo raíz de la malla animada. */
  visual: THREE.Group;
  /** Torso/pivote principal del cuerpo. */
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  /** Duración de la anticipación y del golpe, calculadas al cambiar de estado. */
  windupDuration: number;
  attackDuration: number;
  /** La barra puede fijarse desde el sistema de combate. */
  targeted: boolean;
  exposedTimer: number;
  slowTimer: number;
  slowFactor: number;
  /** Animation mixer for GLB models. */
  mixer?: THREE.AnimationMixer;
  /** Current animation action. */
  currentAction?: THREE.AnimationAction;
  /** Whether using procedural or GLB animation. */
  useGLBAnimation: boolean;
  /** GLB animations. */
  glbAnimations?: THREE.AnimationClip[];
  /** GLB model reference. */
  glbModel?: THREE.Group;
}

type ColoredPart = {
  geometry: THREE.BufferGeometry;
  color: number;
  matrix: THREE.Matrix4;
};

type ExtraLimb = {
  pivot: THREE.Group;
  phase: number;
};

type EnemyRig = {
  visual: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyeParts: ColoredPart[];
  extraLegs: ExtraLimb[];
  wings: THREE.Group[];
  tail: THREE.Group[];
  orbiters: THREE.Group[];
};

function part(
  geometry: THREE.BufferGeometry,
  color: number,
  position: [number, number, number] = [0, 0, 0],
  rotation: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): ColoredPart {
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
    new THREE.Vector3(...scale),
  );
  return { geometry, color, matrix };
}

/** Fusiona los detalles estáticos de cada articulación en una sola malla. */
function mergeColored(parts: ColoredPart[]): THREE.BufferGeometry {
  const geometries = parts.map(({ geometry, color, matrix }) => {
    const mergedPart = geometry.clone();
    geometry.dispose();
    mergedPart.applyMatrix4(matrix);
    const count = mergedPart.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    mergedPart.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!mergedPart.getAttribute('uv')) mergedPart.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    if (!mergedPart.getAttribute('normal')) mergedPart.computeVertexNormals();
    return mergedPart;
  });
  const merged = mergeGeometries(geometries, false);
  geometries.forEach((geometry) => geometry.dispose());
  if (!merged) throw new Error('No se pudo fusionar la geometría del enemigo');
  merged.computeBoundingSphere();
  return merged;
}

function wingGeometry(width: number, height: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0,
    width, height * 0.25, 0,
    width * 0.68, -height, 0,
    0, -height * 0.22, 0,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 0.75, 0.7, 0, 0, 0.25], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

export class Enemy {
  readonly runtime: EnemyRuntime;
  private bodyMaterial: THREE.MeshStandardMaterial;
  private eyeMaterial: THREE.MeshStandardMaterial;
  private aura?: THREE.Sprite;
  private attackTelegraph?: THREE.Mesh;
  private bossPhase = 0;
  private extraLegs: ExtraLimb[] = [];
  private wings: THREE.Group[] = [];
  private tail: THREE.Group[] = [];
  private orbiters: THREE.Group[] = [];
  private hurtFlash = 0;
  private deathStarted = false;
  private baseScale = 1;
  private bodyBaseY = 0;
  private glbAnimations: THREE.AnimationClip[] = [];
  private glbLoadPending = false;

  /** Crea un Enemy con modelo GLB (Dire Wolf para bestias). */
  static async createWithGLB(def: EnemyDef, position: THREE.Vector3): Promise<Enemy> {
    const asset = enemyVisualAsset(def);
    if (!asset) return new Enemy(def, position);
    
    const glb = await loadGLB(asset);
    const enemy = new Enemy(def, position);
    enemy.setGLBModel(glb);
    return enemy;
  }

  async loadDetailedModel(isStillNearby?: () => boolean) {
    const asset = enemyVisualAsset(this.runtime.def);
    if (!asset || this.runtime.hp <= 0 || this.runtime.glbModel || this.glbLoadPending) return;
    const runtime = this.runtime;
    this.glbLoadPending = true;
    try {
      const glb = await loadGLB(asset);
      if (this.runtime !== runtime || !runtime.group.parent || runtime.hp <= 0 || (isStillNearby && !isStillNearby())) {
        disposeTintedGLBMaterials(glb.scene);
        return;
      }
      this.setGLBModel(glb);
    } catch (error) {
      console.warn(`No se pudo cargar el modelo del enemigo ${runtime.def.id}; se conserva el modelo procedural.`, error);
    } finally {
      this.glbLoadPending = false;
    }
  }

  releaseDetailedModel() {
    const runtime = this.runtime;
    if (!runtime.glbModel) return;
    runtime.mixer?.stopAllAction();
    disposeTintedGLBMaterials(runtime.glbModel);
    runtime.group.remove(runtime.glbModel);
    runtime.glbModel = undefined;
    runtime.mixer = undefined;
    runtime.glbAnimations = undefined;
    runtime.useGLBAnimation = false;
    runtime.currentAction = undefined;
    this.glbAnimations = [];
    runtime.visual.visible = true;
  }

  private setGLBModel(glb: { scene: THREE.Group; animations: THREE.AnimationClip[]; mixer: THREE.AnimationMixer | null }) {
    this.glbAnimations = glb.animations;
    if (glb.mixer) {
      this.runtime.mixer = glb.mixer;
      this.runtime.useGLBAnimation = true;
      this.runtime.glbAnimations = glb.animations;
      this.runtime.glbModel = glb.scene;
      this.runtime.currentAction = playAnimation(glb.mixer, glb.animations, 'Idle') ?? undefined;
    }
    // Hide procedural visual
    this.runtime.visual.visible = false;
    this.runtime.group.add(glb.scene);
    const { width, height, depth } = this.appearance;
    glb.scene.scale.multiplyScalar(this.runtime.def.scale);
    glb.scene.scale.multiply(new THREE.Vector3(width, height, depth));
    glb.scene.position.multiplyScalar(this.runtime.def.scale);
    this.syncDemonLordPhaseVisual();
  }

  private syncDemonLordPhaseVisual() {
    if (this.runtime.def.id !== 'senor_demonio' || !this.runtime.glbModel) return;
    const awakened = this.runtime.glbModel.getObjectByName('Phase2_Awakened');
    const ascended = this.runtime.glbModel.getObjectByName('Phase3_Ascended');
    if (awakened) awakened.visible = this.bossPhase >= 1;
    if (ascended) ascended.visible = this.bossPhase >= 2;
  }

  constructor(def: EnemyDef, position: THREE.Vector3) {
    this.appearance = enemyAppearance(def);
    const group = new THREE.Group();
    group.position.copy(position);
    group.userData.entityType = 'enemy';
    group.userData.enemyId = def.id;
    const telegraphRadius = enemyTelegraphRadius(def);
    if (telegraphRadius > 0) {
      this.attackTelegraph = new THREE.Mesh(TELEGRAPH_GEOMETRY, TELEGRAPH_MATERIAL);
      this.attackTelegraph.rotation.x = -Math.PI / 2;
      this.attackTelegraph.position.y = 0.045;
      this.attackTelegraph.scale.setScalar(telegraphRadius);
      this.attackTelegraph.renderOrder = 3;
      this.attackTelegraph.visible = false;
      group.add(this.attackTelegraph);
    }

    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: surfaceDetail(),
      normalMap: getDetailTexture(def.body === 'beast' ? 'fur' : def.body === 'dragon' ? 'scales' : def.body === 'elemental' ? 'stone' : 'leather'),
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughness: def.body === 'slime' ? 0.28 : 0.82,
      side: THREE.DoubleSide,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    finishSurface(this.bodyMaterial, def.body === 'beast' ? 'fur' : def.body === 'dragon' ? 'scales' : 'leather');
    this.eyeMaterial = finishSurface(new THREE.MeshStandardMaterial({
      color: def.accent,
      emissive: def.accent,
      emissiveIntensity: 2.4,
      roughness: 0.32,
    }), 'skin');
    if (def.body === 'spirit' || def.body === 'slime') {
      this.bodyMaterial.transparent = true;
      this.bodyMaterial.opacity = def.body === 'spirit' ? 0.76 : 0.88;
      this.bodyMaterial.depthWrite = false;
    }

    const rig = this.createRig(def);
    const silhouette = new THREE.Group();
    silhouette.scale.set(this.appearance.width, this.appearance.height, this.appearance.depth);
    silhouette.add(rig.visual);
    group.add(silhouette);
    this.extraLegs = rig.extraLegs;
    this.wings = rig.wings;
    this.tail = rig.tail;
    this.orbiters = rig.orbiters;
    this.bodyBaseY = rig.body.position.y;
    this.baseScale = def.scale;
    rig.visual.scale.setScalar(def.scale);

    const eyeMesh = new THREE.Mesh(mergeColored(rig.eyeParts), this.eyeMaterial);
    rig.head.add(eyeMesh);

    const healthBar = new THREE.Group();
    const background = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0x251727, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false,
    }));
    background.scale.set(1.55, 0.14, 1);
    const fill = new THREE.Sprite(new THREE.SpriteMaterial({
      color: 0xe45c67, transparent: true, opacity: 0.96, depthTest: false, depthWrite: false,
    }));
    fill.center.set(0, 0.5);
    fill.scale.set(1.45, 0.085, 1);
    fill.position.set(-0.725, 0, 0.01);
    healthBar.add(background, fill);
    healthBar.position.y = this.healthBarHeight(def) * def.scale;
    healthBar.visible = false;
    healthBar.renderOrder = 20;
    group.add(healthBar);

    const isBoss = def.behaviour === 'boss';
    const badge = `${isBoss ? '👑 ' : ''}${def.name} · Nv.${def.level}`;
    const nameColor = isBoss ? '#ffd479' : def.level >= 30 ? '#ff9aa8' : '#e8f4ff';
    const nameTag = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeTextTexture(badge, nameColor, isBoss ? 34 : 28),
      transparent: true, depthTest: false, opacity: 0.92,
    }));
    nameTag.scale.set(isBoss ? 3.4 : 2.5, isBoss ? 0.85 : 0.62, 1);
    nameTag.position.y = (this.healthBarHeight(def) + 0.36) * def.scale;
    nameTag.renderOrder = 21;
    group.add(nameTag);

    if (def.behaviour === 'boss' || def.body === 'elemental') {
      this.aura = glowSprite(def.color, def.behaviour === 'boss' ? 2.8 : 1.25, def.behaviour === 'boss' ? 0.28 : 0.12);
      this.aura.position.y = 0.75;
      rig.visual.add(this.aura);
    }

    const entityId = gameplayEntityStore.create(
      EntityComponent.Transform | EntityComponent.Velocity | EntityComponent.Health |
      EntityComponent.Faction | EntityComponent.AIState | EntityComponent.Renderable |
      EntityComponent.Collider | EntityComponent.Interactable | EntityComponent.Inventory | EntityComponent.Schedule,
    );
    gameplayEntityStore.x[entityId] = position.x;
    gameplayEntityStore.y[entityId] = position.y;
    gameplayEntityStore.z[entityId] = position.z;
    gameplayEntityStore.health[entityId] = def.hp;
    gameplayEntityStore.maxHealth[entityId] = def.hp;
    gameplayEntityStore.faction[entityId] = 2;
    gameplayEntityStore.colliderRadius[entityId] = Math.max(0.35, def.scale * 0.5);
    gameplayEntityStore.setAIState(entityId, 'idle');
    const runtime = {
      entityId, def, group, hp: def.hp, maxHp: def.hp, state: 'idle', timer: Math.random() * 2,
      velocity: new THREE.Vector3(), attackHit: false, attackLungeDistance: 0, attackLungeApplied: 0, phase: Math.random() * 6, bossPhase: 0,
      home: position.clone(), healthBar, visual: rig.visual, body: rig.body, head: rig.head,
      leftArm: rig.leftArm, rightArm: rig.rightArm, leftLeg: rig.leftLeg, rightLeg: rig.rightLeg,
      windupDuration: enemyAttackWindup(def), attackDuration: 0.22, targeted: false, exposedTimer: 0,
      slowTimer: 0, slowFactor: 1, useGLBAnimation: false,
    } as EnemyRuntime;

    // Combat.ts sigue escribiendo state normalmente; el setter sólo añade la
    // telegráfica y la animación de muerte sin cambiar su API.
    Object.defineProperty(runtime, 'hp', {
      enumerable: true,
      configurable: true,
      get: () => gameplayEntityStore.health[entityId],
      set: (next: number) => { gameplayEntityStore.health[entityId] = Math.max(0, next); },
    });
    Object.defineProperty(runtime, 'state', {
      enumerable: true,
      configurable: true,
      get: () => gameplayEntityStore.getAIState(entityId) as EnemyState,
      set: (next: EnemyState) => {
        const previous = gameplayEntityStore.getAIState(entityId) as EnemyState;
        gameplayEntityStore.setAIState(entityId, next);
        this.onStateChanged(next, previous);
      },
    });
    this.runtime = runtime;
  }

  readonly appearance: ReturnType<typeof enemyAppearance>;

  private mesh(parts: ColoredPart[], material: THREE.Material = this.bodyMaterial): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeColored(parts), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private createRig(def: EnemyDef): EnemyRig {
    const visual = new THREE.Group();
    const body = new THREE.Group();
    const head = new THREE.Group();
    const leftArm = new THREE.Group();
    const rightArm = new THREE.Group();
    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    const eyeParts: ColoredPart[] = [];
    const extraLegs: ExtraLimb[] = [];
    const wings: THREE.Group[] = [];
    const tail: THREE.Group[] = [];
    const orbiters: THREE.Group[] = [];
    const rig: EnemyRig = { visual, body, head, leftArm, rightArm, leftLeg, rightLeg, eyeParts, extraLegs, wings, tail, orbiters };
    visual.add(body, leftLeg, rightLeg);

    const color = new THREE.Color(def.color).offsetHSL(this.appearance.colorShift, 0, 0).getHex();
    const accent = def.accent;
    const shade = new THREE.Color(def.color).multiplyScalar(0.48).getHex();
    const glow = new THREE.Color(def.accent).lerp(new THREE.Color(0xffffff), 0.22).getHex();
    const isDemon = /demon|diablo|demonio|rey_no_muerto/.test(def.id);
    const isDragon = def.body === 'dragon';
    const isDemonKing = def.id === 'senor_demonio';
    const beastId = def.id.toLowerCase();
    const isBoar = /jabali|boar/.test(beastId);
    const isBear = /oso|bear/.test(beastId);
    const isDeer = /ciervo|cervatillo|deer/.test(beastId);
    const isBird = /aguila|eagle|ave/.test(beastId);
    const isOrc = /orco|orc|ogro|troll/.test(beastId);
    const isGoblin = /goblin|duende/.test(beastId);
    const isCaster = def.behaviour === 'caster' || def.tags?.includes('caster') === true;
    const gold = 0xc08a4a;
    const darkFire = 0x4a1a1a;
    const demonHorn = 0x2b1a3a;
    const demonWing = 0x3a1a2a;

    if (def.body === 'slime') {
      body.position.y = 0.48;
      body.add(this.mesh([
        part(new THREE.SphereGeometry(0.62, 16, 12), color, [0, 0, 0], [0, 0, 0], [1, 0.78, 0.96]),
        part(new THREE.SphereGeometry(0.34, 10, 8), shade, [0, -0.11, 0.02], [0, 0, 0], [1, 0.42, 0.95]),
        part(new THREE.SphereGeometry(0.12, 8, 6), glow, [0.22, 0.26, 0.47], [0, 0, 0], [1, 0.72, 0.4]),
      ]));
      head.position.set(0, 0.24, 0.43);
      head.add(this.mesh([part(new THREE.SphereGeometry(0.28, 12, 9), color, [0, 0, 0], [0, 0, 0], [1, 0.76, 0.55])]));
      eyeParts.push(
        part(new THREE.SphereGeometry(0.06, 8, 6), glow, [-0.105, 0.045, 0.19], [0, 0, 0], [1, 0.85, 0.42]),
        part(new THREE.SphereGeometry(0.06, 8, 6), glow, [0.105, 0.045, 0.19], [0, 0, 0], [1, 0.85, 0.42]),
      );
    } else if (def.body === 'beast') {
      body.position.y = 0.68;
      body.add(this.mesh([
        part(new THREE.CapsuleGeometry(isBear ? 0.42 : 0.34, isBear ? 0.82 : 0.72, 5, 10), color, [0, 0, 0], [Math.PI / 2, 0, 0], [isBird ? 0.9 : 1.08, isBird ? 0.82 : 1, 0.88]),
        part(new THREE.SphereGeometry(0.37, 12, 9), shade, [0, 0.08, -0.42], [0, 0, 0], [1, 0.88, 1]),
        ...(isBear ? [part(new THREE.SphereGeometry(0.4, 10, 8), color, [0, 0.26, -0.17], [0, 0, 0], [1.12, 0.85, 0.92])] : []),
      ]));
      head.position.set(0, 0.12, 0.72);
      head.add(this.mesh([
        part(new THREE.SphereGeometry(0.31, 12, 9), color, [0, 0, 0], [0, 0, 0], [0.96, 0.90, 1.10]),
        part(new THREE.ConeGeometry(0.19, 0.48, 7), shade, [0, -0.05, 0.30], [Math.PI / 2, 0, 0]),
        part(new THREE.ConeGeometry(0.105, 0.34, 5), color, [-0.22, 0.24, -0.04], [0, 0, -0.28]),
        part(new THREE.ConeGeometry(0.105, 0.34, 5), color, [0.22, 0.24, -0.04], [0, 0, 0.28]),
        part(new THREE.ConeGeometry(0.045, 0.18, 5), 0xf5ead2, [-0.11, -0.10, 0.32]),
        part(new THREE.ConeGeometry(0.045, 0.18, 5), 0xf5ead2, [0.11, -0.10, 0.32]),
        ...(isBoar ? [
          part(new THREE.ConeGeometry(0.09, 0.38, 6), 0xe8dfc8, [-0.27, -0.05, 0.26], [Math.PI / 2, 0, -0.42]),
          part(new THREE.ConeGeometry(0.09, 0.38, 6), 0xe8dfc8, [0.27, -0.05, 0.26], [Math.PI / 2, 0, 0.42]),
        ] : []),
        ...(isDeer ? [
          part(new THREE.ConeGeometry(0.045, 0.46, 5), accent, [-0.17, 0.34, -0.03], [0, 0, -0.24]),
          part(new THREE.ConeGeometry(0.04, 0.30, 5), accent, [-0.27, 0.49, -0.03], [0, 0, 0.55]),
          part(new THREE.ConeGeometry(0.045, 0.46, 5), accent, [0.17, 0.34, -0.03], [0, 0, 0.24]),
          part(new THREE.ConeGeometry(0.04, 0.30, 5), accent, [0.27, 0.49, -0.03], [0, 0, -0.55]),
        ] : []),
      ]));
      eyeParts.push(
        part(new THREE.SphereGeometry(0.06, 8, 6), glow, [-0.115, 0.08, 0.28], [0, 0, 0], [1, 0.78, 0.42]),
        part(new THREE.SphereGeometry(0.06, 8, 6), glow, [0.115, 0.08, 0.28], [0, 0, 0], [1, 0.78, 0.42]),
      );
      this.buildQuadrupedLegs(rig, color, shade);
      if (isBird) {
        for (const side of [-1, 1]) {
          const wing = new THREE.Group();
          wing.position.set(side * 0.22, 0.14, -0.08);
          const feathers: ColoredPart[] = [part(wingGeometry(0.92, 0.64), color, [side * 0.02, 0, 0], [0, 0, side * -0.12])];
          for (let feather = 0; feather < 4; feather++) {
            feathers.push(part(new THREE.ConeGeometry(0.07, 0.48, 5), feather % 2 ? shade : accent,
              [side * (0.35 + feather * 0.12), -0.14 - feather * 0.04, -0.01], [0, 0, side * -0.9]));
          }
          wing.add(this.mesh(feathers));
          body.add(wing);
          wings.push(wing);
        }
      }
      const tailRoot = new THREE.Group();
      tailRoot.position.set(0, 0.02, -0.58);
      tailRoot.add(this.mesh([part(new THREE.ConeGeometry(0.16, 0.75, 7), shade, [0, 0.08, -0.34], [-Math.PI / 2, 0, 0])]));
      body.add(tailRoot);
      tail.push(tailRoot);
    } else if (def.body === 'spider') {
      body.position.y = 0.58;
      body.add(this.mesh([
        part(new THREE.SphereGeometry(0.50, 13, 10), color, [0, 0, -0.24], [0, 0, 0], [1, 0.76, 1.22]),
        part(new THREE.SphereGeometry(0.34, 11, 8), shade, [0, 0.02, -0.67], [0, 0, 0], [0.92, 0.72, 1]),
      ]));
      head.position.set(0, 0.02, 0.43);
      head.add(this.mesh([
        part(new THREE.SphereGeometry(0.34, 12, 9), shade, [0, 0, 0], [0, 0, 0], [1, 0.68, 0.82]),
        part(new THREE.ConeGeometry(0.06, 0.24, 5), 0xf0dfb8, [-0.09, -0.06, 0.31], [Math.PI / 2, 0, 0]),
        part(new THREE.ConeGeometry(0.06, 0.24, 5), 0xf0dfb8, [0.09, -0.06, 0.31], [Math.PI / 2, 0, 0]),
      ]));
      eyeParts.push(
        part(new THREE.SphereGeometry(0.055, 8, 6), glow, [-0.105, 0.06, 0.29], [0, 0, 0], [1, 0.8, 0.42]),
        part(new THREE.SphereGeometry(0.055, 8, 6), glow, [0.105, 0.06, 0.29], [0, 0, 0], [1, 0.8, 0.42]),
        part(new THREE.SphereGeometry(0.035, 6, 5), glow, [0, 0.055, 0.31], [0, 0, 0], [1, 0.8, 0.42]),
      );
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const pivot = new THREE.Group();
          pivot.position.set(side * 0.34, 0.52, -0.35 + i * 0.27);
          pivot.add(this.mesh([
            part(new THREE.CylinderGeometry(0.045, 0.055, 0.78, 6), shade, [side * 0.28, -0.20, 0], [0, 0, side * -0.93]),
            part(new THREE.CylinderGeometry(0.025, 0.04, 0.67, 5), color, [side * 0.57, -0.48, 0], [0, 0, side * 0.38]),
          ]));
          visual.add(pivot);
          extraLegs.push({ pivot, phase: i * 0.7 + (side > 0 ? Math.PI : 0) });
        }
      }
    } else if (def.body === 'skeleton') {
      body.position.y = 1.03;
      body.add(this.mesh([
        part(new THREE.CylinderGeometry(0.065, 0.075, 0.72, 7), 0xd9d0b2, [0, 0, 0]),
        part(new THREE.TorusGeometry(0.27, 0.045, 5, 10), 0xe8dfc8, [0, 0.22, 0], [Math.PI / 2, 0, 0]),
        part(new THREE.TorusGeometry(0.24, 0.04, 5, 10), 0xe8dfc8, [0, 0.04, 0], [Math.PI / 2, 0, 0]),
        part(new THREE.TorusGeometry(0.21, 0.038, 5, 10), 0xe8dfc8, [0, -0.14, 0], [Math.PI / 2, 0, 0]),
        part(new THREE.BoxGeometry(0.34, 0.18, 0.20), 0xb8ad91, [0, -0.34, 0]),
      ]));
      head.position.y = 0.67;
      head.add(this.mesh([
        part(new THREE.SphereGeometry(0.29, 11, 9), 0xe8dfc8, [0, 0, 0], [0, 0, 0], [0.92, 1.05, 0.92]),
        part(new THREE.BoxGeometry(0.31, 0.13, 0.18), 0xd5caae, [0, -0.18, 0.10]),
        part(new THREE.BoxGeometry(0.05, 0.11, 0.035), 0x352c42, [-0.105, 0.03, 0.265]),
        part(new THREE.BoxGeometry(0.05, 0.11, 0.035), 0x352c42, [0.105, 0.03, 0.265]),
        part(new THREE.BoxGeometry(0.035, 0.07, 0.03), 0x352c42, [0, -0.01, 0.28]),
      ]));
      eyeParts.push(
        part(new THREE.SphereGeometry(0.045, 7, 5), glow, [-0.105, 0.03, 0.286], [0, 0, 0], [1, 0.72, 0.35]),
        part(new THREE.SphereGeometry(0.045, 7, 5), glow, [0.105, 0.03, 0.286], [0, 0, 0], [1, 0.72, 0.35]),
      );
      this.buildHumanoidLimbs(rig, 0xcfc5a8, 0xe8dfc8, 0x978c75);
      const crown = new THREE.Group();
      crown.position.set(0, 0.25, 0);
      crown.add(this.mesh([
        part(new THREE.ConeGeometry(0.08, 0.48, 5), 0x8a4dff, [-0.15, 0.12, 0], [0, 0, -0.18]),
        part(new THREE.ConeGeometry(0.08, 0.48, 5), 0x8a4dff, [0.15, 0.12, 0], [0, 0, 0.18]),
      ]));
      head.add(crown);
    } else if (def.body === 'dragon') {
      body.position.y = 1.05;
      body.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.52, 1.25, 6, 12), color, [0, 0, -0.10], [Math.PI / 2, 0, 0], [1.05, 1, 0.90]),
        part(new THREE.SphereGeometry(0.54, 12, 9), shade, [0, 0.08, -0.78], [0, 0, 0], [1, 0.88, 1.05]),
        part(new THREE.ConeGeometry(0.16, 0.80, 7), shade, [0, -0.10, -1.30], [Math.PI / 2, 0, 0]),
      ]));
      head.position.set(0, 0.56, 1.08);
      head.add(this.mesh([
        part(new THREE.SphereGeometry(0.43, 13, 10), shade, [0, 0, 0], [0, 0, 0], [0.96, 0.88, 1.25]),
        part(new THREE.ConeGeometry(0.28, 0.72, 8), color, [0, -0.08, 0.45], [Math.PI / 2, 0, 0]),
        part(new THREE.ConeGeometry(0.12, 0.56, 6), 0xf1d7a0, [-0.12, -0.16, 0.59], [Math.PI / 2, 0, 0]),
        part(new THREE.ConeGeometry(0.12, 0.56, 6), 0xf1d7a0, [0.12, -0.16, 0.59], [Math.PI / 2, 0, 0]),
        part(new THREE.ConeGeometry(0.12, 0.48, 6), 0xe9d4a0, [-0.27, 0.34, -0.02], [-0.22, 0, -0.30]),
        part(new THREE.ConeGeometry(0.12, 0.48, 6), 0xe9d4a0, [0.27, 0.34, -0.02], [-0.22, 0, 0.30]),
        part(new THREE.BoxGeometry(0.58, 0.09, 0.54), shade, [0, 0.27, -0.05]),
      ]));
      eyeParts.push(
        part(new THREE.SphereGeometry(0.07, 8, 6), glow, [-0.20, 0.08, 0.43], [0, 0, 0], [1, 0.65, 0.36]),
        part(new THREE.SphereGeometry(0.07, 8, 6), glow, [0.20, 0.08, 0.43], [0, 0, 0], [1, 0.65, 0.36]),
      );
      this.buildQuadrupedLegs(rig, shade, 0x5b3440);
      for (const side of [-1, 1]) {
        const wing = new THREE.Group();
        wing.position.set(side * 0.40, 0.36, -0.16);
        const wingMesh = this.mesh([
          part(wingGeometry(1.35, 1.25), 0x6b2d4a, [side * 0.04, 0.08, 0], [0, 0, side * -0.10]),
          part(new THREE.CylinderGeometry(0.045, 0.055, 1.25, 6), 0xb07a57, [side * 0.72, 0.10, 0], [0, 0, side * -1.18]),
        ]);
        wing.add(wingMesh);
        body.add(wing);
        wings.push(wing);
      }
      const tailRoot = new THREE.Group();
      tailRoot.position.set(0, -0.02, -1.25);
      tailRoot.add(this.mesh([part(new THREE.ConeGeometry(0.18, 0.85, 7), shade, [0, 0.02, -0.36], [-Math.PI / 2, 0, 0])]));
      body.add(tailRoot);
      tail.push(tailRoot);
    } else if (def.body === 'elemental') {
      body.position.y = 0.82;
      body.add(this.mesh([
        part(new THREE.IcosahedronGeometry(0.62, 1), color),
        part(new THREE.IcosahedronGeometry(0.30, 1), accent, [0, 0, 0.30], [0, 0, 0], [1, 1, 0.55]),
      ]));
      head.position.set(0, 0.05, 0.48);
      head.add(this.mesh([part(new THREE.OctahedronGeometry(0.22, 0), accent)]));
      eyeParts.push(
        part(new THREE.SphereGeometry(0.065, 8, 6), glow, [-0.10, 0.04, 0.16], [0, 0, 0], [1, 0.65, 0.35]),
        part(new THREE.SphereGeometry(0.065, 8, 6), glow, [0.10, 0.04, 0.16], [0, 0, 0], [1, 0.65, 0.35]),
      );
      for (let i = 0; i < 5; i++) {
        const shard = new THREE.Group();
        shard.position.set(Math.cos(i * 1.257) * 0.62, Math.sin(i * 1.257) * 0.42, Math.sin(i * 0.8) * 0.35);
        shard.add(this.mesh([part(new THREE.OctahedronGeometry(0.13 + i * 0.012, 0), i % 2 ? accent : color)]));
        body.add(shard);
        orbiters.push(shard);
      }
    } else if (def.body === 'spirit') {
      body.position.y = 0.95;
      body.add(this.mesh([
        part(new THREE.ConeGeometry(0.52, 1.45, 10), color, [0, 0, 0], [0, 0, 0], [1, 1, 0.72]),
        part(new THREE.SphereGeometry(0.38, 11, 8), shade, [0, 0.34, 0], [0, 0, 0], [1, 0.95, 0.65]),
        part(new THREE.ConeGeometry(0.16, 0.42, 6), accent, [0, 0.24, 0.25], [0, 0, 0]),
      ]));
      head.position.set(0, 0.35, 0.18);
      head.add(this.mesh([
        part(new THREE.SphereGeometry(0.29, 11, 8), 0x2a2940, [0, 0, 0], [0, 0, 0], [0.9, 1.1, 0.65]),
        part(new THREE.BoxGeometry(0.32, 0.08, 0.05), accent, [0, -0.09, 0.18]),
      ]));
      eyeParts.push(
        part(new THREE.SphereGeometry(0.052, 7, 5), glow, [-0.105, 0.045, 0.19], [0, 0, 0], [1, 0.72, 0.34]),
        part(new THREE.SphereGeometry(0.052, 7, 5), glow, [0.105, 0.045, 0.19], [0, 0, 0], [1, 0.72, 0.34]),
      );
      for (const side of [-1, 1]) {
        const hand = new THREE.Group();
        hand.position.set(side * 0.48, 0.12, 0.12);
        hand.add(this.mesh([part(new THREE.IcosahedronGeometry(0.13, 1), accent)]));
        body.add(hand);
        orbiters.push(hand);
      }
    } else {
      // Humanoid fantasy: cintura, hombreras, cabeza anime y piernas pesadas.
      body.position.y = 1.02;
      body.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.29, 0.52, 5, 10), color, [0, 0, 0], [0, 0, 0], [1.08, 1, 0.80]),
        part(new THREE.CylinderGeometry(0.24, 0.19, 0.25, 9), shade, [0, -0.28, 0]),
        part(new THREE.BoxGeometry(0.43, 0.14, 0.30), 0x3b2b27, [0, -0.32, 0]),
        part(new THREE.BoxGeometry(0.12, 0.11, 0.06), accent, [0, -0.32, 0.17]),
        part(new THREE.ConeGeometry(0.39, 0.50, 8), shade, [0, -0.50, 0], [Math.PI, 0, 0], [1, 1, 0.75]),
        // Capa trasera para humanoides importantes
        ...(def.level >= 30 ? [part(new THREE.BoxGeometry(0.55, 0.06, 1.1), shade, [0, 0.5, -0.2])] : []),
      ]));
      head.position.y = 0.62;
      head.add(this.mesh([
        part(new THREE.SphereGeometry(0.29, 12, 9), color, [0, 0, 0], [0, 0, 0], [0.96, 1.08, 0.92]),
        part(new THREE.SphereGeometry(0.20, 9, 7), shade, [0, -0.12, 0.10], [0, 0, 0], [1, 0.65, 0.72]),
        part(new THREE.ConeGeometry(0.06, 0.16, 5), color, [-0.27, -0.01, 0], [0, 0, -Math.PI / 2]),
        part(new THREE.ConeGeometry(0.06, 0.16, 5), color, [0.27, -0.01, 0], [0, 0, Math.PI / 2]),
        part(new THREE.BoxGeometry(0.07, 0.012, 0.018), 0x3a2027, [0, -0.12, 0.27]),
      ]));
      
      // Ojos anime mejorados: esclera, iris, pupila, brillo corneal
      for (const side of [-1, 1]) {
        // Esclera
        eyeParts.push(part(new THREE.SphereGeometry(0.06, 10, 8), 0xf7f4ef, [side * 0.11, 0.025, 0.268], [0, 0, 0], [1, 0.78, 0.32]));
        // Iris
        eyeParts.push(part(new THREE.SphereGeometry(0.038, 10, 8), glow, [side * 0.11, 0.025, 0.288], [0, 0, 0], [1, 0.78, 0.32]));
        // Pupila
        eyeParts.push(part(new THREE.SphereGeometry(0.018, 9, 7), 0x141324, [side * 0.11, 0.025, 0.298], [0, 0, 0], [1, 0.85, 0.25]));
        // Brillo corneal
        eyeParts.push(part(new THREE.SphereGeometry(0.01, 6, 5), 0xffffff, [side * 0.107, 0.022, 0.305], [0, 0, 0], [0.6, 0.5, 0.4]));
        // Cejas
        eyeParts.push(part(new THREE.BoxGeometry(0.085, 0.02, 0.015), 0x2a1a1a, [side * 0.11, 0.06, 0.29], [0, 0, side * -0.08]));
      }
      
      this.buildHumanoidLimbs(rig, color, shade, 0x3b2b27);

      // Silhouette and held equipment distinguish enemy families at gameplay distance.
      if (isOrc || isGoblin) {
        const tuskScale = isOrc ? 1.45 : 0.78;
        head.add(this.mesh([
          part(new THREE.ConeGeometry(0.07 * tuskScale, 0.28 * tuskScale, 5), 0xe8dfc8, [-0.17, -0.18, 0.2], [0.1, 0, -0.18]),
          part(new THREE.ConeGeometry(0.07 * tuskScale, 0.28 * tuskScale, 5), 0xe8dfc8, [0.17, -0.18, 0.2], [0.1, 0, 0.18]),
          ...(isGoblin ? [
            part(new THREE.ConeGeometry(0.1, 0.5, 5), color, [-0.38, 0.1, -0.02], [0, 0, -Math.PI / 2.4]),
            part(new THREE.ConeGeometry(0.1, 0.5, 5), color, [0.38, 0.1, -0.02], [0, 0, Math.PI / 2.4]),
          ] : []),
        ]));
      }

      if (isCaster) {
        rightArm.add(this.mesh([
          part(new THREE.CylinderGeometry(0.025, 0.045, 1.18, 6), 0x6a4a2a, [0.02, -0.34, 0.04]),
          part(new THREE.IcosahedronGeometry(0.14, 1), accent, [0.02, 0.31, 0.04]),
          part(new THREE.OctahedronGeometry(0.075, 0), glow, [0.02, 0.31, 0.16]),
        ]));
      } else {
        const weaponParts: ColoredPart[] = isOrc
          ? [
            part(new THREE.CylinderGeometry(0.035, 0.04, 0.72, 6), 0x5b3928, [0.02, -0.35, 0.1]),
            part(new THREE.BoxGeometry(0.38, 0.34, 0.07), accent, [0.16, -0.13, 0.1], [0, 0, -0.18]),
            part(new THREE.ConeGeometry(0.12, 0.24, 5), accent, [-0.08, -0.13, 0.1], [0, 0, Math.PI / 2]),
          ]
          : def.behaviour === 'ranged' || def.tags?.includes('ranged')
            ? [
              part(new THREE.TorusGeometry(0.27, 0.035, 5, 10, Math.PI * 1.35), 0xb88945, [0.04, -0.34, 0.1], [0, 0, Math.PI / 2]),
              part(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 4), 0xd8c6a4, [0.04, -0.34, 0.1]),
              part(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 4), 0xd8c6a4, [0.04, -0.34, 0.13], [0, 0, -Math.PI / 2]),
            ]
            : [
              part(new THREE.BoxGeometry(0.08, 0.62, 0.055), def.level >= 30 ? accent : 0xc3ccd2, [0.02, -0.35, 0.11], [0, 0, -0.08]),
              part(new THREE.BoxGeometry(0.29, 0.07, 0.08), 0xb88945, [0.02, -0.13, 0.11]),
              part(new THREE.CylinderGeometry(0.035, 0.04, 0.2, 6), 0x5b3928, [0.02, -0.72, 0.11]),
            ];
        rightArm.add(this.mesh(weaponParts));
      }

      if (isOrc) body.scale.set(1.15, 1.06, 1.05);
      if (isGoblin) head.scale.setScalar(1.15);

      if (isDemonKing) {
        // REY DEMONIO: corona, cuernos grandes, alas de fuego oscuro, aura imponente
        const crownParts: ColoredPart[] = [
          part(new THREE.TorusGeometry(0.28, 0.04, 6, 16), gold, [0, 0.35, 0], [Math.PI / 2, 0, 0]),
          part(new THREE.TorusGeometry(0.22, 0.03, 5, 12), gold, [0, 0.45, 0], [Math.PI / 2, 0, 0]),
          part(new THREE.SphereGeometry(0.06, 8, 6), 0xffd44a, [0, 0.55, 0]),
        ];
        for (let i = 0; i < 6; i++) {
          const angle = (i / 6) * Math.PI * 2;
          crownParts.push(part(new THREE.ConeGeometry(0.04, 0.22, 4), gold, [Math.cos(angle) * 0.28, 0.48, Math.sin(angle) * 0.28], [0, 0, 0]));
        }
        head.add(this.mesh(crownParts));
        
        // Cuernos grandes y retorcidos
        for (const side of [-1, 1]) {
          head.add(this.mesh([
            part(new THREE.ConeGeometry(0.14, 0.85, 6), demonHorn, [side * 0.22, 0.5, 0], [-0.15, 0, side * -0.5]),
            part(new THREE.ConeGeometry(0.08, 0.45, 5), demonHorn, [side * 0.32, 0.7, 0], [0.2, 0, side * -0.3]),
          ]));
        }
        
        // Alas de fuego oscuro masivas
        for (const side of [-1, 1]) {
          const wing = new THREE.Group();
          wing.position.set(side * 0.45, 0.3, -0.25);
          const wingMesh = this.mesh([
            part(wingGeometry(1.4, 1.3), darkFire, [side * 0.05, 0.1, 0], [0, 0, side * -0.12]),
            part(new THREE.CylinderGeometry(0.05, 0.06, 1.4, 6), 0x6a2a2a, [side * 0.8, 0.15, 0], [0, 0, side * -1.3]),
          ]);
          wing.add(wingMesh);
          body.add(wing);
          wings.push(wing);
        }
        
        // Partículas orbitantes de fuego oscuro
        for (let i = 0; i < 8; i++) {
          const orb = new THREE.Group();
          orb.position.set(Math.cos(i * 0.785) * 0.8, Math.sin(i * 0.785) * 0.5, Math.sin(i * 0.5) * 0.4);
          orb.add(this.mesh([part(new THREE.IcosahedronGeometry(0.08 + i * 0.01, 0), i % 2 ? 0xff4a3a : 0x8a1a1a)]));
          body.add(orb);
          orbiters.push(orb);
        }
        
      } else if (isDemon) {
        // Demonios normales
        head.add(this.mesh([
          part(new THREE.ConeGeometry(0.105, 0.58, 6), 0x2b2038, [-0.18, 0.34, 0], [-0.12, 0, -0.38]),
          part(new THREE.ConeGeometry(0.105, 0.58, 6), 0x2b2038, [0.18, 0.34, 0], [-0.12, 0, 0.38]),
        ]));
        for (const side of [-1, 1]) {
          const wing = new THREE.Group();
          wing.position.set(side * 0.34, 0.22, -0.22);
          wing.add(this.mesh([part(wingGeometry(0.92, 0.88), 0x342040, [side * 0.02, 0, 0], [0, 0, side * -0.08])]));
          body.add(wing);
          wings.push(wing);
        }
      }
    }

    // La cabeza y los brazos se articulan respecto al torso; las patas de
    //Humanoid permanecen en el rig raíz para no inclinar las piernas con el cuerpo.
    body.add(head, leftArm, rightArm);

    if (def.tags?.some((tag) => tag.toLowerCase().includes('scale')) || isDragon) {
      // Placas dorsales discretas para reforzar la silueta de escamas.
      body.add(this.mesh([
        part(new THREE.ConeGeometry(0.11, 0.28, 5), shade, [0, 0.44, -0.20], [-0.18, 0, 0]),
        part(new THREE.ConeGeometry(0.09, 0.24, 5), shade, [0, 0.36, -0.54], [-0.18, 0, 0]),
      ]));
    }

    const ornament = this.appearance.ornament;
    if (def.body === 'skeleton' || def.body === 'humanoid') {
      const side = ornament < 0.5 ? -1 : 1;
      const crest = def.behaviour === 'boss' ? 0.25 : 0.08 + ornament * 0.12;
      head.add(this.mesh([
        part(new THREE.BoxGeometry(0.25 + ornament * 0.12, 0.055, 0.085), accent, [side * 0.09, 0.21, 0.24], [0, 0, side * 0.15]),
        part(new THREE.ConeGeometry(0.072, crest, 5), shade, [side * 0.19, 0.27, -0.02], [0, 0, -side * 0.4]),
      ]));
    } else if (def.body === 'elemental' || def.body === 'spirit' || def.body === 'slime') {
      const core = def.body === 'slime'
        ? part(new THREE.SphereGeometry(0.11, 10, 7), accent, [(ornament - 0.5) * 0.34, 0.12, 0.43])
        : part(new THREE.OctahedronGeometry(0.15 + ornament * 0.11), accent, [0, 0.32 + ornament * 0.21, 0.06], [0, ornament, 0.25]);
      body.add(this.mesh([core]));
    }
    return rig;
  }

  private buildHumanoidLimbs(rig: EnemyRig, color: number, shade: number, leather: number) {
    rig.leftArm.position.set(-0.39, 0.24, 0);
    rig.rightArm.position.set(0.39, 0.24, 0);
    for (const [arm, side] of [[rig.leftArm, -1], [rig.rightArm, 1]] as [THREE.Group, number][]) {
      arm.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.085, 0.28, 4, 8), color, [0, -0.17, 0]),
        part(new THREE.SphereGeometry(0.14, 9, 7), shade, [side * 0.02, 0.01, 0], [0, 0, side * -0.08], [1.18, 0.72, 1]),
        part(new THREE.ConeGeometry(0.055, 0.18, 5), shade, [side * 0.09, 0.07, 0], [0, 0, side * -0.42]),
        part(new THREE.SphereGeometry(0.095, 8, 6), leather, [0, -0.41, 0], [0, 0, 0], [0.9, 1, 0.85]),
      ]));
    }
    rig.leftLeg.position.set(-0.16, 0.62, 0);
    rig.rightLeg.position.set(0.16, 0.62, 0);
    for (const leg of [rig.leftLeg, rig.rightLeg]) {
      leg.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.105, 0.30, 4, 8), shade, [0, -0.20, 0]),
        part(new THREE.BoxGeometry(0.22, 0.17, 0.32), leather, [0, -0.43, 0.07]),
      ]));
    }
  }

  private buildQuadrupedLegs(rig: EnemyRig, color: number, accent: number) {
    rig.leftLeg.position.set(-0.29, 0.58, 0.34);
    rig.rightLeg.position.set(0.29, 0.58, 0.34);
    rig.leftLeg.add(this.mesh([part(new THREE.CapsuleGeometry(0.10, 0.36, 4, 8), color, [0, -0.22, 0])]));
    rig.rightLeg.add(this.mesh([part(new THREE.CapsuleGeometry(0.10, 0.36, 4, 8), color, [0, -0.22, 0])]));
    for (const [side, phase] of [[-1, Math.PI], [1, 0]] as [number, number][]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.29, 0.58, -0.32);
      leg.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.10, 0.36, 4, 8), color, [0, -0.22, 0]),
        part(new THREE.BoxGeometry(0.18, 0.12, 0.25), accent, [0, -0.43, 0.05]),
      ]));
      rig.visual.add(leg);
      rig.extraLegs.push({ pivot: leg, phase });
    }
  }

  private healthBarHeight(def: EnemyDef): number {
    if (def.body === 'dragon' || def.body === 'elemental') return 2.25;
    if (def.body === 'spirit') return 2.1;
    if (def.body === 'spider') return 1.55;
    if (def.body === 'slime') return 1.35;
    return 2.15;
  }

  private onStateChanged(next: EnemyState, previous: EnemyState) {
    if (this.attackTelegraph) this.attackTelegraph.visible = next === 'windup';
    if (next === 'hurt' && previous !== 'hurt') this.hurtFlash = 1;
    if (next === 'windup') this.runtime.windupDuration = this.runtime.def.attackCd * 0.42;
    if (next === 'attack') this.runtime.attackDuration = 0.22;
    if (next === 'dead' && previous !== 'dead') this.beginDeath();
  }

  private beginDeath() {
    if (this.deathStarted) return;
    this.deathStarted = true;
    const group = this.runtime.group;
    const visual = this.runtime.visual;
    this.bodyMaterial.transparent = true;
    this.eyeMaterial.transparent = true;
    this.bodyMaterial.depthWrite = false;
    this.eyeMaterial.depthWrite = false;
    this.bodyMaterial.needsUpdate = true;
    this.eyeMaterial.needsUpdate = true;
    if (this.runtime.healthBar) this.runtime.healthBar.visible = false;

    const start = typeof performance !== 'undefined' ? performance.now() : 0;
    const animate = (now: number) => {
      const p = clamp((now - start) / 1450, 0, 1);
      const eased = smoothstep(p);
      group.rotation.z = eased * Math.PI * 0.5;
      visual.scale.set(this.baseScale, this.baseScale * (1 - eased * 0.34), this.baseScale);
      this.bodyMaterial.opacity = (this.runtime.def.body === 'spirit' ? 0.76 : this.runtime.def.body === 'slime' ? 0.88 : 1) * (1 - eased);
      this.eyeMaterial.opacity = 1 - eased;
      if (this.aura) (this.aura.material as THREE.SpriteMaterial).opacity = 0.22 * (1 - eased);
      if (p < 1 && typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(animate);
    };
    if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(animate);
    else {
      group.rotation.z = Math.PI * 0.5;
      this.bodyMaterial.opacity = 0;
      this.eyeMaterial.opacity = 0;
    }
  }

  /** Fija la barra de vida sin cambiar los estados usados por Combat.ts. */
  setTargeted(targeted: boolean) {
    this.runtime.targeted = targeted;
  }

  setBossPhase(phase: number) {
    if (this.runtime.def.behaviour !== 'boss') return;
    this.bossPhase = Math.max(0, Math.floor(phase));
    this.syncDemonLordPhaseVisual();
    if (this.aura) {
      const palette = [this.runtime.def.accent, 0xffa247, 0xff4a73, 0xf4e8ff];
      (this.aura.material as THREE.SpriteMaterial).color.setHex(palette[Math.min(this.bossPhase, palette.length - 1)]);
    }
    this.hurtFlash = Math.max(this.hurtFlash, 0.42);
  }

  updateVisual(dt: number, healthPct: number) {
    const r = this.runtime;
    const def = r.def;
    const moving = r.state === 'chase' && r.velocity.lengthSq() > 0.01;
    r.phase += dt * (moving ? def.speed * 0.78 : r.state === 'windup' ? 5 : 2.2);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 5.5);
    const swing = Math.sin(r.phase);
    const breath = Math.sin(r.phase * 0.72);
    if (this.attackTelegraph && r.state === 'windup') {
      const progress = clamp(1 - r.timer / Math.max(0.01, r.windupDuration), 0, 1);
      this.attackTelegraph.scale.setScalar(enemyTelegraphRadius(def) * (0.82 + progress * 0.18));
    }
    r.body.scale.set(1, 1, 1);

    // Update GLB animation mixer
    if (r.useGLBAnimation && r.mixer) {
      r.mixer.update(dt);
    }

    // Play GLB animations based on state
    if (r.useGLBAnimation && r.mixer && r.glbAnimations && r.glbAnimations.length > 0) {
      const stateAnimMap: Record<EnemyState, string> = {
        idle: 'Idle',
        chase: moving ? 'Run' : 'Walk',
        windup: 'Attack',
        attack: 'Attack',
        hurt: 'Hit',
        dead: 'Death',
      };
      const name = stateAnimMap[r.state];
      const clip = r.glbAnimations.find(clip => clip.name === name)
        ?? (name === 'Run' ? r.glbAnimations.find(clip => clip.name === 'Walk') : undefined)
        ?? r.glbAnimations.find(clip => clip.name === 'Idle') ?? r.glbAnimations[0];
      if (r.currentAction?.getClip() !== clip) {
        const previous = r.currentAction;
        const oneShot = clip.name === 'Attack' || clip.name === 'Hit' || clip.name === 'Death';
        const action = r.mixer.clipAction(clip).reset().setEffectiveWeight(1);
        action.paused = false;
        action.setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
        action.clampWhenFinished = oneShot;
        action.play();
        if (previous) previous.crossFadeTo(action, 0.14, false);
        r.currentAction = action;
      }
      if (clip.name === 'Attack' && r.currentAction) {
        // Keep the loaded swing in step with combat, including shortened boss windups.
        const windup = r.state === 'windup';
        const duration = windup ? r.windupDuration : r.attackDuration;
        const progress = clamp(1 - r.timer / Math.max(0.01, duration), 0, 1);
        const frame = windup ? progress * 0.42 : 0.42 + progress * 0.58;
        r.currentAction.paused = true;
        r.currentAction.time = clip.duration * frame;
        r.mixer.update(0);
      }
    }

    // Skip procedural animation if using GLB
    if (r.useGLBAnimation) {
      // Only update health bar and emissive for GLB models
      if (r.healthBar) {
        const fill = r.healthBar.children[1] as THREE.Sprite;
        const pct = clamp(healthPct, 0, 1);
        fill.scale.x = 1.45 * Math.max(0.001, pct);
        fill.position.x = -0.725;
        r.healthBar.visible = pct < 0.999 || r.targeted;
        (fill.material as THREE.SpriteMaterial).color.setHex(pct > 0.55 ? 0xe45c67 : pct > 0.25 ? 0xf2a654 : 0xff4d62);
      }
      return;
    }

    r.body.position.y = this.bodyBaseY;
    r.body.rotation.set(0, 0, 0);
    r.body.scale.set(1, 1, 1);
    r.visual.position.set(0, 0, 0);
    r.head.rotation.set(0, 0, 0);
    r.leftArm.rotation.set(0, 0, 0);
    r.rightArm.rotation.set(0, 0, 0);
    r.leftLeg.rotation.set(0, 0, 0);
    r.rightLeg.rotation.set(0, 0, 0);
    r.leftArm.rotation.z = 0.08;
    r.rightArm.rotation.z = -0.08;

    if (r.state === 'idle') {
      r.body.scale.y = 1 + breath * 0.025;
      r.body.position.y = this.bodyBaseY + breath * 0.025;
      r.head.rotation.y = Math.sin(r.phase * 0.36) * 0.08;
      if (def.body === 'slime') {
        const squash = 1 + Math.sin(r.phase * 1.4) * 0.08;
        r.body.scale.set(1 / squash, squash, 1 / squash);
      }
      if (def.body === 'spirit') {
        r.body.position.y = this.bodyBaseY + 0.13 + breath * 0.07;
        r.body.rotation.y = Math.sin(r.phase * 0.35) * 0.10;
      }
    } else if (r.state === 'chase') {
      const gait = moving ? 1 : 0.18;
      r.leftLeg.rotation.x = swing * 0.72 * gait;
      r.rightLeg.rotation.x = -swing * 0.72 * gait;
      r.leftArm.rotation.x = -swing * 0.52 * gait;
      r.rightArm.rotation.x = swing * 0.52 * gait;
      r.body.position.y = this.bodyBaseY + Math.abs(swing) * (moving ? 0.075 : 0.015);
      r.body.rotation.x = moving ? 0.08 : 0;
      r.head.rotation.y = -swing * 0.04;
      if (def.body === 'slime') {
        const squash = 1 + Math.abs(swing) * 0.14;
        r.body.scale.set(1 / squash, squash, 1 / squash);
        r.body.position.y = this.bodyBaseY + Math.abs(swing) * 0.08;
      }
      if (def.body === 'spirit') r.body.position.y = this.bodyBaseY + 0.15 + Math.abs(swing) * 0.07;
      if (def.body === 'elemental') r.body.rotation.y += dt * 1.2;
    } else if (r.state === 'windup') {
      const p = clamp(1 - r.timer / Math.max(0.01, r.windupDuration), 0, 1);
      const anticipation = smoothstep(p);
      r.body.rotation.x = -0.16 * anticipation;
      r.body.scale.set(1 + anticipation * 0.05, 1 - anticipation * 0.07, 1 + anticipation * 0.05);
      r.leftArm.rotation.x = -2.0 * anticipation;
      r.rightArm.rotation.x = -2.15 * anticipation;
      r.leftArm.rotation.z = 0.45 * anticipation;
      r.rightArm.rotation.z = -0.45 * anticipation;
      r.head.rotation.x = -0.13 * anticipation;
      if (def.behaviour === 'caster') {
        r.leftArm.rotation.x = -1.85 * anticipation;
        r.rightArm.rotation.x = -1.95 * anticipation;
        r.leftArm.rotation.z = 0.68 * anticipation;
        r.rightArm.rotation.z = -0.68 * anticipation;
        r.body.position.y = this.bodyBaseY + anticipation * 0.12;
      }
      if (def.body === 'dragon') {
        r.leftArm.rotation.x = -1.6 * anticipation;
        r.rightArm.rotation.x = -1.7 * anticipation;
      }
      if (def.body === 'beast' || def.body === 'dragon') {
        r.body.position.y = this.bodyBaseY - anticipation * 0.14;
        r.leftLeg.rotation.x = -0.24 * anticipation;
        r.rightLeg.rotation.x = -0.24 * anticipation;
      }
      if (def.body === 'slime') {
        r.body.scale.set(1 + anticipation * 0.22, 1 - anticipation * 0.28, 1 + anticipation * 0.22);
        r.body.position.y = this.bodyBaseY - anticipation * 0.06;
      }
      if (def.body === 'spider') {
        r.body.scale.set(1 + anticipation * 0.08, 1 - anticipation * 0.08, 1 + anticipation * 0.08);
        r.head.rotation.x = -0.22 * anticipation;
      }
    } else if (r.state === 'attack') {
      const p = clamp(1 - r.timer / Math.max(0.01, r.attackDuration), 0, 1);
      const strike = p < 0.45 ? smoothstep(p / 0.45) : 1 - smoothstep((p - 0.45) / 0.55);
      r.rightArm.rotation.x = lerp(-2.2, -0.18, strike);
      r.rightArm.rotation.z = lerp(-0.55, 0.42, strike);
      r.leftArm.rotation.x = lerp(-1.35, -0.45, strike);
      r.body.rotation.x = lerp(-0.18, 0.24, strike);
      r.visual.position.z = Math.sin(strike * Math.PI) * 0.38;
      r.body.position.y = this.bodyBaseY + Math.sin(strike * Math.PI) * 0.08;
      if (def.behaviour === 'caster') {
        r.leftArm.rotation.x = lerp(-1.9, -1.15, strike);
        r.rightArm.rotation.x = lerp(-2.0, -1.20, strike);
        r.body.rotation.x = lerp(-0.20, 0.16, strike);
      }
      if (def.body === 'beast' || def.body === 'dragon') {
        r.body.rotation.x = lerp(-0.3, 0.38, strike);
        r.leftLeg.rotation.x = lerp(-0.65, 0.45, strike);
        r.rightLeg.rotation.x = lerp(-0.65, 0.45, strike);
      } else if (def.body === 'slime') {
        r.body.scale.set(1 + strike * 0.14, 1 + strike * 0.5, 1 + strike * 0.14);
        r.body.position.y = this.bodyBaseY + Math.sin(strike * Math.PI) * 0.36;
      } else if (def.body === 'spider') {
        r.body.rotation.x = lerp(-0.1, 0.42, strike);
        r.leftArm.rotation.x = -0.9 + strike * 1.35;
        r.rightArm.rotation.x = -0.9 + strike * 1.35;
      }
    } else if (r.state === 'hurt') {
      const recoil = this.hurtFlash;
      r.body.rotation.x = -0.35 * recoil;
      r.body.rotation.z = Math.sin(r.phase * 5) * 0.05 * recoil;
      r.head.rotation.x = -0.24 * recoil;
      r.leftArm.rotation.x = 0.38 * recoil;
      r.rightArm.rotation.x = 0.42 * recoil;
      r.leftLeg.rotation.x = -0.13 * recoil;
      r.rightLeg.rotation.x = 0.15 * recoil;
      r.visual.position.z = -0.28 * recoil;
    } else if (r.state === 'dead') {
      r.group.rotation.z = Math.PI * 0.5;
      r.body.rotation.x = 0.15;
    }

    // Patas secundarias, alas, colas y fragmentos flotantes.
    this.extraLegs.forEach((limb) => {
      const wave = Math.sin(r.phase * 1.2 + limb.phase);
      limb.pivot.rotation.x = wave * 0.22;
      limb.pivot.rotation.z = Math.cos(r.phase * 0.8 + limb.phase) * 0.08;
    });
    this.wings.forEach((wing, index) => {
      const flap = Math.sin(r.phase * (r.state === 'chase' ? 4.6 : 1.8) + index * Math.PI);
      wing.rotation.x = flap * 0.32;
      wing.rotation.z = (index === 0 ? 1 : -1) * (0.16 + flap * 0.08);
    });
    this.tail.forEach((segment, index) => {
      segment.rotation.y = Math.sin(r.phase * 1.1 + index) * 0.18;
      segment.rotation.x = Math.sin(r.phase * 0.8) * 0.08;
    });
    this.orbiters.forEach((orbiter, index) => {
      const angle = r.phase * 0.7 + index * 1.257;
      const radius = index < 5 ? 0.72 : 0.50;
      orbiter.position.x = Math.cos(angle) * radius;
      orbiter.position.y = (index < 5 ? Math.sin(angle) * 0.48 : 0.12 + Math.sin(angle) * 0.08);
      orbiter.position.z = (index < 5 ? Math.sin(angle * 0.7) * 0.30 : 0.16);
      orbiter.rotation.y += dt * (1.2 + index * 0.08);
    });

    // Telegrafía por color y brillo de ojos, sin clonar materiales.
    if (r.state === 'windup') {
      const p = clamp(1 - r.timer / Math.max(0.01, r.windupDuration), 0, 1);
      this.bodyMaterial.emissive.setHex(def.accent);
      this.bodyMaterial.emissiveIntensity = 0.25 + p * 0.95;
      this.eyeMaterial.emissiveIntensity = 2.5 + p * 3.5;
    } else if (r.state === 'attack') {
      this.bodyMaterial.emissive.setHex(0xff4b35);
      this.bodyMaterial.emissiveIntensity = 0.65;
      this.eyeMaterial.emissiveIntensity = 4.2;
    } else if (this.hurtFlash > 0) {
      this.bodyMaterial.emissive.setHex(0xff2020);
      this.bodyMaterial.emissiveIntensity = this.hurtFlash * 0.95;
      this.eyeMaterial.emissiveIntensity = 3.2;
    } else {
      this.bodyMaterial.emissive.setHex(0x000000);
      this.bodyMaterial.emissiveIntensity = 0;
      this.eyeMaterial.emissiveIntensity = 2.15 + breath * 0.35;
    }

    if (this.aura) {
      const pulse = 1 + breath * (0.12 + this.bossPhase * 0.025);
      (this.aura.material as THREE.SpriteMaterial).opacity = (0.28 + this.bossPhase * 0.08) * (r.state === 'attack' ? 1.15 : 1);
      this.aura.scale.set((def.behaviour === 'boss' ? 2.8 : 1.25) * pulse, (def.behaviour === 'boss' ? 2.8 : 1.25) * pulse, 1);
    }

    if (r.healthBar) {
      const fill = r.healthBar.children[1] as THREE.Sprite;
      const pct = clamp(healthPct, 0, 1);
      fill.scale.x = 1.45 * Math.max(0.001, pct);
      fill.position.x = -0.725;
      r.healthBar.visible = pct < 0.999 || r.targeted;
      (fill.material as THREE.SpriteMaterial).color.setHex(pct > 0.55 ? 0xe45c67 : pct > 0.25 ? 0xf2a654 : 0xff4d62);
    }
  }
}
