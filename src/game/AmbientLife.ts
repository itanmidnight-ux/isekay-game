import { finishSurface } from '../render/TextureGen';
// ============================================================================
//  ISEKAI — Vida ambiental: animales, pájaros y vecinos que pasean
//
//  Da vida a las ciudades y los bosques: aldeanos que pasean, lobos
//  amistosos, ciervos, conejos, gallinas, zorros, jabalíes y aves que vuelan.
//  Todo usa geometría fusionada (1-2 draw calls por criatura) para no
//  castigar el rendimiento en Android.
// ============================================================================

import * as THREE from 'three';
import { box, cyl, cone, sph, mergedMesh, transform, type Part } from '../world/Build';
import { toon } from '../render/Materials';
import { loadGLB, playAnimation, GLB_ASSETS } from '../loaders/GLBLoader';
import { applyWildlifeDamage, WILDLIFE_HUNTING } from './WildlifeCombat';
import { resolveNpcStep } from './NpcMovement';
import { hasNpcLineOfSight } from './NpcCombat';

export type CreatureKind = 
  | 'deer' | 'rabbit' | 'wolf' | 'chicken' | 'cat' | 'bird' 
  | 'fox' | 'boar' | 'eagle' | 'squirrel';

export interface CreatureDef {
  kind: CreatureKind;
  body: number;
  accent: number;
  size: number;
  speed: number;
  /** Altura de la cabeza sobre el suelo. */
  headY: number;
  behavior: 'graze' | 'hunt' | 'flee' | 'fly' | 'scavenge';
  social: boolean; // Si se mueve en grupo
}

const DEFS: Record<CreatureKind, CreatureDef> = {
  deer: { kind: 'deer', body: 0x9a6a42, accent: 0xe8dcc0, size: 1.0, speed: 2.4, headY: 1.25, behavior: 'graze', social: true },
  rabbit: { kind: 'rabbit', body: 0xd8cbb8, accent: 0xf0e6dc, size: 0.42, speed: 3.2, headY: 0.42, behavior: 'graze', social: false },
  wolf: { kind: 'wolf', body: 0x7d8794, accent: 0xe4e9ef, size: 0.9, speed: 3.0, headY: 0.85, behavior: 'hunt', social: true },
  chicken: { kind: 'chicken', body: 0xf2ece0, accent: 0xd85a3a, size: 0.4, speed: 1.6, headY: 0.42, behavior: 'scavenge', social: true },
  cat: { kind: 'cat', body: 0x5a4a52, accent: 0xe8c37a, size: 0.38, speed: 2.2, headY: 0.34, behavior: 'hunt', social: false },
  bird: { kind: 'bird', body: 0x6a7a9a, accent: 0xe8c37a, size: 0.22, speed: 5.5, headY: 0.2, behavior: 'fly', social: true },
  fox: { kind: 'fox', body: 0xd87a3a, accent: 0xf2e8d0, size: 0.55, speed: 3.5, headY: 0.5, behavior: 'hunt', social: false },
  boar: { kind: 'boar', body: 0x4a3a2a, accent: 0x6a5a3a, size: 0.85, speed: 2.8, headY: 0.7, behavior: 'graze', social: true },
  eagle: { kind: 'eagle', body: 0x3a3a3a, accent: 0xf2e8c0, size: 0.35, speed: 8.0, headY: 0.25, behavior: 'fly', social: false },
  squirrel: { kind: 'squirrel', body: 0x8a6a3a, accent: 0xd8b88a, size: 0.25, speed: 4.0, headY: 0.22, behavior: 'scavenge', social: false },
};

interface Creature {
  def: CreatureDef;
  group: THREE.Group;
  body: THREE.Group;
  home: THREE.Vector3;
  target: THREE.Vector3;
  timer: number;
  phase: number;
  flying: boolean;
  height: number;
  flockId: number;
  alertLevel: number; // 0 = tranquilo, 1 = alerta, 2 = huyendo
  health: number;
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

export interface AmbientLifeOptions {
  groundY(x: number, z: number): number;
  /** Bioma actual: decide qué bichos aparecen. */
  biome(): string;
  /** ¿Está el jugador en una ciudad? */
  inTown(): boolean;
  collides?(x: number, z: number, radius: number): boolean;
}

export interface WildlifeStrikeResult {
  kind: CreatureKind;
  killed: boolean;
  xp: number;
  position: THREE.Vector3;
  drops: { id: string; qty: number }[];
}

export class AmbientLife {
  readonly group = new THREE.Group();
  private creatures: Creature[] = [];
  private opts: AmbientLifeOptions;
  private spawnTimer = 0;
  private maxCreatures = 18;
  private flockCounter = 0;

