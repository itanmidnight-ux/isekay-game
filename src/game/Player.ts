import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Appearance, PlayerSave, StatKey, WeaponType, SchoolKey } from '../data/types';
import { ITEM_BY_ID, ITEMS } from '../data/items';
import { glowSprite, toonGradient, surfaceDetail } from '../render/Materials';
import { clamp, damp, dampAngle, lerp, smoothstep } from '../core/MathUtils';
import { loadGLB, playAnimation, updateMixers, GLB_ASSETS } from '../loaders/GLBLoader';
import { EntityComponent, gameplayEntityStore } from '../core/ECS';

export interface PlayerRuntime {
  entityId: number;
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weapon?: THREE.Group;
  aura: THREE.Sprite;
  velocity: THREE.Vector3;
  grounded: boolean;
  vy: number;
  attackTimer: number;
  attackCooldown: number;
  dodgeTimer: number;
  invulnerable: number;
  slowTimer: number;
  slowFactor: number;
  skillDamageTimer: number;
  skillDamageMultiplier: number;
  skillDefenseTimer: number;
  skillDamageReduction: number;
  stamina: number;
  hitFlash: number;
  action: 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'dodge' | 'attack' | 'heavy' | 'cast' | 'hurt' | 'dead';
  /** Duración total del gesto de ataque actual (ataque, pesado o conjuro). */
  attackDuration: number;
  /** Tipo de gesto activo: attack, heavy o cast. */
  attackType: 'attack' | 'heavy' | 'cast';
  /** Tipo visual del arma equipada. */
  weaponType: string;
  /** Animation mixer for GLB models. */
  mixer?: THREE.AnimationMixer;
  /** Current animation action. */
  currentAction?: THREE.AnimationAction;
  /** Whether using procedural or GLB animation. */
  useGLBAnimation: boolean;
}

type ColoredPart = {
  geometry: THREE.BufferGeometry;
  color: number;
  matrix: THREE.Matrix4;
};

type ModelWeapon = WeaponType | 'shield';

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

/** Fusiona piezas estáticas por articulación y las pinta con colores por vértice. */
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
    if (!mergedPart.getAttribute('uv')) {
      mergedPart.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!mergedPart.getAttribute('normal')) mergedPart.computeVertexNormals();
    return mergedPart;
  });

  const merged = mergeGeometries(geometries, false);
  geometries.forEach((geometry) => geometry.dispose());
  if (!merged) throw new Error('No se pudo fusionar la geometría del personaje');
  merged.computeBoundingSphere();
  return merged;
}

