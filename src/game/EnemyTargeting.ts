import * as THREE from 'three';

export interface EnemyTargetCandidate {
  id: string;
  position: THREE.Vector3;
  alive(): boolean;
}

/** Horizontal vision cone with a small close-range awareness bubble. */
export function enemyCanSeeByFacing(
  origin: THREE.Vector3,
  heading: number,
  target: THREE.Vector3,
  halfAngle = Math.PI * 0.36,
  closeRange = 2.5,
): boolean {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const distanceSq = dx * dx + dz * dz;
  if (distanceSq <= closeRange * closeRange) return true;
  if (distanceSq <= 1e-8 || !Number.isFinite(heading)) return false;
  const inverseDistance = 1 / Math.sqrt(distanceSq);
  const facingDot = (dx * Math.sin(heading) + dz * Math.cos(heading)) * inverseDistance;
  return facingDot >= Math.cos(Math.max(0, Math.min(Math.PI, halfAngle)));
}

export function isSceneObjectVisible(object: THREE.Object3D | null): boolean {
  for (let current = object; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

export function nearestVisibleEnemyTarget(
  origin: THREE.Vector3,
  player: EnemyTargetCandidate,
  allies: readonly EnemyTargetCandidate[],
  aggro: number,
  canSee: (position: THREE.Vector3) => boolean,
): EnemyTargetCandidate | undefined {
  let best: EnemyTargetCandidate | undefined;
  let bestDistance = aggro * aggro;
  const playerDistance = origin.distanceToSquared(player.position);
  if (playerDistance < bestDistance && canSee(player.position)) {
    best = player;
    bestDistance = playerDistance;
  }
  for (const candidate of allies) {
    if (!candidate.alive()) continue;
    const distance = origin.distanceToSquared(candidate.position);
    if (distance >= bestDistance || !canSee(candidate.position)) continue;
    best = candidate;
    bestDistance = distance;
  }
  return best;
}
