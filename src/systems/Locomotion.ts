export interface LocomotionProfile { speed: number; sprinting: boolean; }

/** Human-scale first-person travel speeds in metres per second. */
export function locomotionProfile(sprintHeld: boolean, blocking: boolean, stamina: number): LocomotionProfile {
  if (blocking) return { speed: 2.2, sprinting: false };
  if (sprintHeld && stamina > 0) return { speed: 6.2, sprinting: true };
  return { speed: 3.2, sprinting: false };
}

export type TravelSurface = 'grass' | 'stone' | 'wood' | 'water' | 'snow' | 'mud';

/** Modest changes in footing without overriding the input response. */
export function terrainSpeedMultiplier(surface: TravelSurface, grade: number, sprinting: boolean) {
  const footing = surface === 'water' ? 0.72
    : surface === 'snow' || surface === 'mud' ? (sprinting ? 0.83 : 0.92) : 1;
  const incline = Math.max(0, Math.min(1, grade));
  return footing * (1 - incline * 0.28);
}
