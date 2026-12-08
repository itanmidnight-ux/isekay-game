import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import type { EnemyDef, ItemDef, SkillDef } from '../data/types';
import { SKILLS } from '../data/skills';
import { Enemy } from './Enemy';
import { bus } from '../core/Bus';
import { AudioSystem } from '../systems/Audio';
import { gameplayEntityStore } from '../core/ECS';
import { enemyAttackWindup, enemyAttackDash, enemyAttackImpact, enemyAttackStyle, enemyBossPhase, enemyImpactRange } from '../systems/EnemyAttacks';
import { hasNpcLineOfSight } from './NpcCombat';
import { resolveNpcStep } from './NpcMovement';
import { enemyCanSeeByFacing, nearestVisibleEnemyTarget } from './EnemyTargeting';

function combatLight(color: THREE.ColorRepresentation, opacity = 1) {
  return finishSurface(new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 1.25, roughness: 0.36,
    transparent: opacity < 1, opacity, depthWrite: opacity === 1,
  }), 'metal');
}

export interface CombatHooks {
  playerPosition(): THREE.Vector3;
  playerRotation(): number;
  playerAimDirection?(): THREE.Vector3;
  playerDamage(amount: number, element?: string): void;
  playerDash?(distance: number): boolean;
  playerBuff?(skill: SkillDef): boolean;
  playerStatus?(status: 'slow', duration: number, factor: number): void;
  onEnemyKilled(def: EnemyDef, position: THREE.Vector3 | undefined, skillId: string | undefined, credit: CombatCredit): void;
  onDamage(amount: number, critical: boolean, position: THREE.Vector3, element?: string, source?: CombatCredit): void;
  onSkillUse?(skillId: string, hit: boolean, killed: boolean): void;
  groundHeight?(x: number, z: number): number;
  collides?(x: number, z: number, radius: number): boolean;
  onWildlifeHit?(position: THREE.Vector3, damage: number, radius: number): boolean;
  combatTargets?(): readonly CombatTarget[];
}

export interface CombatTarget {
  id: string;
  position: THREE.Vector3;
  alive(): boolean;
  receiveDamage?(amount: number, element: string): void;
}

type EnemyTargetRef = CombatTarget | { id: 'player'; position: THREE.Vector3; alive(): boolean; receiveDamage?: never };

export type CombatCredit = 'player' | 'party' | 'world';

export function getsAdventurerKillRewards(credit: CombatCredit) {
  return credit !== 'world';
}

export function resolveCombatCredit(contributions: { player: number; party: number; world: number }, maxHp: number): CombatCredit {
  const adventurerDamage = contributions.player + contributions.party;
  return adventurerDamage >= Math.max(1, maxHp * 0.1)
    ? contributions.party > 0 ? 'party' : 'player'
    : 'world';
}

interface EnemyProjectile {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  damage: number;
  element: string;
  life: number;
  targetId: string;
  status?: { type: 'slow'; duration: number; factor: number };
}

interface AllyProjectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  target: Enemy;
  damage: number;
  element: string;
  life: number;
}

interface PlayerSkillProjectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  damage: number;
  element: string;
  skillId?: string;
  life: number;
  aoeRadius: number;
  crit: boolean;
}

interface SummonedAlly {
  skillId: string;
  group: THREE.Group;
  life: number;
  attackCooldown: number;
  damage: number;
  element: string;
}

export class CombatSystem {
  readonly enemies: Enemy[] = [];
  private hooks: CombatHooks;
  private audio: AudioSystem;
  private scene: THREE.Scene;
  private attackFx: THREE.Object3D[] = [];
  private projectiles: EnemyProjectile[] = [];
  private allyProjectiles: AllyProjectile[] = [];
  private skillProjectiles: PlayerSkillProjectile[] = [];
  private summons: SummonedAlly[] = [];
  private cooldown = 0;
  private readonly enemyTargets = new Map<number, { id: string; until: number }>();
  private enemyDecisionClock = 0;
  private readonly playerTarget: EnemyTargetRef = { id: 'player', position: new THREE.Vector3(), alive: () => true };

  constructor(scene: THREE.Scene, audio: AudioSystem, hooks: CombatHooks) {
    this.scene = scene;
    this.audio = audio;
    this.hooks = hooks;
  }

  spawn(def: EnemyDef, position: THREE.Vector3) {
    const enemy = new Enemy(def, position);
    this.enemies.push(enemy);
    this.scene.add(enemy.runtime.group);
    return enemy;
  }

  clearEnemies() {
    for (const e of this.enemies) {
      this.scene.remove(e.runtime.group);
      gameplayEntityStore.destroy(e.runtime.entityId);
    }
    this.enemies.length = 0;
    this.enemyTargets.clear();
    for (const fx of this.attackFx) this.scene.remove(fx);
    this.attackFx.length = 0;
    for (const p of this.projectiles) this.disposeProjectile(p);
    this.projectiles.length = 0;
    for (const p of this.allyProjectiles) this.disposeAllyProjectile(p);
    this.allyProjectiles.length = 0;
    for (const projectile of this.skillProjectiles) this.disposeSkillProjectile(projectile);
    this.skillProjectiles.length = 0;
    for (const summon of this.summons) this.disposeSummon(summon);
    this.summons.length = 0;
  }

