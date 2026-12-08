export type NpcCollisionQuery = (x: number, z: number, radius: number) => boolean;

/** Avanza un paso corto sin atravesar muros y usa los ejes libres para rodearlos. */
export function resolveNpcStep(
  x: number,
  z: number,
  targetX: number,
  targetZ: number,
  step: number,
  side: number,
  collides: NpcCollisionQuery,
  radius = 0.32,
): [number, number] {
  const dx = targetX - x, dz = targetZ - z;
  const distance = Math.hypot(dx, dz);
  if (distance <= 0 || step <= 0) return [x, z];
  const scale = Math.min(step, distance) / distance;
  const candidates: [number, number][] = [
    [x + dx * scale, z + dz * scale],
    [x + dx * scale, z],
    [x, z + dz * scale],
    [x + (dx / distance * 0.55 - dz / distance * 0.83 * Math.sign(side || 1)) * step, z + (dz / distance * 0.55 + dx / distance * 0.83 * Math.sign(side || 1)) * step],
    [x + (dx / distance * 0.55 + dz / distance * 0.83 * Math.sign(side || 1)) * step, z + (dz / distance * 0.55 - dx / distance * 0.83 * Math.sign(side || 1)) * step],
  ];
  const clearance = Math.min(step, distance) * 0.05;
  for (const [nextX, nextZ] of candidates) {
    if (collides(nextX, nextZ, radius)) continue;
    if (Math.hypot(targetX - nextX, targetZ - nextZ) < distance - clearance) return [nextX, nextZ];
  }
  return [x, z];
}
