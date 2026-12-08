export type CollisionQuery = (x: number, z: number, radius: number) => boolean;

/** Sweep horizontal movement in short steps, optionally sliding along blocked axes. */
export function sweepMovement(x: number, z: number, dx: number, dz: number,
  radius: number, collides: CollisionQuery, slide = false): [number, number] {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.max(0.06, radius * 0.45)));
  const stepX = dx / steps, stepZ = dz / steps;
  for (let i = 0; i < steps; i++) {
    const nextX = x + stepX, nextZ = z + stepZ;
    if (!collides(nextX, nextZ, radius)) {
      x = nextX; z = nextZ;
      continue;
    }
    if (!slide) break;
    let canSlide = false;
    if (stepX && !collides(nextX, z, radius)) { x = nextX; canSlide = true; }
    if (stepZ && !collides(x, nextZ, radius)) { z = nextZ; canSlide = true; }
    if (!canSlide) break;
  }
  return [x, z];
}