/** Tela trapezoidal con origen en el cuello, para capas y capas traseras. */
function clothGeometry(topWidth: number, bottomWidth: number, height: number): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -topWidth / 2, 0, 0,
    topWidth / 2, 0, 0,
    -bottomWidth / 2, -height, 0,
    bottomWidth / 2, -height, 0,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
  geometry.setIndex([0, 2, 1, 1, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

/** Geometría de ala para demonios. */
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

export interface PlayerRoleVariant {
  race: 'humano' | 'elfo' | 'enano' | 'demonio' | 'semihumano' | 'espiritu';
  school?: SchoolKey;
  isKing?: boolean;
  isGuard?: boolean;
}

export class Player {
  readonly root = new THREE.Group();
  readonly runtime: PlayerRuntime;
  private appearance: Appearance;
  private variant: PlayerRoleVariant;
  private phase = 0;
  private breathPhase = 0;
  private model = new THREE.Group();
  private weaponGroups: THREE.Group[] = [];
  private leftForearm = new THREE.Group();
  private rightForearm = new THREE.Group();
  private leftLowerLeg = new THREE.Group();
  private rightLowerLeg = new THREE.Group();
  private cape = new THREE.Group();
  private hairPivots: THREE.Group[] = [];
  private bodyMaterial: THREE.MeshStandardMaterial;
  private eyeMaterial: THREE.MeshStandardMaterial;
  private magicMaterial: THREE.MeshStandardMaterial;
  private weaponType: ModelWeapon = 'sword';
  private weaponOnLeft = false;
  private attackDuration = 0.55;
  private attackType: 'attack' | 'heavy' | 'cast' = 'attack';
  private forcedAction?: PlayerRuntime['action'];
  private forcedActionTimer = 0;
  private glbModel?: THREE.Group;
  private glbAnimations: THREE.AnimationClip[] = [];

  /** Crea un Player con modelo GLB (Guild Guard). */
  static async createWithGLB(appearance: Appearance, variant: Partial<PlayerRoleVariant> = {}): Promise<Player> {
    const glb = await loadGLB(GLB_ASSETS.guildGuard);
    const player = new Player(appearance, { ...variant, isGuard: true });
    player.setGLBModel(glb);
    return player;
  }

  private setGLBModel(glb: { scene: THREE.Group; animations: THREE.AnimationClip[]; mixer: THREE.AnimationMixer | null }) {
    this.glbModel = glb.scene;
    this.glbAnimations = glb.animations;
    if (glb.mixer) {
      this.runtime.mixer = glb.mixer;
      this.runtime.useGLBAnimation = true;
      // Play idle by default
      playAnimation(glb.mixer, glb.animations, 'Idle');
    }
    // Hide procedural model
    this.model.visible = false;
    this.root.add(this.glbModel);
    this.glbModel.position.y = 0;
  }

  constructor(appearance: Appearance, variant: Partial<PlayerRoleVariant> = {}) {
    this.variant = {
      race: appearance.sex === 'neutral' ? 'humano' : 'humano',
      ...variant,
    };
    this.appearance = appearance;
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: surfaceDetail(),
      roughness: 0.77, metalness: 0.03,
      side: THREE.DoubleSide,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    finishSurface(this.bodyMaterial, 'skin');
    this.eyeMaterial = finishSurface(new THREE.MeshStandardMaterial({
      color: new THREE.Color(appearance.eyeColor),
      emissive: new THREE.Color(appearance.eyeColor),
      emissiveIntensity: 1.5,
      roughness: 0.32,
    }), 'skin');
    this.magicMaterial = finishSurface(new THREE.MeshStandardMaterial({
      color: 0x9fe8ff,
      emissive: 0x8fd8ff,
      emissiveIntensity: 0.25,
      roughness: 0.27,
    }), 'metal');

    const body = new THREE.Group();
    const head = new THREE.Group();
    let leftArm!: THREE.Group;
    let rightArm!: THREE.Group;
    let leftLeg!: THREE.Group;
    let rightLeg!: THREE.Group;
    const aura = glowSprite(0x8fd8ff, 1.5, 0.45);

    this.model.position.y = 0.88;
    this.root.add(this.model);
    this.model.add(body);

    const height = clamp(appearance.height, 0.85, 1.12);
    const build = clamp(appearance.build, 0.8, 1.2);
    const skin = new THREE.Color(appearance.skin).getHex();
    const hair = new THREE.Color(appearance.hairColor).getHex();
    const eye = new THREE.Color(appearance.eyeColor).getHex();
    const outfit = new THREE.Color(appearance.outfitColor).getHex();
    const leather = 0x4b3428;
    const armor = 0xa9b8ca;
    const dark = 0x25283a;
    const gold = 0xc08a4a;
    const royalBlue = 0x2a3a5a;
    const royalRed = 0x8a1a2a;
    const demonHorn = 0x2b1a3a;
    const demonWing = 0x3a1a2a;
    const beastEar = skin;
    const beastTail = hair;

    // Torso: pecho amplio, cintura marcada y faldón de la túnica.
    body.add(this.mesh([
      part(new THREE.CapsuleGeometry(0.255 * build, 0.43, 4, 10), outfit, [0, 0.18, 0], [0, 0, 0], [1.08, 1, 0.78]),
      part(new THREE.CylinderGeometry(0.22 * build, 0.175 * build, 0.23, 9), outfit, [0, -0.11, 0]),
      part(new THREE.ConeGeometry(0.35 * build, 0.48, 9), outfit, [0, -0.31, 0], [Math.PI, 0, 0], [1, 1, 0.76]),
      part(new THREE.BoxGeometry(0.39 * build, 0.11, 0.31 * build), leather, [0, -0.12, 0]),
      part(new THREE.BoxGeometry(0.13, 0.12, 0.055), armor, [0, -0.11, 0.175 * build]),
      part(new THREE.BoxGeometry(0.34 * build, 0.25, 0.07), armor, [0, 0.26, 0.20 * build], [-0.08, 0, 0], [1, 1, 1]),
      part(new THREE.TorusGeometry(0.16, 0.038, 5, 12), leather, [0, 0.48, 0], [Math.PI / 2, 0, 0]),
      part(new THREE.ConeGeometry(0.075, 0.2, 5), 0xd9c27b, [0, 0.48, 0.13], [Math.PI, 0, 0]),
      part(new THREE.BoxGeometry(0.035, 0.42, 0.025), 0xd9c27b, [0, 0.14, 0.245]),
      part(new THREE.SphereGeometry(0.026, 8, 6), 0xe8cf83, [0, 0.23, 0.27]),
      part(new THREE.SphereGeometry(0.026, 8, 6), 0xe8cf83, [0, 0.08, 0.27]),
    ]));

    // Capa/manopla real para reyes
    if (this.variant.isKing) {
      this.cape.position.set(0, 0.57, -0.20 * build);
      this.cape.add(this.mesh([
        part(clothGeometry(0.68 * build, 1.1 * build, 1.45), royalBlue),
        part(new THREE.BoxGeometry(0.70 * build, 0.08, 0.06), gold, [0, -0.03, 0]),
        part(new THREE.TorusGeometry(0.28, 0.04, 6, 12), gold, [0, 0.58, -0.04], [Math.PI / 2, 0, 0]),
      ]));
      body.add(this.cape);
    }

    // Cabeza anime, con mandíbula suave, ojos grandes y varios peinados.
    head.position.y = 0.84;
    body.add(head);
    head.add(this.mesh([
      part(new THREE.SphereGeometry(0.31, 14, 11), skin, [0, 0, 0], [0, 0, 0], [0.96, 1.08, 0.92]),
      part(new THREE.SphereGeometry(0.225, 10, 8), skin, [0, -0.13, 0.09], [0, 0, 0], [1, 0.72, 0.82]),
      part(new THREE.ConeGeometry(0.065, 0.15, 5), skin, [-0.285, -0.015, 0], [0, 0, -Math.PI / 2]),
      part(new THREE.ConeGeometry(0.065, 0.15, 5), skin, [0.285, -0.015, 0], [0, 0, Math.PI / 2]),
      part(new THREE.BoxGeometry(0.075, 0.012, 0.018), 0x8a4b4b, [0, -0.115, 0.278]),
      part(new THREE.SphereGeometry(0.071, 12, 9), 0xf7f4ef, [-0.115, 0.025, 0.263], [0, 0, 0], [1, 0.78, 0.28]),
      part(new THREE.SphereGeometry(0.071, 12, 9), 0xf7f4ef, [0.115, 0.025, 0.263], [0, 0, 0], [1, 0.78, 0.28]),
      part(new THREE.SphereGeometry(0.019, 9, 7), 0x141324, [-0.115, 0.025, 0.292], [0, 0, 0], [1, 0.85, 0.25]),
      part(new THREE.SphereGeometry(0.019, 9, 7), 0x141324, [0.115, 0.025, 0.292], [0, 0, 0], [1, 0.85, 0.25]),
      part(new THREE.SphereGeometry(0.026, 9, 7), skin, [0, -0.035, 0.286], [0, 0, 0], [0.75, 1, 0.65]),
      part(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, [0, 0.045, -0.01]),
    ]));

    // Orejas de elfo / bestia / demonio
    if (this.variant.race === 'elfo' || this.variant.race === 'semihumano') {
      for (const side of [-1, 1]) {
        head.add(this.mesh([
          part(new THREE.ConeGeometry(0.055, 0.18, 6), skin, [side * 0.28, 0.05, 0], [0, 0, side * -0.25]),
        ]));
      }
    }
    if (this.variant.race === 'demonio') {
      for (const side of [-1, 1]) {
        head.add(this.mesh([
          part(new THREE.ConeGeometry(0.105, 0.58, 6), demonHorn, [side * 0.18, 0.34, 0], [-0.12, 0, side * -0.38]),
        ]));
      }
    }

    // Ojos con iris y brillo mejorados (esclera, iris, pupila, brillo)
    const eyeParts: ColoredPart[] = [];
    const eyeGlowParts: ColoredPart[] = [];
    for (const side of [-1, 1]) {
      // Esclera blanca
      eyeParts.push(part(new THREE.SphereGeometry(0.065, 10, 8), 0xf7f4ef, [side * 0.115, 0.025, 0.268], [0, 0, 0], [1, 0.78, 0.32]));
      // Iris (color de ojos)
      eyeParts.push(part(new THREE.SphereGeometry(0.042, 10, 8), eye, [side * 0.115, 0.025, 0.288], [0, 0, 0], [1, 0.78, 0.32]));
      // Pupila negra
      eyeParts.push(part(new THREE.SphereGeometry(0.019, 9, 7), 0x141324, [side * 0.115, 0.025, 0.298], [0, 0, 0], [1, 0.85, 0.25]));
      // Brillo/cornea (pequeña esfera blanca delante)
      eyeGlowParts.push(part(new THREE.SphereGeometry(0.012, 6, 5), 0xffffff, [side * 0.112, 0.022, 0.305], [0, 0, 0], [0.6, 0.5, 0.4]));
      // Cejas
      eyeParts.push(part(new THREE.BoxGeometry(0.095, 0.025, 0.018), hair, [side * 0.115, 0.065, 0.292], [0, 0, side * -0.08]));
    }
    const eyeMesh = new THREE.Mesh(mergeColored(eyeParts), this.eyeMaterial);
    head.add(eyeMesh);
    // Brillo de ojos como mesh separado para mejor control
    const eyeGlowMaterial = finishSurface(new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.19, transparent: true, opacity: 0.82, depthWrite: false,
    }), 'water');
    const eyeGlowMesh = new THREE.Mesh(mergeColored(eyeGlowParts), eyeGlowMaterial);
    eyeGlowMesh.renderOrder = 10;
    head.add(eyeGlowMesh);
    this.buildHair(head, hair);

    // Corona real para reyes
    if (this.variant.isKing) {
      const crown = new THREE.Group();
      crown.position.set(0, 0.32, -0.02);
      const crownParts: ColoredPart[] = [
        part(new THREE.TorusGeometry(0.22, 0.035, 6, 16), gold, [0, 0, 0], [Math.PI / 2, 0, 0]),
        part(new THREE.TorusGeometry(0.18, 0.025, 5, 12), gold, [0, 0.09, 0], [Math.PI / 2, 0, 0]),
        part(new THREE.SphereGeometry(0.045, 8, 6), 0xffd44a, [0, 0.22, 0]),
      ];
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        crownParts.push(part(new THREE.ConeGeometry(0.035, 0.14, 4), gold, [Math.cos(angle) * 0.22, 0.15, Math.sin(angle) * 0.22], [0, 0, 0]));
      }
      crown.add(this.mesh(crownParts));
      head.add(crown);
    }

    // Alas de demonio
    if (this.variant.race === 'demonio') {
      for (const side of [-1, 1]) {
        const wing = new THREE.Group();
        wing.position.set(side * 0.34, 0.22, -0.22);
        wing.add(this.mesh([part(new THREE.BufferGeometry().copy(wingGeometry(0.92, 0.88)), demonWing, [side * 0.02, 0, 0], [0, 0, side * -0.08])]));
        body.add(wing);
      }
    }

    // Cola de bestia
    if (this.variant.race === 'semihumano' || this.variant.race === 'demonio') {
      const tailRoot = new THREE.Group();
      tailRoot.position.set(0, 0.02, -0.38);
      tailRoot.add(this.mesh([
        part(new THREE.ConeGeometry(0.09, 0.65, 7), beastTail, [0, 0.08, -0.3], [-Math.PI / 2, 0, 0]),
      ]));
      body.add(tailRoot);
      this.hairPivots.push(tailRoot); // Animar cola como cabello
    }

    // Hombreras para guardias
    if (this.variant.isGuard) {
      for (const side of [-1, 1]) {
        body.add(this.mesh([
          part(new THREE.BoxGeometry(0.18, 0.22, 0.28), armor, [side * 0.34, 0.35, 0], [0, 0, side * -0.08], [1, 1, 1]),
          part(new THREE.ConeGeometry(0.05, 0.18, 5), gold, [side * 0.42, 0.42, 0], [0, 0, side * -0.38]),
        ]));
      }
    }

    // Brazos articulados: hombro, manga, antebrazo, guante y hombrera.
    const makeArm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.355 * build, 0.55, 0);
      pivot.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.09 * build, 0.25, 3, 8), outfit, [0, -0.16, 0]),
        part(new THREE.SphereGeometry(0.135 * build, 9, 7), armor, [side * 0.015, 0.015, 0], [0, 0, side * -0.08], [1.15, 0.72, 1]),
        part(new THREE.ConeGeometry(0.055, 0.18, 5), armor, [side * 0.075, 0.09, 0], [0, 0, side * -0.38]),
      ]));
      const forearm = side < 0 ? this.leftForearm : this.rightForearm;
      forearm.position.set(0, -0.31, 0);
      forearm.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.073 * build, 0.19, 3, 8), outfit, [0, -0.11, 0]),
        part(new THREE.CapsuleGeometry(0.075 * build, 0.14, 3, 8), leather, [0, -0.24, 0]),
        part(new THREE.SphereGeometry(0.095, 8, 7), skin, [0, -0.36, 0], [0, 0, 0], [0.9, 1.05, 0.85]),
        part(new THREE.BoxGeometry(0.14 * build, 0.10, 0.10), leather, [0, -0.34, 0.025]),
      ]));
      pivot.add(forearm);
      body.add(pivot);
      return pivot;
    };

    // Piernas articuladas con muslo, espinilla y bota.
    const makeLeg = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.145 * build, -0.08, 0);
      pivot.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.105 * build, 0.28, 3, 8), dark, [0, -0.18, 0]),
      ]));
      const lower = side < 0 ? this.leftLowerLeg : this.rightLowerLeg;
      lower.position.set(0, -0.36, 0);
      lower.add(this.mesh([
        part(new THREE.CapsuleGeometry(0.09 * build, 0.25, 3, 8), dark, [0, -0.16, 0]),
        part(new THREE.BoxGeometry(0.205 * build, 0.17, 0.31), leather, [0, -0.34, 0.065]),
        part(new THREE.BoxGeometry(0.225 * build, 0.06, 0.33), armor, [0, -0.405, 0.07]),
      ]));
      pivot.add(lower);
      this.model.add(pivot);
      return pivot;
    };

    const la = makeArm(-1), ra = makeArm(1), ll = makeLeg(-1), rl = makeLeg(1);
    leftArm = la; rightArm = ra; leftLeg = ll; rightLeg = rl;

    // Capa trasera independiente: ondea con carrera, salto y ataques.
    this.cape.position.set(0, 0.57, -0.20 * build);
    this.cape.add(this.mesh([
      part(clothGeometry(0.48 * build, 0.78 * build, 1.12), outfit),
      part(new THREE.BoxGeometry(0.50 * build, 0.065, 0.05), leather, [0, -0.03, 0]),
    ]));
    body.add(this.cape);

    aura.position.set(0, -0.18, 0);
    this.model.add(aura);

    this.root.scale.setScalar(height);
    this.root.userData.entityType = 'player';

    const entityId = gameplayEntityStore.create(
      EntityComponent.Transform | EntityComponent.Velocity | EntityComponent.Health |
      EntityComponent.Faction | EntityComponent.AIState | EntityComponent.Renderable |
      EntityComponent.Collider | EntityComponent.Interactable | EntityComponent.Inventory | EntityComponent.Schedule,
    );
    gameplayEntityStore.faction[entityId] = 1;
    gameplayEntityStore.health[entityId] = 100;
    gameplayEntityStore.maxHealth[entityId] = 100;
    gameplayEntityStore.colliderRadius[entityId] = 0.42;
    this.runtime = {
      entityId,
      group: this.root, body, head, leftArm, rightArm, leftLeg, rightLeg,
      aura, velocity: new THREE.Vector3(), grounded: true, vy: 0,
      attackTimer: 0, attackCooldown: 0, dodgeTimer: 0, invulnerable: 0, slowTimer: 0, slowFactor: 1,
      skillDamageTimer: 0, skillDamageMultiplier: 1, skillDefenseTimer: 0, skillDamageReduction: 0,
      stamina: 100, hitFlash: 0, action: 'idle', attackDuration: 0.55,
      attackType: 'attack', weaponType: 'sword', useGLBAnimation: false,
    };
  }

  private mesh(parts: ColoredPart[], material: THREE.Material = this.bodyMaterial): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeColored(parts), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildHair(head: THREE.Group, hair: number) {
    const style = ((this.appearance.hairStyle % 5) + 5) % 5;
    const fringe = (x: number, y: number, z: number, rotation: number, height = 0.27) =>
      part(new THREE.ConeGeometry(0.095, height, 6), hair, [x, y, z], [rotation, 0, 0]);

    if (style === 0) {
      head.add(this.mesh([
        fringe(-0.12, 0.17, 0.245, -0.38),
        fringe(0.01, 0.19, 0.255, -0.12, 0.31),
        fringe(0.14, 0.16, 0.235, 0.16),
        part(new THREE.ConeGeometry(0.09, 0.26, 6), hair, [-0.24, 0.05, 0.03], [0, 0, 0.28]),
        part(new THREE.ConeGeometry(0.09, 0.26, 6), hair, [0.24, 0.05, 0.03], [0, 0, -0.28]),
      ]));
    } else if (style === 1) {
      const tail = new THREE.Group();
      tail.position.set(0, 0.02, -0.26);
      tail.add(this.mesh([
        part(new THREE.ConeGeometry(0.18, 0.82, 7), hair, [0, -0.32, -0.04], [-0.22, 0, 0]),
      ]));
      head.add(tail);
      this.hairPivots.push(tail);
    } else if (style === 2) {
      for (const side of [-1, 1]) {
        const tail = new THREE.Group();
        tail.position.set(side * 0.27, 0.03, -0.04);
        tail.add(this.mesh([
          part(new THREE.ConeGeometry(0.105, 0.72, 7), hair, [0, -0.28, 0], [0, 0, side * 0.18]),
          part(new THREE.ConeGeometry(0.07, 0.24, 6), hair, [side * 0.02, -0.57, 0], [0, 0, side * 0.18]),
        ]));
        head.add(tail);
        this.hairPivots.push(tail);
      }
    } else if (style === 3) {
      head.add(this.mesh([
        part(new THREE.SphereGeometry(0.32, 12, 9), hair, [0, -0.05, -0.075], [0, 0, 0], [1, 1.06, 0.58]),
        part(new THREE.ConeGeometry(0.10, 0.38, 6), hair, [-0.255, -0.10, 0.02], [0, 0, 0.17]),
        part(new THREE.ConeGeometry(0.10, 0.38, 6), hair, [0.255, -0.10, 0.02], [0, 0, -0.17]),
        fringe(-0.10, 0.16, 0.245, -0.32),
        fringe(0.10, 0.16, 0.245, 0.32),
      ]));
    } else {
      for (let i = -2; i <= 2; i++) {
        head.add(this.mesh([
          part(new THREE.ConeGeometry(0.085, 0.38, 6), hair, [i * 0.085, 0.22 + Math.abs(i) * -0.025, 0.02], [-0.18, 0, i * 0.08]),
        ]));
      }
      head.add(this.mesh([
        fringe(-0.12, 0.16, 0.24, -0.3),
        fringe(0.12, 0.16, 0.24, 0.3),
      ]));
    }
  }

  setAppearance(appearance: Appearance) { this.appearance = appearance; }

  equipWeapon(kind: string) {
    for (const group of this.weaponGroups) {
      group.removeFromParent();
      group.traverse((object) => {
        if ((object as THREE.Mesh).isMesh) (object as THREE.Mesh).geometry.dispose();
      });
    }
    this.weaponGroups = [];

    const item = ITEMS.find((candidate) => candidate.id === kind);
    let type: ModelWeapon = item?.weapon?.type ?? 'sword';
    if (item?.slot === 'offhand') type = 'shield';
    const supported: ModelWeapon[] = ['sword', 'greatsword', 'dual', 'dagger', 'bow', 'crossbow', 'staff', 'scythe', 'axe', 'hammer', 'spear', 'shield', 'fists', 'magic_blade'];
    if (!supported.includes(type)) type = 'sword';
    this.weaponType = type;
    this.weaponOnLeft = type === 'bow' || type === 'crossbow' || type === 'shield';

    const steel = 0xd7e2ef;
    const darkSteel = 0x667589;
    const wood = 0x70462e;
    const leather = 0x4b3428;
    const gold = 0xc08a4a;
    const magic = this.magicMaterial;

    if (type === 'bow') {
      const bow = new THREE.Group();
      bow.add(this.mesh([
        part(new THREE.TorusGeometry(0.40, 0.032, 6, 24, Math.PI * 1.34), wood, [0, -0.35, 0], [0, 0, -0.55]),
        part(new THREE.CylinderGeometry(0.012, 0.012, 0.76, 5), 0xe6dfc5, [0.19, -0.36, 0], [0, 0, -0.08]),
        part(new THREE.CylinderGeometry(0.045, 0.045, 0.25, 7), leather, [0, -0.35, 0]),
      ]));
      bow.position.set(0, -0.32, 0.08);
      bow.rotation.z = -0.12;
      this.leftForearm.add(bow);
      this.weaponGroups.push(bow);
      this.runtime.weapon = bow;
    } else if (type === 'crossbow') {
      const crossbow = new THREE.Group();
      crossbow.add(this.mesh([
        part(new THREE.BoxGeometry(0.10, 0.08, 0.72), wood, [0, -0.22, 0.12]),
        part(new THREE.BoxGeometry(0.52, 0.045, 0.08), darkSteel, [0, -0.22, 0.34]),
        part(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 5), 0xe6dfc5, [0, -0.22, 0.30], [0, 0, Math.PI / 2]),
        part(new THREE.BoxGeometry(0.09, 0.19, 0.09), wood, [0, -0.31, -0.08]),
      ]));
      crossbow.position.set(0, -0.35, 0.08);
      this.leftForearm.add(crossbow);
      this.weaponGroups.push(crossbow);
      this.runtime.weapon = crossbow;
    } else if (type === 'shield') {
      const shield = new THREE.Group();
      shield.add(this.mesh([
        part(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 12), wood, [0, 0, 0], [Math.PI / 2, 0, 0]),
        part(new THREE.TorusGeometry(0.30, 0.035, 6, 14), darkSteel, [0, 0, 0.045]),
        part(new THREE.SphereGeometry(0.10, 8, 6), gold, [0, 0, 0.08], [0, 0, 0], [1, 1, 0.55]),
      ]));
      shield.position.set(0, -0.35, 0.12);
      this.leftForearm.add(shield);
      this.weaponGroups.push(shield);
      this.runtime.weapon = shield;
    } else if (type === 'dual') {
      for (const side of [-1, 1]) {
        const dagger = this.makeDagger(steel, darkSteel, leather, gold);
        dagger.position.set(0, -0.35, 0.03);
        (side < 0 ? this.leftForearm : this.rightForearm).add(dagger);
        this.weaponGroups.push(dagger);
        if (side > 0) this.runtime.weapon = dagger;
      }
    } else if (type === 'dagger') {
      const dagger = this.makeDagger(steel, darkSteel, leather, gold);
      dagger.position.set(0, -0.35, 0.03);
      this.rightForearm.add(dagger);
      this.weaponGroups.push(dagger);
      this.runtime.weapon = dagger;
    } else if (type === 'fists') {
      for (const side of [-1, 1]) {
        const gauntlet = new THREE.Group();
        gauntlet.add(this.mesh([
          part(new THREE.BoxGeometry(0.15, 0.13, 0.14), darkSteel, [0, 0, 0]),
          part(new THREE.ConeGeometry(0.045, 0.18, 5), steel, [-0.05, 0.03, 0.10], [Math.PI / 2, 0, 0]),
          part(new THREE.ConeGeometry(0.045, 0.18, 5), steel, [0, 0.03, 0.10], [Math.PI / 2, 0, 0]),
          part(new THREE.ConeGeometry(0.045, 0.18, 5), steel, [0.05, 0.03, 0.10], [Math.PI / 2, 0, 0]),
        ]));
        gauntlet.position.set(0, -0.37, 0.03);
        (side < 0 ? this.leftForearm : this.rightForearm).add(gauntlet);
        this.weaponGroups.push(gauntlet);
        if (side > 0) this.runtime.weapon = gauntlet;
      }
    } else if (type === 'staff') {
      const staff = new THREE.Group();
      staff.add(this.mesh([
        part(new THREE.CylinderGeometry(0.035, 0.05, 1.45, 8), wood, [0, -0.18, 0]),
        part(new THREE.TorusGeometry(0.115, 0.022, 5, 12, Math.PI * 1.65), gold, [0, 0.48, 0], [0, 0, Math.PI / 2]),
        part(new THREE.ConeGeometry(0.04, 0.28, 6), wood, [-0.10, 0.42, 0], [0, 0, 0.62]),
        part(new THREE.ConeGeometry(0.04, 0.28, 6), wood, [0.10, 0.42, 0], [0, 0, -0.62]),
      ]));
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.105, 1), magic);
      orb.position.y = 0.51;
      staff.add(orb);
      staff.position.set(0, -0.30, 0.05);
      this.rightForearm.add(staff);
      this.weaponGroups.push(staff);
      this.runtime.weapon = staff;
    } else if (type === 'axe') {
      const axe = new THREE.Group();
      axe.add(this.mesh([
        part(new THREE.CylinderGeometry(0.035, 0.045, 1.05, 7), wood, [0, -0.22, 0]),
        part(new THREE.BoxGeometry(0.38, 0.28, 0.08), steel, [0.13, -0.66, 0], [0, 0, -0.08]),
        part(new THREE.ConeGeometry(0.16, 0.22, 4), steel, [0.34, -0.66, 0], [0, 0, -Math.PI / 2]),
        part(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 8), darkSteel, [0, -0.66, 0]),
      ]));
      axe.position.set(0, -0.30, 0.05);
      this.rightForearm.add(axe);
      this.weaponGroups.push(axe);
      this.runtime.weapon = axe;
    } else if (type === 'hammer') {
      const hammer = new THREE.Group();
      hammer.add(this.mesh([
        part(new THREE.CylinderGeometry(0.045, 0.055, 1.05, 7), wood, [0, -0.22, 0]),
        part(new THREE.BoxGeometry(0.34, 0.29, 0.34), darkSteel, [0, -0.72, 0]),
        part(new THREE.BoxGeometry(0.38, 0.10, 0.38), steel, [0, -0.72, 0]),
      ]));
      hammer.position.set(0, -0.30, 0.05);
      this.rightForearm.add(hammer);
      this.weaponGroups.push(hammer);
      this.runtime.weapon = hammer;
    } else if (type === 'spear') {
      const spear = new THREE.Group();
      spear.add(this.mesh([
        part(new THREE.CylinderGeometry(0.026, 0.035, 1.62, 7), wood, [0, -0.16, 0]),
        part(new THREE.ConeGeometry(0.09, 0.32, 6), steel, [0, -0.92, 0], [Math.PI, 0, 0]),
        part(new THREE.CylinderGeometry(0.052, 0.052, 0.08, 8), gold, [0, -0.70, 0]),
      ]));
      spear.position.set(0, -0.30, 0.05);
      this.rightForearm.add(spear);
      this.weaponGroups.push(spear);
      this.runtime.weapon = spear;
    } else if (type === 'scythe') {
      const scythe = new THREE.Group();
      scythe.add(this.mesh([
        part(new THREE.CylinderGeometry(0.033, 0.045, 1.48, 7), darkSteel, [0, -0.18, 0]),
        part(new THREE.TorusGeometry(0.43, 0.045, 6, 18, Math.PI * 0.72), steel, [0, 0.47, 0], [0, 0, Math.PI * 0.78]),
      ]));
      scythe.position.set(0, -0.30, 0.05);
      this.rightForearm.add(scythe);
      this.weaponGroups.push(scythe);
      this.runtime.weapon = scythe;
    } else {
      const greatsword = type === 'greatsword';
      const magicBlade = type === 'magic_blade';
      const bladeLength = greatsword ? 1.28 : 0.92;
      const sword = new THREE.Group();
      sword.add(this.mesh([
        part(new THREE.BoxGeometry(0.085, bladeLength, 0.13), magicBlade ? 0x9fe8ff : steel, [0, -0.61, 0]),
        part(new THREE.ConeGeometry(0.085, 0.22, 4), magicBlade ? 0x9fe8ff : steel, [0, -0.61 - bladeLength / 2 - 0.08, 0], [0, 0, Math.PI]),
        part(new THREE.BoxGeometry(0.32, 0.075, 0.22), gold, [0, -0.12, 0]),
        part(new THREE.CylinderGeometry(0.042, 0.047, 0.28, 7), leather, [0, 0.04, 0]),
        part(new THREE.SphereGeometry(0.065, 8, 6), gold, [0, 0.19, 0]),
      ]));
      sword.position.set(0, -0.30, 0.05);
      sword.rotation.z = 0.08;
      this.rightForearm.add(sword);
      this.weaponGroups.push(sword);
      this.runtime.weapon = sword;
    }

    this.runtime.weaponType = this.weaponType;
  }

  private makeDagger(steel: number, darkSteel: number, leather: number, gold: number) {
    const dagger = new THREE.Group();
    dagger.add(this.mesh([
      part(new THREE.BoxGeometry(0.065, 0.52, 0.11), steel, [0, -0.34, 0]),
      part(new THREE.ConeGeometry(0.065, 0.15, 4), steel, [0, -0.66, 0], [0, 0, Math.PI]),
      part(new THREE.BoxGeometry(0.20, 0.05, 0.16), darkSteel, [0, -0.06, 0]),
      part(new THREE.CylinderGeometry(0.035, 0.04, 0.19, 7), leather, [0, 0.045, 0]),
      part(new THREE.SphereGeometry(0.045, 7, 5), gold, [0, 0.15, 0]),
    ]));
    return dagger;
  }

  /** Permite a otros sistemas imponer un gesto breve sin cambiar la interfaz existente. */
  setAction(action: PlayerRuntime['action'], duration = 0) {
    this.forcedAction = action;
    this.forcedActionTimer = duration;
    if (action === 'cast') {
      this.runtime.attackType = 'cast';
      this.runtime.attackDuration = duration || 0.8;
    }
  }

  playAction(type: 'attack' | 'heavy' | 'cast', duration: number) {
    const runtime = this.runtime;
    runtime.attackTimer = runtime.attackDuration = duration;
    runtime.attackType = this.attackType = type;
    this.attackDuration = duration;
    if (runtime.mixer && runtime.useGLBAnimation) {
      const name = type === 'cast' ? 'Cast' : type === 'heavy' && this.glbAnimations.some(clip => clip.name === 'HeavyAttack') ? 'HeavyAttack' : 'Attack';
      runtime.currentAction?.fadeOut(0.1);
      runtime.currentAction = playAnimation(runtime.mixer, this.glbAnimations, name, THREE.LoopOnce, 0.1) ?? undefined;
    }
  }

  playCast(duration = 0.8) {
    this.playAction('cast', duration);
    this.setAction('cast', duration);
  }

  update(dt: number, moving: boolean, sprinting: boolean) {
    const r = this.runtime;
    this.breathPhase += dt * 2.25;
    r.mixer?.update(dt);

    r.hitFlash = Math.max(0, r.hitFlash - dt);
    r.invulnerable = Math.max(0, r.invulnerable - dt);
    r.attackCooldown = Math.max(0, r.attackCooldown - dt);
    if (r.attackTimer > 0) r.attackTimer = Math.max(0, r.attackTimer - dt);
    if (r.dodgeTimer > 0) r.dodgeTimer = Math.max(0, r.dodgeTimer - dt);
    if (this.forcedActionTimer > 0) {
      this.forcedActionTimer = Math.max(0, this.forcedActionTimer - dt);
      if (this.forcedActionTimer === 0 && this.forcedAction !== 'dead') this.forcedAction = undefined;
    }

    let action: PlayerRuntime['action'] = moving ? (sprinting ? 'run' : 'walk') : 'idle';
    if (!r.grounded) action = r.vy > 0 ? 'jump' : 'fall';
    if (r.dodgeTimer > 0) action = 'dodge';
    if (r.attackTimer > 0) action = this.attackType;
    if (r.hitFlash > 0) action = 'hurt';
    if (this.forcedAction) action = this.forcedAction;
    
    // Play GLB locomotion animations
    if (r.useGLBAnimation && r.mixer && this.glbAnimations.length > 0) {
      const prevAction = r.currentAction?.getClip().name;
      let targetAnim = '';
      if (action === 'run') targetAnim = 'Run';
      else if (action === 'walk') targetAnim = 'Walk';
      else if (action === 'idle') targetAnim = 'Idle';
      else if (action === 'dodge') targetAnim = 'Dodge';
      else if (action === 'hurt') targetAnim = 'Hit';
      else if (action === 'dead') targetAnim = 'Death';
      
      if (targetAnim && prevAction !== targetAnim) {
        r.currentAction = playAnimation(r.mixer, this.glbAnimations, targetAnim, targetAnim === 'Death' ? THREE.LoopOnce : THREE.LoopRepeat, 0.15) ?? undefined;
      }
    }
    
    r.action = action;

    const locomotionSpeed = action === 'run' ? 13 : action === 'walk' ? 9 : action === 'dodge' ? 4 : 2.4;
    this.phase += dt * locomotionSpeed;
    const swing = Math.sin(this.phase);
    const bob = action === 'run' ? Math.abs(swing) * 0.075 : action === 'walk' ? Math.abs(swing) * 0.042 : 0;
    const breath = Math.sin(this.breathPhase);

    this.model.position.y = 0.88 + bob;
    this.model.position.z = 0;
    this.model.rotation.set(0, 0, 0);
    this.model.scale.set(1, 1, 1);
    r.body.position.set(0, 0, 0);
    r.body.rotation.set(0, 0, 0);
    r.body.scale.set(1, 1 + breath * 0.008, 1);
    r.head.rotation.set(0, 0, 0);
    r.leftArm.rotation.set(0, 0, 0);
    r.rightArm.rotation.set(0, 0, 0);
    r.leftArm.rotation.z = 0.07;
    r.rightArm.rotation.z = -0.07;
    r.leftLeg.rotation.set(0, 0, 0);
    r.rightLeg.rotation.set(0, 0, 0);
    this.leftForearm.rotation.set(0, 0, 0);
    this.rightForearm.rotation.set(0, 0, 0);
    this.leftLowerLeg.rotation.set(0, 0, 0);
    this.rightLowerLeg.rotation.set(0, 0, 0);

    if (action === 'idle') {
      r.leftArm.rotation.x = -0.04 + breath * 0.025;
      r.rightArm.rotation.x = -0.04 - breath * 0.025;
      r.leftArm.rotation.z = 0.10;
      r.rightArm.rotation.z = -0.10;
      r.head.rotation.y = Math.sin(this.breathPhase * 0.38) * 0.045;
    } else if (action === 'walk' || action === 'run') {
      const amplitude = action === 'run' ? 0.92 : 0.62;
      r.leftLeg.rotation.x = swing * amplitude;
      r.rightLeg.rotation.x = -swing * amplitude;
      this.leftLowerLeg.rotation.x = Math.max(0, -swing) * (action === 'run' ? 0.85 : 0.48);
      this.rightLowerLeg.rotation.x = Math.max(0, swing) * (action === 'run' ? 0.85 : 0.48);
      r.leftArm.rotation.x = -swing * amplitude * 0.78;
      r.rightArm.rotation.x = swing * amplitude * 0.78;
      r.leftArm.rotation.z = 0.12;
      r.rightArm.rotation.z = -0.12;
      this.leftForearm.rotation.x = -0.12 - Math.max(0, swing) * 0.12;
      this.rightForearm.rotation.x = -0.12 - Math.max(0, -swing) * 0.12;
      r.body.rotation.x = action === 'run' ? 0.13 : 0.055;
      r.body.rotation.y = swing * 0.035;
      r.head.rotation.y = -swing * 0.025;
    } else if (action === 'jump') {
      r.leftLeg.rotation.x = -0.42; r.rightLeg.rotation.x = 0.18;
      this.leftLowerLeg.rotation.x = 0.65; this.rightLowerLeg.rotation.x = 0.2;
      r.leftArm.rotation.x = -1.12; r.rightArm.rotation.x = -1.25;
      r.leftArm.rotation.z = 0.35; r.rightArm.rotation.z = -0.35;
      r.body.rotation.x = -0.08;
    } else if (action === 'fall') {
      r.leftLeg.rotation.x = 0.18; r.rightLeg.rotation.x = -0.28;
      this.leftLowerLeg.rotation.x = 0.32; this.rightLowerLeg.rotation.x = 0.48;
      r.leftArm.rotation.x = -0.65; r.rightArm.rotation.x = -0.72;
      r.leftArm.rotation.z = 0.55; r.rightArm.rotation.z = -0.55;
      r.body.rotation.x = 0.08;
    } else if (action === 'dodge') {
      const p = clamp(1 - r.dodgeTimer / 0.42, 0, 1);
      const roll = smoothstep(p);
      this.model.rotation.x = -Math.PI * 2 * roll;
      this.model.position.y = 0.88 + Math.sin(p * Math.PI) * 0.28;
      r.body.rotation.x = 0.38;
      r.leftLeg.rotation.x = 1.05; r.rightLeg.rotation.x = 0.88;
      this.leftLowerLeg.rotation.x = 1.15; this.rightLowerLeg.rotation.x = 1.05;
      r.leftArm.rotation.x = 1.18; r.rightArm.rotation.x = 1.18;
      r.leftArm.rotation.z = 0.45; r.rightArm.rotation.z = -0.45;
    } else if (action === 'attack' || action === 'heavy') {
      this.poseAttack(action === 'heavy');
    } else if (action === 'cast') {
      this.poseCast();
    } else if (action === 'hurt') {
      const recoil = r.hitFlash / 0.22;
      r.body.rotation.x = -0.22 * recoil;
      this.model.position.y -= recoil * 0.08;
      r.body.rotation.z = Math.sin(this.breathPhase * 4) * 0.035 * recoil;
      r.head.rotation.x = -0.20 * recoil;
      r.leftArm.rotation.x = 0.42 * recoil; r.rightArm.rotation.x = 0.38 * recoil;
      r.leftArm.rotation.z = 0.38 * recoil; r.rightArm.rotation.z = -0.38 * recoil;
      r.leftLeg.rotation.x = -0.10 * recoil; r.rightLeg.rotation.x = 0.12 * recoil;
    } else if (action === 'dead') {
      this.model.rotation.x = -Math.PI / 2;
      this.model.position.y = 0.42;
      r.body.rotation.x = 0.18;
      r.leftArm.rotation.x = 0.45; r.rightArm.rotation.x = 0.45;
      r.leftLeg.rotation.x = 0.18; r.rightLeg.rotation.x = -0.12;
    }

    // Capa y mechones: respuesta secondary animation basada en velocidad y tiempo.
    const clothSpeed = action === 'run' ? 0.30 : action === 'walk' ? 0.16 : action === 'jump' || action === 'fall' ? 0.24 : 0.04;
    this.cape.rotation.x = clothSpeed + Math.sin(this.phase * 0.72) * clothSpeed * 0.34;
    this.cape.rotation.z = Math.sin(this.phase * 0.48) * clothSpeed * 0.42;
    this.cape.position.z = -0.20 * clamp(this.appearance.build, 0.8, 1.2) - (action === 'run' ? 0.05 : 0);
    this.hairPivots.forEach((pivot, index) => {
      pivot.rotation.x = -clothSpeed * (0.55 + index * 0.08) + Math.sin(this.phase * 0.8 + index) * 0.04;
      pivot.rotation.z = Math.sin(this.phase * 0.6 + index * 1.7) * clothSpeed * 0.22;
    });

    // Flash de daño sobre el material compartido: no clona materiales ni crea draw calls extra.
    const flash = r.hitFlash / 0.22;
    this.bodyMaterial.emissive.setHex(flash > 0 ? 0xff3038 : 0x000000);
    this.bodyMaterial.emissiveIntensity = flash * 0.85;
    this.eyeMaterial.emissiveIntensity = 1.35 + (action === 'cast' ? 0.9 : 0) + breath * 0.08;

    const auraPulse = 1.25 + breath * 0.13 + (action === 'run' ? 0.12 : 0);
    r.aura.scale.set(auraPulse, auraPulse, 1);
    (r.aura.material as THREE.SpriteMaterial).opacity = action === 'cast' ? 0.72 : 0.34 + flash * 0.25;
    this.magicMaterial.emissiveIntensity = action === 'cast' ? 2.2 : this.weaponType === 'staff' ? 0.75 : 0.25;
  }

  private poseAttack(heavy: boolean) {
    const r = this.runtime;
    const p = clamp(1 - r.attackTimer / Math.max(0.01, r.attackDuration), 0, 1);
    const windupEnd = heavy ? 0.42 : 0.30;
    const strikeEnd = heavy ? 0.68 : 0.58;

    if (p < windupEnd) {
      const t = smoothstep(p / windupEnd);
      r.rightArm.rotation.x = lerp(-0.18, heavy ? -2.55 : -2.25, t);
      r.rightArm.rotation.z = lerp(-0.08, heavy ? -1.18 : -0.92, t);
      r.body.rotation.y = lerp(0, heavy ? -0.55 : -0.38, t);
      r.body.rotation.x = lerp(0, heavy ? -0.10 : -0.04, t);
      r.leftArm.rotation.x = lerp(-0.05, -0.55, t);
      r.leftArm.rotation.z = lerp(0.08, 0.38, t);
    } else if (p < strikeEnd) {
      const t = smoothstep((p - windupEnd) / (strikeEnd - windupEnd));
      r.rightArm.rotation.x = lerp(heavy ? -2.55 : -2.25, heavy ? -0.20 : -0.28, t);
      r.rightArm.rotation.z = lerp(heavy ? -1.18 : -0.92, heavy ? 1.12 : 0.96, t);
      r.body.rotation.y = lerp(heavy ? -0.55 : -0.38, heavy ? 0.62 : 0.48, t);
      r.body.rotation.x = lerp(heavy ? -0.10 : -0.04, heavy ? 0.23 : 0.16, t);
      r.leftArm.rotation.x = lerp(-0.55, 0.18, t);
      this.model.position.z = Math.sin(t * Math.PI) * (heavy ? 0.34 : 0.20);
      r.leftLeg.rotation.x = lerp(0, -0.18, t); r.rightLeg.rotation.x = lerp(0, 0.32, t);
    } else {
      const t = smoothstep((p - strikeEnd) / (1 - strikeEnd));
      r.rightArm.rotation.x = lerp(heavy ? -0.20 : -0.28, -0.10, t);
      r.rightArm.rotation.z = lerp(heavy ? 1.12 : 0.96, -0.08, t);
      r.body.rotation.y = lerp(heavy ? 0.62 : 0.48, 0, t);
      r.body.rotation.x = lerp(heavy ? 0.23 : 0.16, 0, t);
      r.leftArm.rotation.x = lerp(0.18, -0.05, t);
      this.model.position.z = lerp(heavy ? 0.34 : 0.20, 0, t);
    }

    const accent = Math.sin(Math.PI * clamp(p, 0, 1));
    if (this.weaponType === 'spear') {
      const thrust = Math.sin(Math.PI * clamp((p - 0.15) / 0.64, 0, 1));
      r.rightArm.rotation.set(-1.05 - thrust * 0.57, 0.18, -0.25);
      r.leftArm.rotation.set(-0.82 - thrust * 0.58, -0.16, 0.34);
      r.body.rotation.y = -0.31 * accent;
    } else if (this.weaponType === 'hammer' || this.weaponType === 'axe' || this.weaponType === 'greatsword') {
      r.rightArm.rotation.z *= 0.38;
      r.leftArm.rotation.x = r.rightArm.rotation.x * 0.85;
      r.leftArm.rotation.z = 0.46 * accent;
      r.body.rotation.x *= 1.5;
    } else if (this.weaponType === 'dual') {
      r.leftArm.rotation.x = r.rightArm.rotation.x * 0.78;
      r.leftArm.rotation.z = -r.rightArm.rotation.z * 0.8;
    } else if (this.weaponType === 'fists') {
      const extension = p < windupEnd ? -smoothstep(p / windupEnd) : p < strikeEnd ? lerp(-1, 1, smoothstep((p - windupEnd) / (strikeEnd - windupEnd))) : lerp(1, 0, smoothstep((p - strikeEnd) / (1 - strikeEnd)));
      r.rightArm.rotation.x = -1.15 + extension * 1.20;
      r.rightArm.rotation.z = -0.12;
      r.body.rotation.y = extension * 0.42;
    } else if (this.weaponType === 'bow' || this.weaponType === 'crossbow') {
      const draw = p < windupEnd ? -smoothstep(p / windupEnd) : p < strikeEnd ? lerp(-1, 1, smoothstep((p - windupEnd) / (strikeEnd - windupEnd))) : lerp(1, 0, smoothstep((p - strikeEnd) / (1 - strikeEnd)));
      r.leftArm.rotation.x = -1.42;
      r.leftArm.rotation.z = 0.28;
      r.rightArm.rotation.x = -1.30 + draw * 0.20;
      r.rightArm.rotation.z = -0.72 - draw * 0.18;
      r.body.rotation.y = -0.12;
    }
  }

  private poseCast() {
    const r = this.runtime;
    const p = clamp(1 - r.attackTimer / Math.max(0.01, r.attackDuration), 0, 1);
    const raise = p < 0.42 ? smoothstep(p / 0.42) : 1;
    const release = p < 0.42 ? 0 : smoothstep((p - 0.42) / 0.32);
    r.leftArm.rotation.x = lerp(-0.15, -1.65, raise) + release * 0.42;
    r.rightArm.rotation.x = lerp(-0.15, -1.55, raise) + release * 0.38;
    r.leftArm.rotation.z = lerp(0.10, 0.62, raise) - release * 0.16;
    r.rightArm.rotation.z = lerp(-0.10, -0.58, raise) + release * 0.14;
    this.leftForearm.rotation.x = -0.22; this.rightForearm.rotation.x = -0.22;
    r.body.rotation.x = lerp(0, -0.10, raise) + release * 0.13;
    r.head.rotation.x = -0.08 * raise;
    r.leftLeg.rotation.x = -0.08 * raise; r.rightLeg.rotation.x = 0.10 * raise;
  }

  turnTo(angle: number, dt: number) {
    this.root.rotation.y = dampAngle(this.root.rotation.y, angle, 14, dt);
  }

  damageFlash() {
    this.runtime.hitFlash = 0.22;
    this.bodyMaterial.emissive.setHex(0xff3038);
    this.bodyMaterial.emissiveIntensity = 0.9;
  }
}