  nearestEnemy(position: THREE.Vector3, maxDistance = 3.5) {
    let best: Enemy | undefined;
    let bd = maxDistance * maxDistance;
    for (const e of this.enemies) {
      if (e.runtime.hp <= 0) continue;
      const d = e.runtime.group.position.distanceToSquared(position);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  melee(player: PlayerLike, power: number, range = 3.2, heavy = false, attackCooldown = heavy ? 0.8 : 0.38) {
    if (this.cooldown > 0) return false;
    this.cooldown = Math.max(0.05, attackCooldown);
    this.audio.swing(heavy);
    const origin = this.hooks.playerPosition();
    const forward = new THREE.Vector3(Math.sin(this.hooks.playerRotation()), 0, Math.cos(this.hooks.playerRotation()));
    let hit = false;
    let killed = false;
    for (const enemy of this.enemies) {
      if (enemy.runtime.hp <= 0) continue;
      const to = enemy.runtime.group.position.clone().sub(origin);
      to.y = 0;
      const distance = to.length();
      if (distance > range + enemy.runtime.def.scale) continue;
      if (distance > 0.1 && to.normalize().dot(forward) < (heavy ? 0.25 : -0.15)) continue;
      if (this.hooks.collides && !hasNpcLineOfSight(origin.x, origin.z, enemy.runtime.group.position.x, enemy.runtime.group.position.z, this.hooks.collides)) continue;
      const crit = Math.random() < 0.12 + (player.crit || 0) / 500;
      const damage = Math.max(1, Math.round(power * (crit ? 1.8 : 1) * (0.9 + Math.random() * 0.25)));
      if (this.damageEnemy(enemy, damage, 'physical', crit, 'golpe_basico')) killed = true;
      hit = true;
    }
    this.spawnSlash(origin.clone().add(forward.clone().multiplyScalar(1.2)), forward, heavy ? 0xffb36b : 0xbceeff);
    if (hit) {
      this.audio.hit();
      this.hooks.onSkillUse?.('golpe_basico', true, killed);
    }
    return hit;
  }

  /** Disparo físico de arco/ballesta. La dirección sigue el centro de la cámara. */
  shootWeapon(power: number, range: number, element = 'physical', charged = false) {
    const origin = this.hooks.playerPosition().clone().add(new THREE.Vector3(0, 1.35, 0));
    const direction = this.hooks.playerAimDirection?.().clone().normalize()
      ?? new THREE.Vector3(Math.sin(this.hooks.playerRotation()), 0, Math.cos(this.hooks.playerRotation()));
    const speed = 42;
    const color = element === 'fire' ? 0xff7540 : element === 'nature' ? 0x75cf62 : 0xd8c49a;
    const arrow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.024, 0.78, 5),
      combatLight(color),
    );
    arrow.position.copy(origin);
    arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    this.scene.add(arrow);
    const velocity = direction.multiplyScalar(speed);
    const travel = Math.max(0.1, Math.max(1, range) / speed);
    this.skillProjectiles.push({ mesh: arrow, velocity, damage: Math.max(1, Math.round(power * (charged ? 1.65 : 1))), element,
      life: travel, aoeRadius: 0, crit: Math.random() < 0.08 });
    this.audio.swing(charged);
    return true;
  }

