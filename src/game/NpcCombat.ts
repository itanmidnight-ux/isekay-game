export type NpcLineOfSightCollision = (x: number, z: number, radius: number) => boolean;

/** Revisa obstáculos entre dos actores con muestras espaciadas a 0,6 m. */
export function hasNpcLineOfSight(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  collides: NpcLineOfSightCollision,
  sampleSpacing = 0.6,
  radius = 0.18,
) {
  const dx = toX - fromX, dz = toZ - fromZ;
  const steps = Math.ceil(Math.hypot(dx, dz) / sampleSpacing);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (collides(fromX + dx * t, fromZ + dz * t, radius)) return false;
  }
  return true;
}
