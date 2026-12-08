export interface LocomotionProfile { speed: number; sprinting: boolean; }

/** Human-scale first-person travel speeds in metres per second. */
export function locomotionProfile(sprintHeld: boolean, blocking: boolean, stamina: number): LocomotionProfile {
  if (blocking) return { speed: 2.2, sprinting: false };
  if (sprintHeld && stamina > 0) return { speed: 6.2, sprinting: true };
  return { speed: 3.2, sprinting: false };
}
