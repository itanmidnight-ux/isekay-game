import type { EnemyDef } from '../data/types';

export type EnemyAttackStyle = 'slash' | 'pounce' | 'hop' | 'web' | 'projectile' | 'slam';

/** Returns the zero-based phase for current/max health. */
export function enemyBossPhase(hp: number, maxHp: number, configuredPhases: number) {
  if (maxHp <= 0 || configuredPhases < 2) return 0;
  const phases = Math.floor(configuredPhases);
  return Math.max(0, Math.min(phases - 1, Math.floor((1 - Math.max(0, hp) / maxHp) * phases)));
}

export function enemyAttackStyle(def: EnemyDef): EnemyAttackStyle {
  if (def.behaviour === 'caster' || def.behaviour === 'ranged') return 'projectile';
  if (def.body === 'spider') return 'web';
  if (def.body === 'slime') return 'hop';
  if (def.body === 'beast' || def.body === 'dragon' || def.behaviour === 'flyer' || def.behaviour === 'ambush') return 'pounce';
  if (def.behaviour === 'boss' || def.scale >= 1.4) return 'slam';
  return 'slash';
}

export function enemyAttackWindup(def: EnemyDef) {
  const multiplier = enemyAttackStyle(def) === 'slam' ? 0.62 : enemyAttackStyle(def) === 'hop' ? 0.36 : 0.44;
  return Math.max(0.28, Math.min(1.05, def.attackCd * multiplier));
}

export function enemyAttackDash(def: EnemyDef) {
  const style = enemyAttackStyle(def);
  return style === 'pounce' ? Math.min(2.2, 0.8 + def.scale * 0.55)
    : style === 'hop' ? Math.min(1.4, 0.45 + def.scale * 0.35) : 0;
}

export function enemyAttackImpact(def: EnemyDef, baseDamage: number) {
  return Math.max(1, Math.round(baseDamage * (enemyAttackStyle(def) === 'slam' ? 1.25 : 1)));
}

export function enemyImpactRange(def: EnemyDef) {
  const style = enemyAttackStyle(def);
  if (style === 'slam') return 3.1 + def.scale * 0.45;
  if (style === 'hop') return 2.2 + def.scale * 0.35;
  if (style === 'pounce') return def.attackRange + 0.45;
  return def.attackRange + 0.9 * def.scale;
}

/** Ground telegraph radius for readable close attacks; ranged foes telegraph by casting motion. */
export function enemyTelegraphRadius(def: EnemyDef) {
  const style = enemyAttackStyle(def);
  if (style === 'projectile' || style === 'web') return 0;
  const lunge = style === 'pounce' || style === 'hop' ? enemyAttackDash(def) : 0;
  return enemyImpactRange(def) + lunge;
}