  cast(skill: SkillDef, player: PlayerLike, power: number) {
    const origin = this.hooks.playerPosition();
    const color = skill.element === 'fire' ? 0xff6a2a : skill.element === 'ice' ? 0x9fe8ff : skill.element === 'lightning' ? 0xffe14a : skill.element === 'dark' ? 0x8a4dff : 0x8fd8ff;
    this.audio.cast(skill.element);
    let hit = false;
    let killed = false;
    if (skill.kind === 'dash') {
      const moved = this.hooks.playerDash?.(Math.min(4.5, 2.2 + skill.range * 0.7)) ?? false;
      this.spawnOrb(origin.clone().add(new THREE.Vector3(0, 0.8, 0)), color, 0.8);
      this.hooks.onSkillUse?.(skill.id, moved, false);
      return moved;
    }
    if (skill.kind === 'summon') {
      this.spawnSummon(skill, Math.max(1, Math.round(power * skill.power)));
      this.hooks.onSkillUse?.(skill.id, true, false);
      return true;
    }
    if (skill.kind === 'projectile') {
      this.launchSkillProjectile(skill, player, power, origin, color);
      return true;
    }
    if (skill.kind === 'heal' || skill.kind === 'buff') {
      if (skill.kind === 'heal') player.heal?.(Math.round(power * skill.power));
      else if (skill.tags?.includes('debuff')) {
        for (const enemy of this.enemies) {
          if (enemy.runtime.hp > 0 && enemy.runtime.group.position.distanceTo(origin) <= skill.range) {
            enemy.runtime.exposedTimer = Math.max(enemy.runtime.exposedTimer, skill.duration ?? 8);
            hit = true;
          }
        }
      } else hit = this.hooks.playerBuff?.(skill) ?? true;
      this.spawnOrb(origin.clone().add(new THREE.Vector3(0, 1, 0)), color);
      this.hooks.onSkillUse?.(skill.id, hit || skill.kind === 'heal', false);
      return hit || skill.kind === 'heal';
    }
    const isArea = skill.kind === 'aoe' || skill.kind === 'ultimate';
    const targets = isArea ? this.enemies : [this.nearestEnemy(origin, skill.range)].filter(Boolean) as Enemy[];
    const maxRadius = skill.radius ?? skill.range ?? 6;
    for (const enemy of targets) {
      if (!enemy || enemy.runtime.hp <= 0) continue;
      const d = enemy.runtime.group.position.distanceTo(origin);
      if (isArea && d > maxRadius) continue;
      if (!isArea && d > skill.range) continue;
      const crit = Math.random() < 0.08 + (player.crit || 0) / 700;
      const damage = Math.max(1, Math.round(power * skill.power * (crit ? 1.7 : 1)));
      if (this.damageEnemy(enemy, damage, skill.element, crit, skill.id)) killed = true;
      hit = true;
    }
    this.spawnOrb(origin.clone().add(new THREE.Vector3(0, 1.2, 0)), color, isArea ? Math.min(4.5, maxRadius * 0.65) : 1.2);
    if (hit) this.audio.hit();
    this.hooks.onSkillUse?.(skill.id, hit, killed);
    return hit;
  }

  /** Ataque de guardias y aliados; usa las mismas muertes, drops y recompensas. */
  guardStrike(enemy: Enemy, amount: number) {
    if (enemy.runtime.hp > 0) this.damageEnemy(enemy, Math.max(1, Math.round(amount)), 'physical', false, undefined, 'world');
  }

