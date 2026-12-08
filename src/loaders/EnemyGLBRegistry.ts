import { ENEMIES } from '../data/enemies';
import type { GLBAssetConfig } from './GLBLoader';
import { creatureAssetForEnemyId } from './CreatureAssets';

/** Runtime registry built only from authored GLBs that are actually present. */
const enemyGlbRegistry: Record<string, GLBAssetConfig> = {};
for (const enemy of ENEMIES) {
  const asset = creatureAssetForEnemyId(enemy.id);
  if (asset) enemyGlbRegistry[enemy.id] = asset;
}
export const ENEMY_GLB_REGISTRY = enemyGlbRegistry;

export const ENEMY_SIZE_CATEGORY = {
  tiny: 0.5,
  small: 0.85,
  medium: 1.0,
  large: 1.4,
  huge: 2.0,
  massive: 3.0,
  colossal: 5.0,
  titan: 8.0,
} as const;

/** Preserve catalog gameplay scale even when multiple enemies share one model. */
export function getEnemyScale(enemyId: string): number {
  return ENEMIES.find(enemy => enemy.id === enemyId)?.scale ?? 1;
}

export function getEnemyAnimations(enemyId: string): GLBAssetConfig['animationMap'] {
  return ENEMY_GLB_REGISTRY[enemyId]?.animationMap ?? {
    idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death',
  };
}
