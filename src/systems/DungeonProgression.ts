import type { DungeonDef } from '../data/dungeons';
import type { EnemyDef } from '../data/types';

export function scaleDungeonRewards(enemy: Pick<EnemyDef, 'level' | 'xp' | 'gold'>, targetLevel: number, boss = false) {
  const factor = Math.max(0.1, targetLevel / Math.max(1, enemy.level)) * (boss ? 1.5 : 1);
  return {
    xp: Math.max(8, Math.round(enemy.xp * factor)),
    gold: enemy.gold?.map(amount => Math.max(1, Math.round(amount * factor))) as [number, number] | undefined,
  };
}

/** Enemy levels stay deterministic per floor and spread across the encounter. */
export function dungeonEncounterLevel(dungeon: DungeonDef, floor: number, enemyIndex: number) {
  const safeFloor = Math.max(0, Math.min(dungeon.floors - 1, Math.floor(floor)));
  const safeIndex = Math.max(0, Math.floor(enemyIndex));
  return dungeon.level + safeFloor * 2 + (safeIndex % 3);
}

export function dungeonFloorLevelRange(dungeon: DungeonDef, floor: number, enemyCount: number) {
  const first = dungeonEncounterLevel(dungeon, floor, 0);
  const last = dungeonEncounterLevel(dungeon, floor, Math.max(0, enemyCount - 1));
  return [first, Math.max(first, last)] as const;
}