  constructor(scene: THREE.Scene, opts: AmbientLifeOptions) {
    this.opts = opts;
    scene.add(this.group);
  }

  /** Qué bichos hay en cada entorno. */
  private pool(): CreatureKind[] {
    const biome = this.opts.biome();
    if (this.opts.inTown()) return ['chicken', 'cat', 'rabbit', 'bird', 'squirrel'];
    if (biome === 'forest' || biome === 'temperate') return ['deer', 'rabbit', 'wolf', 'bird', 'cat', 'fox', 'boar', 'squirrel', 'eagle'];
    if (biome === 'snow') return ['wolf', 'rabbit', 'deer', 'bird', 'fox'];
    if (biome === 'desert') return ['rabbit', 'bird', 'cat', 'fox'];
    if (biome === 'mountain') return ['wolf', 'deer', 'bird', 'eagle', 'boar'];
    if (biome === 'swamp') return ['rabbit', 'wolf', 'bird', 'fox', 'boar'];
    return ['rabbit', 'bird', 'cat'];
  }

  private build(def: CreatureDef): Creature {
    const group = new THREE.Group();
    const body = new THREE.Group();
    const s = def.size;
    const parts: Part[] = [];

    if (def.kind === 'bird' || def.kind === 'eagle') {
      const wingSpan = def.kind === 'eagle' ? 0.45 : 0.32;
      parts.push(sph(0.09 * s, 0, 0, 0, def.body, 5));
      parts.push(sph(0.05 * s, 0.08 * s, 0.03 * s, 0, def.accent, 4));
      // Pico
      parts.push(cone(0.03 * s, 0.08 * s, 4, 0, 0.1 * s, 0.12 * s, def.kind === 'eagle' ? 0x8a6a3a : def.accent));
      // Alas como geometría separada para animación
      const wingL = new THREE.Group();
      const wingR = new THREE.Group();
      wingL.position.set(-0.08 * s, 0.02 * s, 0);
      wingR.position.set(0.08 * s, 0.02 * s, 0);
      wingL.add(this.createWing(wingSpan * s, def.body, -1));
      wingR.add(this.createWing(wingSpan * s, def.body, 1));
      body.add(wingL, wingR);
      body.userData.wings = [wingL, wingR];
      const mesh = mergedMesh(parts, finishSurface(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), 'fur'));
      mesh.castShadow = false;
      body.add(mesh);
    } else if (def.kind === 'rabbit') {
      // Cuerpo
      parts.push(sph(0.2 * s, 0, 0.22 * s, 0, def.body, 5));
      parts.push(sph(0.11 * s, 0, 0.38 * s, 0.08 * s, def.body, 5));
      // Orejas largas animadas
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.05 * s, 0.54 * s, 0.06 * s);
        ear.add(this.createEar(side, s, def.body));
        body.add(ear);
        body.userData.ears = body.userData.ears || [];
        body.userData.ears.push(ear);
      }
      // Cola
      parts.push(sph(0.04 * s, 0, 0.56 * s, 0.05 * s, def.accent, 4));
      // Patas traseras más grandes
      for (const side of [-1, 1]) {
        parts.push(cyl(0.03 * s, 0.035 * s, 0.18 * s, 4, side * 0.08 * s, -0.12 * s, -0.15 * s, def.body));
      }
      body.add(mergedMesh(parts));
    } else if (def.kind === 'chicken') {
      parts.push(sph(0.16 * s, 0, 0.2 * s, 0, def.body, 5));
      parts.push(sph(0.09 * s, 0, 0.34 * s, 0.06 * s, def.body, 5));
      parts.push(cone(0.05 * s, 0.09 * s, 4, 0, 0.44 * s, 0.09 * s, def.accent));
      // Cresta
      parts.push(box(0.04 * s, 0.06 * s, 0.03 * s, 0, 0.4 * s, 0.08 * s, def.accent));
      // Alas pequeñas
      for (const side of [-1, 1]) {
        parts.push(box(0.08 * s, 0.015 * s, 0.06 * s, side * 0.1 * s, 0.15 * s, 0, def.body));
      }
      // Patas
      for (const side of [-1, 1]) parts.push(cyl(0.015 * s, 0.015 * s, 0.12 * s, 4, side * 0.05 * s, 0.06 * s, 0, def.accent));
      body.add(mergedMesh(parts));
    } else {
      // Cuatro patas: ciervo, lobo, zorro, jabalí, gato
      const bodyLen = def.kind === 'deer' ? 0.95 : def.kind === 'boar' ? 0.8 : def.kind === 'wolf' ? 0.85 : def.kind === 'fox' ? 0.75 : 0.45;
      const legLen = def.kind === 'deer' ? 0.55 : def.kind === 'boar' ? 0.35 : def.kind === 'wolf' ? 0.48 : def.kind === 'fox' ? 0.4 : 0.3;
      
      // Torso
      parts.push(sph(0.26 * s, 0, 0.5 * s, 0, def.body, 6));
      parts.push(box(0.3 * s, 0.24 * s, bodyLen * s, 0, 0.52 * s, -0.1 * s, 0, def.body));
      
      // Cuello + cabeza
      const neckH = def.kind === 'deer' ? 0.62 : def.kind === 'boar' ? 0.25 : 0.3;
      parts.push(cyl(0.09 * s, 0.11 * s, neckH * s, 5, 0, (0.6 + neckH * 0.5) * s, bodyLen * 0.42 * s, def.body));
      parts.push(sph(0.15 * s, 0, (0.62 + neckH) * s, bodyLen * 0.52 * s, def.body, 6));
      // Hocico
      const snout = cone(0.08 * s, 0.18 * s, 6, 0, 0, 0, def.kind === 'boar' ? 0x6a4a2a : def.body);
      transform(snout.geo, 0, (0.62 + neckH + 0.05) * s, bodyLen * 0.6 * s, Math.PI / 2, 0, 0);
      parts.push(snout);
      // Nariz
      parts.push(sph(0.04 * s, 0, (0.62 + neckH + 0.15) * s, bodyLen * 0.62 * s, 0x2a1a1a, 5));
      // Orejas
      for (const side of [-1, 1]) {
        const ear = new THREE.Group();
        ear.position.set(side * 0.1 * s, (0.68 + neckH) * s, bodyLen * 0.5 * s);
        ear.add(this.createEar(side, s * 0.8, def.body));
        body.add(ear);
        body.userData.ears = body.userData.ears || [];
        body.userData.ears.push(ear);
      }
      
      // Cuernos de ciervo
      if (def.kind === 'deer') {
        for (const side of [-1, 1]) {
          const antler = new THREE.Group();
          antler.position.set(side * 0.07 * s, (0.78 + neckH) * s, bodyLen * 0.5 * s);
          antler.add(this.createAntler(side, s));
          body.add(antler);
        }
      }
      
      // Colmillos de jabalí
      if (def.kind === 'boar') {
        for (const side of [-1, 1]) {
          const tusk = cone(0.025 * s, 0.12 * s, 4, 0, 0, 0, 0xf0e8d8);
          transform(tusk.geo, side * 0.06 * s, (0.62 + neckH + 0.12) * s, bodyLen * 0.6 * s, Math.PI / 2, 0, 0);
          parts.push(tusk);
        }
      }
      
      // Patas articuladas (muslo + espinilla + pezuña)
      for (const side of [-1, 1]) for (const z of [-1, 1]) {
        const leg = new THREE.Group();
        leg.position.set(side * 0.16 * s, 0.21 * s, z * bodyLen * 0.32 * s);
        leg.add(this.createLeg(legLen * s, def.body, def.accent));
        body.add(leg);
        body.userData.legs = body.userData.legs || [];
        body.userData.legs.push({ leg, side, z, phase: (side < 0 ? Math.PI : 0) + (z < 0 ? Math.PI / 2 : 0) });
      }
      
      // Cola
      const tailH = def.kind === 'wolf' ? 0.3 : def.kind === 'fox' ? 0.45 : def.kind === 'deer' ? 0.15 : 0.12;
      const tail = new THREE.Group();
      tail.position.set(0, 0.56 * s, -bodyLen * 0.62 * s);
      tail.add(this.createTail(tailH * s, def.accent, def.kind));
      body.add(tail);
      body.userData.tail = tail;
      
      // Collar de lobo amistoso
      if (def.kind === 'wolf') {
        parts.push(cyl(0.2 * s, 0.2 * s, 0.07 * s, 8, 0, 0.68 * s, bodyLen * 0.44 * s, 0xd85a3a));
      }
      
      body.add(mergedMesh(parts));
    }

    group.add(body);
    group.userData.entityType = 'ambient';
    const creature = {
      def, group, body,
      home: new THREE.Vector3(),
      target: new THREE.Vector3(),
      timer: 0,
      phase: Math.random() * 6.28,
      flying: def.kind === 'bird' || def.kind === 'eagle',
      height: 0,
      flockId: 0,
      alertLevel: 0, useGLBAnimation: false,
      health: WILDLIFE_HUNTING[def.kind]?.hp ?? 1,
      mixer: undefined as THREE.AnimationMixer | undefined,
      currentAction: undefined as THREE.AnimationAction | undefined,
      glbAnimations: undefined as THREE.AnimationClip[] | undefined,
      glbModel: undefined as THREE.Group | undefined,
    };
    
    // Load GLB model for wolves
    if (def.kind === 'wolf') {
      this.loadWolfGLB(creature);
    }
    
    return creature;
  }

  private async loadWolfGLB(creature: Creature) {
    try {
      const glb = await loadGLB(GLB_ASSETS.direWolf);
      creature.useGLBAnimation = true;
      creature.mixer = glb.mixer;
      creature.glbAnimations = glb.animations;
      creature.glbModel = glb.scene;
      
      if (glb.mixer) {
        playAnimation(glb.mixer, glb.animations, 'Idle');
      }
      
      // Hide procedural body
      creature.body.visible = false;
      creature.group.add(glb.scene);
      glb.scene.position.y = 0;
      glb.scene.scale.setScalar(1.0);
    } catch (e) {
      console.warn('Failed to load wolf GLB, using procedural:', e);
    }
  }

  private createWing(span: number, color: number, side: number): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0,
      side * span, span * 0.25, 0,
      side * span * 0.68, -span, 0,
      0, -span * 0.22, 0,
    ], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 0.75, 0.7, 0, 0, 0.25], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, finishSurface(new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }), 'scales'));
  }

  private createEar(side: number, scale: number, color: number): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0,
      side * 0.05 * scale, 0.22 * scale, 0,
      side * 0.08 * scale, 0, 0,
    ], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 1, 0, 0, 1, 0], 2));
    geo.setIndex([0, 1, 2]);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, finishSurface(new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }), 'fabric'));
  }

  private createAntler(side: number, scale: number): THREE.Mesh {
    const points: number[] = [];
    const branches = 3;
    for (let b = 0; b < branches; b++) {
      const angle = (side < 0 ? -1 : 1) * (0.3 + b * 0.25);
      const len = 0.3 * scale * (1 - b * 0.2);
      points.push(0, 0, 0);
      points.push(Math.sin(angle) * len * 0.5, len * 0.7, Math.cos(angle) * len * 0.3);
      points.push(Math.sin(angle) * len, len, Math.cos(angle) * len * 0.5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const indices: number[] = [];
    for (let b = 0; b < branches; b++) {
      indices.push(b * 3, b * 3 + 1, b * 3 + 2);
    }
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, finishSurface(new THREE.MeshStandardMaterial({ color: 0xc8b898, side: THREE.DoubleSide }), 'fur'));
  }

  private createLeg(len: number, bodyColor: number, accentColor: number): THREE.Mesh {
    const parts: Part[] = [];
    parts.push(cyl(0.045, 0.05, len * 0.55, 4, 0, -len * 0.27, 0, bodyColor));
    parts.push(cyl(0.04, 0.045, len * 0.45, 4, 0, -len * 0.75, 0, bodyColor));
    parts.push(box(0.1, 0.06, 0.12, 0, -len, 0.03, accentColor));
    return mergedMesh(parts, finishSurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'fur'));
  }

  private createTail(len: number, color: number, kind: CreatureKind): THREE.Mesh {
    const geo = new THREE.ConeGeometry(0.06, len, 6);
    const mesh = new THREE.Mesh(geo, finishSurface(new THREE.MeshStandardMaterial({ color }), 'scales'));
    mesh.rotation.x = -Math.PI / 2;
    if (kind === 'fox') mesh.scale.set(1, 1.5, 1);
    return mesh;
  }

  /** Crea criaturas alrededor de un punto. */
  spawnAround(x: number, z: number, count: number) {
    const pool = this.pool();
    const flockId = this.flockCounter++;
    for (let i = 0; i < count; i++) {
      const kind = pool[Math.floor(Math.random() * pool.length)];
      const def = DEFS[kind];
      const a = Math.random() * Math.PI * 2;
      const r = 8 + Math.random() * 34;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      if (this.opts.collides?.(px, pz, 0.25)) continue;
      const creature = this.build(def);
      const gy = this.opts.groundY(px, pz);
      creature.home.set(px, gy, pz);
      creature.target.copy(creature.home);
      creature.height = (def.kind === 'bird' || def.kind === 'eagle') ? 4 + Math.random() * 6 : 0;
      creature.flockId = def.social ? flockId : -1;
      creature.group.position.set(px, gy + creature.height, pz);
      this.group.add(creature.group);
      this.creatures.push(creature);
    }
    while (this.creatures.length > this.maxCreatures) {
      const c = this.creatures.shift();
      if (c) this.group.remove(c.group);
    }
  }

  update(dt: number, playerPos: THREE.Vector3) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 5;
      this.spawnAround(playerPos.x, playerPos.z, 2);
    }
    for (let i = this.creatures.length - 1; i >= 0; i--) {
      const c = this.creatures[i];
      const d = c.group.position.distanceTo(playerPos);
      if (d > 150) {
        this.group.remove(c.group);
        this.creatures.splice(i, 1);
        continue;
      }
      
      // Update GLB animation mixer
      if (c.useGLBAnimation && c.mixer) {
        c.mixer.update(dt);
      }
      
      // IA de comportamiento según tipo
      const playerDist = d;
      const wasAlert = c.alertLevel > 0;
      
      // Detección del jugador
      if (playerDist < 8 && !c.flying && c.def.behavior !== 'hunt') {
        c.alertLevel = Math.min(2, c.alertLevel + dt * 2);
      } else if (playerDist > 15) {
        c.alertLevel = Math.max(0, c.alertLevel - dt * 0.5);
      }
      
      // Play GLB animations based on behavior
      if (c.useGLBAnimation && c.mixer && c.glbAnimations && c.glbAnimations.length > 0) {
        let targetAnim = 'Idle';
        if (c.flying && c.flockId >= 0) {
          targetAnim = 'Walk'; // Flying uses walk animation
        } else if (c.alertLevel >= 1.5 && c.def.behavior === 'graze') {
          targetAnim = 'Run'; // Fleeing
        } else if (c.def.behavior === 'hunt' && playerDist < 12 && c.def.kind === 'wolf') {
          targetAnim = 'Run'; // Hunting
        } else if (playerDist > 0.4) {
          targetAnim = 'Walk'; // Moving
        }
        if (c.currentAction?.getClip().name !== targetAnim) {
          c.currentAction = playAnimation(c.mixer, c.glbAnimations, targetAnim, THREE.LoopRepeat, 0.15) ?? undefined;
        }
      }
      
      // Comportamiento de manada para aves
      if (c.flying && c.flockId >= 0) {
        this.updateFlockBehavior(c, dt, playerPos);
      } else {
        c.timer -= dt;
        c.phase += dt * 4;
        
        if (c.timer <= 0) {
          if (c.alertLevel >= 1.5 && c.def.behavior === 'graze') {
            // Huir del jugador
            const away = c.group.position.clone().sub(playerPos).setY(0).normalize().multiplyScalar(15).add(c.group.position);
            c.target.set(away.x, 0, away.z);
            c.timer = 1 + Math.random() * 2;
          } else if (c.def.behavior === 'hunt' && playerDist < 12 && c.def.kind === 'wolf') {
            // Lobos pueden rodear al jugador
            const angle = Math.atan2(c.group.position.z - playerPos.z, c.group.position.x - playerPos.x) + (Math.random() - 0.5) * 1.5;
            c.target.set(playerPos.x + Math.cos(angle) * 6, 0, playerPos.z + Math.sin(angle) * 6);
            c.timer = 2 + Math.random() * 3;
          } else {
            // Comportamiento normal
            const a = Math.random() * Math.PI * 2;
            const r = 3 + Math.random() * 12;
            c.target.set(
              c.home.x + Math.cos(a) * r,
              0,
              c.home.z + Math.sin(a) * r,
            );
            c.timer = 2 + Math.random() * 5;
          }
        }
        
        const pos = c.group.position;
        const dx = c.target.x - pos.x;
        const dz = c.target.z - pos.z;
        const dist = Math.hypot(dx, dz);
        
        if (dist > 0.4) {
          const speed = c.def.speed * (c.alertLevel >= 1.5 ? 1.8 : 1) * (c.flying ? 1.4 : 1);
          if (!c.flying && this.opts.collides) {
            const [nextX, nextZ] = resolveNpcStep(pos.x, pos.z, c.target.x, c.target.z, speed * dt, c.flockId % 2 ? 1 : -1, this.opts.collides, c.def.size * 0.28);
            pos.x = nextX; pos.z = nextZ;
          } else {
            pos.x += (dx / dist) * speed * dt;
            pos.z += (dz / dist) * speed * dt;
          }
          c.body.rotation.y = Math.atan2(dx, dz);
        } else {
          // Pausa mirando alrededor
          if (Math.random() < dt * 0.6) c.body.rotation.y += (Math.random() - 0.5) * 1.2;
        }
        
        // Animación de patas/alas/cola
        this.animateCreature(c, dt);
      }
      
      // Posición Y
      if (c.flying) {
        c.group.position.y = this.opts.groundY(c.group.position.x, c.group.position.z) + c.height + Math.sin(c.phase * 0.4) * 0.8;
      } else {
        const gy = this.opts.groundY(c.group.position.x, c.group.position.z);
        c.group.position.y += (gy - c.group.position.y) * Math.min(1, 6 * dt);
      }
    }
  }

  /** Golpe de arma en arco frontal; la fauna herida huye y la presa deja botín físico. */
  strike(playerPos: THREE.Vector3, rotation: number, damage: number, range: number): WildlifeStrikeResult | undefined {
    if (this.opts.inTown()) return undefined;
    const forwardX = Math.sin(rotation), forwardZ = Math.cos(rotation);
    let best: Creature | undefined;
    let bestDistance = Infinity;
    for (const creature of this.creatures) {
      if (!WILDLIFE_HUNTING[creature.def.kind]) continue;
      const dx = creature.group.position.x - playerPos.x;
      const dz = creature.group.position.z - playerPos.z;
      const distance = Math.hypot(dx, dz);
      if (distance > range + creature.def.size || distance >= bestDistance) continue;
      if (distance > 0.01 && (dx * forwardX + dz * forwardZ) / distance < -0.15) continue;
      if (this.opts.collides && !hasNpcLineOfSight(playerPos.x, playerPos.z, creature.group.position.x, creature.group.position.z, this.opts.collides)) continue;
      best = creature;
      bestDistance = distance;
    }
    if (!best) return undefined;

    return this.damageCreature(best, damage, playerPos);
  }

  /** Impacto de flecha o proyectil contra una criatura del mundo. */
  strikeProjectile(projectile: THREE.Vector3, damage: number, radius = 0.5): WildlifeStrikeResult | undefined {
    if (this.opts.inTown()) return undefined;
    let nearest: Creature | undefined;
    let bestDistance = Infinity;
    for (const creature of this.creatures) {
      if (!WILDLIFE_HUNTING[creature.def.kind]) continue;
      const center = creature.group.position.clone().add(new THREE.Vector3(0, creature.def.headY * 0.55, 0));
      const distance = projectile.distanceTo(center);
      if (distance > radius + creature.def.size * 0.28 || distance >= bestDistance) continue;
      nearest = creature;
      bestDistance = distance;
    }
    return nearest ? this.damageCreature(nearest, damage, projectile) : undefined;
  }

  private damageCreature(creature: Creature, damage: number, fleeFrom: THREE.Vector3): WildlifeStrikeResult {
    const profile = WILDLIFE_HUNTING[creature.def.kind]!;
    const result = applyWildlifeDamage(creature.health, damage);
    creature.health = result.hp;
    const position = creature.group.position.clone();
    const drops = result.killed ? profile.drops
      .filter(drop => Math.random() <= drop.chance)
      .map(drop => ({ id: drop.id, qty: Math.floor(drop.min + Math.random() * (drop.max - drop.min + 1)) })) : [];
    if (result.killed) {
      this.group.remove(creature.group);
      this.creatures.splice(this.creatures.indexOf(creature), 1);
    } else {
      const away = creature.group.position.clone().sub(fleeFrom).setY(0).normalize().multiplyScalar(18).add(creature.group.position);
      creature.alertLevel = 2;
      creature.target.set(away.x, 0, away.z);
      creature.timer = 1.3;
    }
    return { kind: creature.def.kind, killed: result.killed, xp: result.killed ? profile.xp : 0, position, drops };
  }

  private updateFlockBehavior(c: Creature, dt: number, playerPos: THREE.Vector3) {
    c.phase += dt * 3;
    // Centro de la bandada
    let centerX = 0, centerZ = 0, count = 0;
    for (const other of this.creatures) {
      if (other.flockId === c.flockId && other !== c) {
        centerX += other.group.position.x;
        centerZ += other.group.position.z;
        count++;
      }
    }
    if (count > 0) {
      centerX /= count;
      centerZ /= count;
      // Cohesión + separación + alineación
      const dx = centerX - c.group.position.x;
      const dz = centerZ - c.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 3) {
        c.target.set(centerX, 0, centerZ);
      }
    }
    
    // Aleteo
    const wings = c.body.userData.wings as THREE.Group[] | undefined;
    if (wings) {
      const flap = 0.3 + Math.abs(Math.sin(c.phase * 8)) * 1.2;
      wings.forEach((wing, i) => {
        wing.rotation.x = (i === 0 ? 1 : -1) * flap * 0.8;
        wing.rotation.z = Math.sin(c.phase * 2 + i) * 0.2;
      });
    }
    
    // Vuelo circular alrededor del centro
    const orbitRadius = 8 + c.flockId * 0.5;
    const orbitAngle = c.phase * 0.3;
    c.target.set(
      (centerX || c.home.x) + Math.cos(orbitAngle) * orbitRadius,
      0,
      (centerZ || c.home.z) + Math.sin(orbitAngle) * orbitRadius
    );
    
    const pos = c.group.position;
    const dx = c.target.x - pos.x;
    const dz = c.target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.5) {
      const speed = c.def.speed * 1.4;
      pos.x += (dx / dist) * speed * dt;
      pos.z += (dz / dist) * speed * dt;
      c.body.rotation.y = Math.atan2(dx, dz);
    }
  }

  private animateCreature(c: Creature, dt: number) {
    // Skip procedural animation for GLB models
    if (c.useGLBAnimation) return;
    
    c.phase += dt * (c.alertLevel > 1 ? 8 : 4);
    const swing = Math.sin(c.phase);
    
    // Animar orejas
    const ears = c.body.userData.ears as THREE.Group[] | undefined;
    if (ears) {
      ears.forEach((ear, i) => {
        ear.rotation.x = Math.sin(c.phase * 2 + i) * 0.15;
        ear.rotation.z = Math.sin(c.phase * 1.5 + i) * 0.1;
      });
    }
    
    // Animar patas
    const legs = c.body.userData.legs as { leg: THREE.Group; side: number; z: number; phase: number }[] | undefined;
    if (legs) {
      legs.forEach(({ leg, side, z, phase }) => {
        const legSwing = Math.sin(c.phase * 1.5 + phase);
        const isMoving = c.group.position.distanceTo(c.target) > 0.4;
        if (isMoving) {
          leg.rotation.x = legSwing * 0.8 * (side * z < 0 ? 1 : -1);
        } else {
          leg.rotation.x *= 0.9;
        }
      });
    }
    
    // Animar cola
    const tail = c.body.userData.tail as THREE.Group | undefined;
    if (tail) {
      tail.rotation.y = Math.sin(c.phase * 1.2) * 0.3;
      tail.rotation.x = Math.sin(c.phase * 0.8) * 0.1;
    }
    
    // Bob del cuerpo
    c.body.position.y = Math.abs(swing) * (c.def.kind === 'deer' || c.def.kind === 'wolf' || c.def.kind === 'boar' ? 0.05 : 0.02);
  }

  dispose() {
    this.group.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.group.clear();
    this.creatures.length = 0;
  }
}