export function maxHp(save: PlayerSave) {
  return 90 + save.stats.vit * 12 + save.level * 8 + (save.equipped.armor ? 20 : 0);
}
export function maxMp(save: PlayerSave) {
  return 35 + save.stats.wis * 8 + save.stats.int * 4 + save.level * 3;
}
export function attackPower(save: PlayerSave, weaponDamage = 10) {
  const scaling = save.stats.str + save.stats.dex;
  return weaponDamage + scaling * 1.65 + save.level * 1.8;
}
/** Faster weapons shorten recovery for both normal and committed attacks. */
export function weaponAttackCooldown(speed: number, heavy = false, ranged = false) {
  const safeSpeed = Number.isFinite(speed) ? Math.max(0.5, Math.min(2, speed)) : 1;
  const base = ranged ? (heavy ? 1.08 : 0.72) : (heavy ? 0.9 : 0.4);
  return base / safeSpeed;
}
export function physicalDamage(save: PlayerSave, amount: number, defense = 0) {
  const armor = (['armor', 'helmet', 'gloves', 'boots', 'offhand'] as const)
    .reduce((total, slot) => total + (ITEM_BY_ID.get(save.equipped[slot]?.id ?? '')?.armor ?? 0), 0);
  return Math.max(1, Math.round(amount * (100 / (100 + defense + armor + save.stats.vit * 1.4))));
}
/** Passive training and matching elemental armor attenuate non-physical attacks. */
export function elementalDamageMultiplier(save: PlayerSave, element: string) {
  if (!element || element === 'physical') return 1;
  let resistance = save.passives?.includes('pasiva_resistencia') ? 0.2 : 0;
  for (const slot of ['armor', 'helmet', 'gloves', 'boots', 'offhand'] as const) {
    const item = ITEM_BY_ID.get(save.equipped[slot]?.id ?? '');
    if (item?.element === element) resistance += 0.08;
  }
  return 1 - Math.min(0.5, resistance);
}
/** Blocked damage multiplier. A weapon guard works, while real shields scale with their armor. */
export function blockDamageMultiplier(shieldArmor: number) {
  const armor = Number.isFinite(shieldArmor) ? Math.max(0, Math.min(72, shieldArmor)) : 0;
  return armor > 0 ? Math.max(0.12, 0.3 - armor * 0.0025) : 0.55;
}
export function xpNeeded(level: number) { return Math.floor(80 + level * 45 + level * level * 8); }
export function statBonus(stats: Record<StatKey, number>, key: StatKey) { return stats[key] ?? 0; }
