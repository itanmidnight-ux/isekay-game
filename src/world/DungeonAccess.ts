import type { PoiDef } from '../data/regions';

export const DUNGEON_THRESHOLD_OFFSET_Z = 1.8;
export const DUNGEON_INTERACTION_RADIUS = 3.1;

/** Finds a dungeon only at the walk-up side of its physical overworld gate. */
export function nearestDungeonThreshold(
  pois: readonly PoiDef[], x: number, z: number, radius = DUNGEON_INTERACTION_RADIUS,
): PoiDef | undefined {
  let nearest: PoiDef | undefined;
  let bestDistanceSq = radius * radius;
  for (const poi of pois) {
    if (poi.kind !== 'dungeon' || !poi.dungeon) continue;
    const dx = poi.pos[0] - x;
    const dz = poi.pos[1] + DUNGEON_THRESHOLD_OFFSET_Z - z;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq < bestDistanceSq) {
      bestDistanceSq = distanceSq;
      nearest = poi;
    }
  }
  return nearest;
}