  private spawnSummon(skill: SkillDef, damage: number) {
    const existing = this.summons.find(summon => summon.skillId === skill.id);
    if (existing) {
      existing.life = Math.max(existing.life, skill.duration ?? 16);
      existing.damage = damage;
      return;
    }
    const color = skill.element === 'dark' ? 0x9863ff : skill.element === 'fire' ? 0xff7540 : 0x75e69a;
    const body = finishSurface(new THREE.MeshStandardMaterial({ color, roughness: 0.72, emissive: color, emissiveIntensity: 0.2 }), 'wood');
    const accent = finishSurface(new THREE.MeshStandardMaterial({ color: 0xd8ffbd, emissive: color, emissiveIntensity: 0.5 }), 'fabric');
    const group = new THREE.Group();
    group.name = `summon-${skill.id}`;
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.5, 3, 7), body);
    torso.rotation.x = Math.PI / 2;
    torso.position.y = 0.62;
    group.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 9, 7), body);
    head.position.set(0, 0.75, 0.4);
    group.add(head);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 5), accent);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.68, 0.65);
    group.add(nose);
    for (const x of [-0.17, 0.17]) for (const z of [-0.23, 0.28]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.28, 2, 4), body);
      leg.position.set(x, 0.25, z);
      group.add(leg);
    }
    const position = this.hooks.playerPosition();
    const x = position.x + 1.2;
    group.position.set(x, this.hooks.groundHeight?.(x, position.z) ?? position.y, position.z);
    this.scene.add(group);
    this.summons.push({ skillId: skill.id, group, life: skill.duration ?? 16, attackCooldown: 0.5, damage, element: skill.element });
  }

  private updateSummons(dt: number, playerPosition: THREE.Vector3) {
    for (let i = this.summons.length - 1; i >= 0; i--) {
      const summon = this.summons[i];
      summon.life -= dt;
      summon.attackCooldown = Math.max(0, summon.attackCooldown - dt);
      if (summon.life <= 0) {
        this.disposeSummon(summon);
        this.summons.splice(i, 1);
        continue;
      }
      const root = summon.group.position;
      const target = this.nearestEnemy(root, 14);
      const direction = (target?.runtime.group.position ?? playerPosition).clone().sub(root);
      direction.y = 0;
      const distance = direction.length();
      if (distance > (target ? 1.55 : 2.6)) {
        direction.normalize();
        const speed = target ? 4.2 : 5;
        const nextX = root.x + direction.x * speed * dt;
        const nextZ = root.z + direction.z * speed * dt;
        if (!this.hooks.collides?.(nextX, nextZ, 0.28)) { root.x = nextX; root.z = nextZ; }
        summon.group.rotation.y = Math.atan2(direction.x, direction.z);
      } else if (target && summon.attackCooldown <= 0) {
        this.damageEnemy(target, summon.damage, summon.element, false, summon.skillId, 'party');
        summon.attackCooldown = 1.3;
        this.audio.hit();
      }
      root.y = this.hooks.groundHeight?.(root.x, root.z) ?? root.y;
      if (summon.life < 1) summon.group.scale.setScalar(Math.max(0.05, summon.life));
    }
  }

  private disposeSummon(summon: SummonedAlly) {
    this.scene.remove(summon.group);
    summon.group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => material.dispose());
    });
  }

  companionStrike(enemy: Enemy, amount: number, element: string, ranged: boolean, origin: THREE.Vector3) {
    if (enemy.runtime.hp <= 0) return false;
    if (!ranged) {
      this.audio.swing(false);
      this.damageEnemy(enemy, Math.max(1, Math.round(amount)), element, false, undefined, 'party');
      this.audio.hit();
      return true;
    }
    const from = origin.clone();
    from.y += 1.45;
    const aimPoint = enemy.runtime.group.position.clone().add(new THREE.Vector3(0, 1, 0));
    const direction = aimPoint.sub(from).normalize();
    const color = element === 'fire' ? 0xff7540 : element === 'dark' ? 0xa96cff : 0x8bdcff;
    const geometry = element === 'physical'
      ? new THREE.CylinderGeometry(0.035, 0.035, 0.72, 5)
      : new THREE.IcosahedronGeometry(0.22, 1);
    const material = combatLight(color);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    this.scene.add(mesh);
    this.allyProjectiles.push({ mesh, velocity: direction.multiplyScalar(element === 'physical' ? 24 : 15), target: enemy,
      damage: Math.max(1, Math.round(amount)), element, life: 1.8 });
    if (element === 'physical') this.audio.swing(false); else this.audio.cast(element);
    return true;
  }

  private damageEnemy(enemy: Enemy, amount: number, element: string, crit = false, skillId?: string, credit: CombatCredit = 'player'): boolean {
    const def = enemy.runtime.def;
    let damage = amount;
    if (def.weak === element) damage = Math.round(damage * 1.5);
    if (def.resist === element) damage = Math.round(damage * 0.55);
    if (enemy.runtime.exposedTimer > 0) damage = Math.round(damage * 1.3);
    const contributions = enemy.runtime.combatContributions ??= { player: 0, party: 0, world: 0 };
    contributions[credit] += damage;
    enemy.runtime.hp = Math.max(0, enemy.runtime.hp - damage);
    enemy.runtime.state = 'hurt';
    enemy.runtime.timer = 0.18;
    this.hooks.onDamage(damage, crit, enemy.runtime.group.position.clone(), element, credit);

    // Alerta de manada: si el enemigo recibe daño, llama a aliados cercanos.
    for (const ally of this.enemies) {
      if (ally !== enemy && ally.runtime.hp > 0 && ally.runtime.state === 'idle') {
        if (ally.runtime.group.position.distanceToSquared(enemy.runtime.group.position) < 18 * 18) {
          ally.runtime.state = 'chase';
        }
      }
    }

    if (enemy.runtime.hp <= 0) {
      enemy.runtime.state = 'dead';
      enemy.runtime.group.rotation.z = Math.PI / 2;
      this.audio.explode();
      const pos = enemy.runtime.group.position.clone();
      bus.emit('kill', { id: def.id, position: pos, skillId });
      this.hooks.onEnemyKilled(def, pos, skillId, resolveCombatCredit(contributions, enemy.runtime.maxHp));
      this.enemyTargets.delete(enemy.runtime.entityId);
      return true;
    }
    return false;
  }

  private launchSkillProjectile(skill: SkillDef, player: PlayerLike, power: number, origin: THREE.Vector3, color: number) {
    const from = origin.clone().add(new THREE.Vector3(0, 1.2, 0));
    const target = this.nearestEnemy(origin, skill.range);
    const aim = target?.runtime.group.position.clone().add(new THREE.Vector3(0, 1, 0))
      ?? from.clone().add(new THREE.Vector3(Math.sin(this.hooks.playerRotation()), 0, Math.cos(this.hooks.playerRotation())).multiplyScalar(skill.range));
    const velocity = aim.sub(from).normalize().multiplyScalar(skill.element === 'physical' ? 34 : 19);
    const physical = skill.element === 'physical';
    const geometry = physical
      ? new THREE.CylinderGeometry(0.035, 0.035, 0.68, 5)
      : new THREE.IcosahedronGeometry(0.2, 1);
    const material = combatLight(color);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), velocity.clone().normalize());
    this.scene.add(mesh);
    const speed = velocity.length();
    const travel = target ? from.distanceTo(target.runtime.group.position) / speed : skill.range / speed;
    this.skillProjectiles.push({
      mesh, velocity, damage: Math.max(1, Math.round(power * skill.power)), element: skill.element,
      skillId: skill.id, life: Math.max(0.15, travel + 0.14), aoeRadius: skill.radius ?? 0,
      crit: Math.random() < 0.08 + (player.crit || 0) / 700,
    });
  }

  private updateSkillProjectiles(dt: number) {
    for (let i = this.skillProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.skillProjectiles[i];
      projectile.life -= dt;
      const travel = projectile.velocity.length() * dt;
      const steps = Math.max(1, Math.ceil(travel / 0.25));
      const stepDt = dt / steps;
      let impacted = false;
      let killed = false;
      let masteryAwarded = false;
      for (let step = 0; step < steps && !impacted; step++) {
        projectile.mesh.position.addScaledVector(projectile.velocity, stepDt);
        impacted = this.hooks.collides?.(projectile.mesh.position.x, projectile.mesh.position.z, 0.08) ?? false;
        if (!impacted && this.hooks.onWildlifeHit) {
          const wildlifeHit = this.hooks.onWildlifeHit(projectile.mesh.position, projectile.damage, 0.42);
          impacted = wildlifeHit;
          if (wildlifeHit && projectile.skillId) this.hooks.onSkillUse?.(projectile.skillId, true, false);
          masteryAwarded ||= wildlifeHit;
        }
        if (!impacted) {
          for (const enemy of this.enemies) {
            if (enemy.runtime.hp <= 0) continue;
            const hitRadius = 0.62 + enemy.runtime.def.scale * 0.22;
            const center = enemy.runtime.group.position.clone().add(new THREE.Vector3(0, 1, 0));
            if (projectile.mesh.position.distanceToSquared(center) > hitRadius * hitRadius) continue;
            const targets = projectile.aoeRadius > 0
              ? this.enemies.filter(candidate => candidate.runtime.hp > 0 && candidate.runtime.group.position.distanceToSquared(enemy.runtime.group.position) <= projectile.aoeRadius * projectile.aoeRadius)
              : [enemy];
            for (const target of targets) {
              if (this.damageEnemy(target, projectile.damage, projectile.element, projectile.crit, projectile.skillId)) killed = true;
              if (projectile.element === 'ice') {
                target.runtime.slowTimer = Math.max(target.runtime.slowTimer, 2.6);
                target.runtime.slowFactor = Math.min(target.runtime.slowFactor, 0.62);
              }
            }
            impacted = true;
            this.audio.hit();
            if (projectile.skillId) this.hooks.onSkillUse?.(projectile.skillId, true, killed);
            masteryAwarded = true;
            break;
          }
        }
      }
      if (impacted || projectile.life <= 0) {
        if (!masteryAwarded && projectile.skillId) this.hooks.onSkillUse?.(projectile.skillId, false, false);
        this.disposeSkillProjectile(projectile);
        this.skillProjectiles.splice(i, 1);
      }
    }
  }

  private disposeSkillProjectile(projectile: PlayerSkillProjectile) {
    this.scene.remove(projectile.mesh);
    projectile.mesh.geometry.dispose();
    const materials = Array.isArray(projectile.mesh.material) ? projectile.mesh.material : [projectile.mesh.material];
    materials.forEach(material => material.dispose());
  }

  update(dt: number, player: PlayerLike) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.enemyDecisionClock += dt;
    const playerPos = player.position();
    this.playerTarget.position.copy(playerPos);
    const combatTargets = this.hooks.combatTargets?.() ?? [];
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      const r = enemy.runtime;
      r.timer -= dt;
      r.exposedTimer = Math.max(0, r.exposedTimer - dt);
      r.slowTimer = Math.max(0, r.slowTimer - dt);
      if (r.slowTimer <= 0) r.slowFactor = 1;
      const target = this.chooseTarget(r.entityId, r.group.position, playerPos, combatTargets, r.def.aggro, r.group.rotation.y);
      const targetPos = target?.id === 'player' ? playerPos : target?.position ?? playerPos;
      const toPlayer = targetPos.clone().sub(r.group.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      if (r.hp <= 0) {
        r.group.position.y -= dt * 0.8;
        this.syncEntity(r);
        if (r.timer < -4) {
          this.scene.remove(r.group);
          gameplayEntityStore.destroy(r.entityId);
          this.enemies.splice(i, 1);
        }
        continue;
      }
      if (!target && r.state !== 'idle') r.state = 'idle';
      const isBoss = r.def.behaviour === 'boss';
      const phaseCount = isBoss ? Math.max(2, Math.floor(r.def.boss?.phases ?? 2)) : 1;
      const nextBossPhase = isBoss ? enemyBossPhase(r.hp, r.maxHp, phaseCount) : 0;
      if (isBoss && nextBossPhase > r.bossPhase) {
        r.bossPhase = nextBossPhase;
        enemy.setBossPhase(r.bossPhase);
        bus.emit('boss', { id: r.def.id, name: r.def.name, phase: r.bossPhase + 1, phases: phaseCount });
        bus.emit('notify', { message: `${r.def.name} cambia de fase (${r.bossPhase + 1}/${phaseCount})`, kind: 'warn' });
      }
      const phase = r.bossPhase;
      const attackStyle = enemyAttackStyle(r.def);
      const isCaster = attackStyle === 'projectile' || attackStyle === 'web';
      if (r.state === 'hurt') {
        const pushDir = toPlayer.lengthSq() > 0.01 ? toPlayer.clone().normalize().multiplyScalar(-1) : new THREE.Vector3();
        r.group.position.addScaledVector(pushDir, dt * 1.8);
        if (r.timer <= 0) r.state = 'chase';
      } else if (r.state === 'idle') {
        // Patrulla suave alrededor de su punto de origen en bosques y praderas.
        r.phase += dt * 0.5 * enemy.appearance.patrolRate;
        const roamX = r.home.x + Math.cos(r.phase * 0.4) * enemy.appearance.patrolRadius;
        const roamZ = r.home.z + Math.sin(r.phase * 0.4) * enemy.appearance.patrolRadius;
        const dx = roamX - r.group.position.x;
        const dz = roamZ - r.group.position.z;
        if (dx * dx + dz * dz > 0.4) {
          const d = Math.hypot(dx, dz);
          const step = Math.min(1.2, r.def.speed * 0.25) * dt;
          const [nextX, nextZ] = resolveNpcStep(
            r.group.position.x, r.group.position.z, roamX, roamZ, step,
            r.entityId % 2 ? 1 : -1, this.hooks.collides ?? (() => false), Math.max(0.35, r.def.scale * 0.45),
          );
          r.group.position.x = nextX;
          r.group.position.z = nextZ;
          r.group.rotation.y = Math.atan2(dx, dz);
        }
        if (target && dist < r.def.aggro && Math.abs(targetPos.y - r.group.position.y) < 10) {
          r.state = 'chase';
          this.audio.setBattle(true);
        }
      } else if (r.state === 'chase') {
        const preferredDist = attackStyle === 'web' ? 7
          : attackStyle === 'pounce' ? Math.max(3, r.def.attackRange + enemyAttackDash(r.def) * 0.85)
            : attackStyle === 'hop' ? Math.max(3.1, r.def.attackRange + 1.4)
              : isCaster ? Math.max(4, r.def.attackRange * 0.72) : r.def.attackRange * 0.85;
        if (dist > preferredDist) {
          const bossEnrage = isBoss ? 1 + phase * 0.12 : 1.0;
          const speed = Math.min(11, r.def.speed * (0.52 + Math.min(r.def.level, 40) * 0.018)) * bossEnrage * r.slowFactor;
          const dir = toPlayer.clone().normalize();
          // Pequeño rodeo lateral en manada para no apilarse en el mismo punto.
          const strafe = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(Math.sin(r.phase * 1.4) * 0.25);
          dir.add(strafe).normalize();
          const [nextX, nextZ] = resolveNpcStep(
            r.group.position.x, r.group.position.z, r.group.position.x + dir.x * speed * dt,
            r.group.position.z + dir.z * speed * dt, speed * dt, r.entityId % 2 ? 1 : -1,
            this.hooks.collides ?? (() => false), Math.max(0.35, r.def.scale * 0.45),
          );
          r.group.position.x = nextX;
          r.group.position.z = nextZ;
          r.group.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
          r.velocity.copy(dir.multiplyScalar(speed));
        } else {
          r.velocity.set(0, 0, 0);
          r.group.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
          r.state = 'windup';
          r.windupDuration = enemyAttackWindup(r.def) * (isBoss ? Math.max(0.62, 1 - phase * 0.12) : 1);
          r.timer = r.windupDuration;
        }
      } else if (r.state === 'windup') {
        r.group.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
        if (r.timer <= 0) {
          r.state = 'attack';
          r.timer = r.attackDuration;
          r.attackHit = false;
          r.attackLungeDistance = Math.min(enemyAttackDash(r.def), Math.max(0, dist - r.def.attackRange * 0.65));
          r.attackLungeApplied = 0;
        }
      } else if (r.state === 'attack') {
        const approach = THREE.MathUtils.smoothstep(1 - r.timer / r.attackDuration, 0, 0.45);
        const intended = r.attackLungeDistance * approach;
        const advance = intended - r.attackLungeApplied;
        if (advance > 0) {
          const steps = Math.ceil(advance / 0.2);
          const dx = Math.sin(r.group.rotation.y) * advance / steps;
          const dz = Math.cos(r.group.rotation.y) * advance / steps;
          for (let step = 0; step < steps; step++) {
            const x = r.group.position.x + dx, z = r.group.position.z + dz;
            if (this.hooks.collides?.(x, z, Math.max(0.35, r.def.scale * 0.45))) {
              r.attackLungeDistance = 0;
              break;
            }
            r.group.position.x = x;
            r.group.position.z = z;
          }
          r.attackLungeApplied = intended;
        }
        if (!r.attackHit && r.timer <= r.attackDuration * 0.55) {
          const resist = target?.id === 'player' ? player.resist?.(r.def.element) ?? 0 : 0;
          const phaseMult = isBoss ? 1 + phase * 0.16 : 1;
          const amount = enemyAttackImpact(r.def, Math.round(r.def.atk * phaseMult * (1 - resist)));
          const strikeDist = r.group.position.distanceTo(targetPos);
          if (isCaster || (isBoss && strikeDist > 3.5)) {
            this.spawnEnemyBolt(
              r.group.position.clone().add(new THREE.Vector3(0, 1.3 * r.def.scale, 0)),
              targetPos.clone().add(new THREE.Vector3(0, 1.0, 0)), amount, r.def.element, r.def.accent,
              attackStyle === 'web' ? 'web' : 'projectile',
              target?.id ?? 'player',
            );
            r.attackHit = true;
          } else if (strikeDist <= enemyImpactRange(r.def)) {
            if (target?.id === 'player' || !target) {
              this.hooks.playerDamage(amount, r.def.element);
              if (attackStyle === 'hop' && r.def.element === 'dark') this.hooks.playerStatus?.('slow', 1.5, 0.72);
            } else target.receiveDamage?.(amount, r.def.element);
            r.attackHit = true;
            this.audio.hit(false);
          } else r.attackHit = true;
        }
        if (r.timer <= 0) {
          r.state = 'chase';
          r.timer = 0;
        }
      }
      r.group.position.y = this.groundHeight(r.group.position.x, r.group.position.z);
      if (dist < 34) void enemy.loadDetailedModel(() => Math.hypot(playerPos.x - r.group.position.x, playerPos.z - r.group.position.z) < 38);
      else enemy.releaseDetailedModel();
      this.syncEntity(r);
      enemy.updateVisual(dt, r.hp / r.maxHp);
    }

    this.updateSummons(dt, playerPos);
    this.updateSkillProjectiles(dt);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const travelTime = Math.min(dt, Math.max(0, pr.life));
      pr.life -= dt;
      const projectileTarget = pr.targetId === 'player' ? undefined : combatTargets.find(candidate => candidate.id === pr.targetId && candidate.alive());
      if (pr.targetId !== 'player' && !projectileTarget) {
        this.disposeProjectile(pr);
        this.projectiles.splice(i, 1);
        continue;
      }
      const projectileTargetPos = projectileTarget?.position ?? playerPos;
      const aimPoint = projectileTargetPos.clone().add(new THREE.Vector3(0, 1, 0));
      const steps = Math.max(1, Math.ceil(pr.vel.length() * travelTime / 0.25));
      const stepTime = travelTime / steps;
      let blocked = false;
      let hitTarget = false;
      for (let step = 0; step < steps; step++) {
        pr.mesh.position.addScaledVector(pr.vel, stepTime);
        if (this.hooks.collides?.(pr.mesh.position.x, pr.mesh.position.z, 0.1)) {
          blocked = true;
          break;
        }
        if (pr.mesh.position.distanceToSquared(aimPoint) < 1.15 * 1.15) {
          hitTarget = true;
          break;
        }
      }
      if (hitTarget) {
        if (projectileTarget) projectileTarget.receiveDamage(pr.damage, pr.element);
        else {
          this.hooks.playerDamage(pr.damage, pr.element);
          if (pr.status?.type === 'slow') this.hooks.playerStatus?.('slow', pr.status.duration, pr.status.factor);
        }
        this.audio.hit(false);
        this.disposeProjectile(pr);
        this.projectiles.splice(i, 1);
        continue;
      }
      if (blocked || pr.life <= 0) {
        this.disposeProjectile(pr);
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.allyProjectiles.length - 1; i >= 0; i--) {
      const projectile = this.allyProjectiles[i];
      projectile.life -= dt;
      projectile.mesh.position.addScaledVector(projectile.velocity, dt);
      const target = projectile.target.runtime;
      const hitRadius = 0.72 + target.def.scale * 0.25;
      if (this.hooks.collides?.(projectile.mesh.position.x, projectile.mesh.position.z, 0.12)) {
        this.disposeAllyProjectile(projectile);
        this.allyProjectiles.splice(i, 1);
      } else if (target.hp > 0 && projectile.mesh.position.distanceToSquared(target.group.position.clone().add(new THREE.Vector3(0, 1, 0))) < hitRadius * hitRadius) {
        this.damageEnemy(projectile.target, projectile.damage, projectile.element, false, undefined, 'party');
        this.audio.hit();
        this.disposeAllyProjectile(projectile);
        this.allyProjectiles.splice(i, 1);
      } else if (projectile.life <= 0 || target.hp <= 0) {
        this.disposeAllyProjectile(projectile);
        this.allyProjectiles.splice(i, 1);
      }
    }

    for (let i = this.attackFx.length - 1; i >= 0; i--) {
      const fx = this.attackFx[i];
      fx.userData.life -= dt;
      const scale = fx.userData.life / fx.userData.maxLife;
      fx.scale.setScalar(Math.max(0.01, scale));
      (fx.children[0] as any)?.material?.opacity && ((fx.children[0] as any).material.opacity = scale);
      if (fx.userData.life <= 0) { this.scene.remove(fx); this.attackFx.splice(i, 1); }
    }
  }

  private syncEntity(runtime: Enemy['runtime']): void {
    const id = runtime.entityId;
    gameplayEntityStore.x[id] = runtime.group.position.x;
    gameplayEntityStore.y[id] = runtime.group.position.y;
    gameplayEntityStore.z[id] = runtime.group.position.z;
    gameplayEntityStore.vx[id] = runtime.velocity.x;
    gameplayEntityStore.vy[id] = runtime.velocity.y;
    gameplayEntityStore.vz[id] = runtime.velocity.z;
  }

  private chooseTarget(enemyId: number, origin: THREE.Vector3, playerPos: THREE.Vector3, targets: readonly CombatTarget[], aggro: number, heading: number): EnemyTargetRef | undefined {
    const memory = this.enemyTargets.get(enemyId);
    const retained: EnemyTargetRef | undefined = memory?.id === 'player' ? this.playerTarget
      : targets.find(candidate => candidate.id === memory?.id && candidate.alive());
    const maxSq = (aggro * 1.35) ** 2;
    if (retained && this.enemyDecisionClock < (memory?.until ?? 0) &&
      origin.distanceToSquared(retained.position) < maxSq && this.canSeeTarget(origin, retained.position, heading)) return retained;

    const best = nearestVisibleEnemyTarget(origin, this.playerTarget, targets, aggro,
      position => this.canSeeTarget(origin, position, heading));
    if (best) this.enemyTargets.set(enemyId, { id: best.id, until: this.enemyDecisionClock + 0.8 });
    else this.enemyTargets.delete(enemyId);
    return best;
  }

  private canSeeTarget(from: THREE.Vector3, to: THREE.Vector3, heading: number) {
    if (!enemyCanSeeByFacing(from, heading, to)) return false;
    return !this.hooks.collides || hasNpcLineOfSight(from.x, from.z, to.x, to.z, this.hooks.collides, 1.2, 0.2);
  }

  private spawnEnemyBolt(from: THREE.Vector3, to: THREE.Vector3, damage: number, element: string, color: number, style: 'projectile' | 'web' = 'projectile', targetId = 'player') {
    const dir = to.sub(from).normalize();
    let mesh: THREE.Object3D;
    if (style === 'web') {
      const group = new THREE.Group();
      const material = combatLight(color, 0.88);
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16 + i * 0.11, 0.022, 5, 12), material);
        ring.rotation.set(i * 0.8, i * 0.55, i * 0.65); group.add(ring);
      }
      for (let i = 0; i < 4; i++) {
        const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 4), material);
        thread.rotation.z = Math.PI / 2; thread.rotation.y = i * Math.PI / 4; group.add(thread);
      }
      mesh = group;
    } else {
      mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), combatLight(color));
    }
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.projectiles.push({ mesh, vel: dir.multiplyScalar(style === 'web' ? 11 : 15), damage, element, life: 2.2, targetId,
      ...(style === 'web' ? { status: { type: 'slow' as const, duration: 3.5, factor: 0.5 } } : {}) });
  }

  private disposeProjectile(projectile: EnemyProjectile) {
    this.scene.remove(projectile.mesh);
    projectile.mesh.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material.dispose();
    });
  }

  private disposeAllyProjectile(projectile: AllyProjectile) {
    this.scene.remove(projectile.mesh);
    projectile.mesh.geometry.dispose();
    const materials = Array.isArray(projectile.mesh.material) ? projectile.mesh.material : [projectile.mesh.material];
    for (const material of materials) material.dispose();
  }

  groundHeight(x: number, z: number) { return (this.hooks as any).groundHeight?.(x, z) ?? 0; }

  private spawnSlash(position: THREE.Vector3, forward: THREE.Vector3, color: number) {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.055, 5, 18, Math.PI * 1.35), combatLight(color, 0.9));
    mesh.position.copy(position).add(new THREE.Vector3(0, 1, 0));
    mesh.rotation.y = Math.atan2(forward.x, forward.z);
    mesh.rotation.z = -0.8;
    this.scene.add(mesh);
    this.attackFx.push(mesh);
    (mesh as any).userData.life = 0.22;
    (mesh as any).userData.maxLife = 0.22;
  }

  private spawnOrb(position: THREE.Vector3, color: number, scale = 1) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42 * scale, 1), combatLight(color, 0.8));
    mesh.position.copy(position);
    this.scene.add(mesh);
    this.attackFx.push(mesh);
    (mesh as any).userData.life = 0.42;
    (mesh as any).userData.maxLife = 0.42;
  }
}

export interface PlayerLike {
  position(): THREE.Vector3;
  crit: number;
  heal?(amount: number): void;
  resist?(element: string): number;
}

export function findSkill(id: string): SkillDef | undefined { return SKILLS.find(s => s.id === id); }
export function itemDamage(item?: ItemDef) { return item?.weapon?.damage ?? 9; }
