import type { CreatureKind } from './AmbientLife';

export interface WildlifeDrop { id: string; chance: number; min: number; max: number; }
export interface WildlifeHuntProfile { hp: number; xp: number; drops: readonly WildlifeDrop[]; }

/** Fauna realmente cazable; mascotas, aves y ardillas permanecen fuera del combate. */
export const WILDLIFE_HUNTING: Partial<Record<CreatureKind, WildlifeHuntProfile>> = {
  deer: { hp: 44, xp: 5, drops: [
    { id: 'carne_ciervo', chance: 1, min: 1, max: 2 }, { id: 'cuero', chance: 0.65, min: 1, max: 1 },
  ] },
  rabbit: { hp: 9, xp: 2, drops: [
    { id: 'carne_conejo', chance: 1, min: 1, max: 2 }, { id: 'cuero', chance: 0.25, min: 1, max: 1 },
  ] },
  wolf: { hp: 68, xp: 12, drops: [
    { id: 'carne_lobo', chance: 0.7, min: 1, max: 2 }, { id: 'piel_bestia', chance: 0.55, min: 1, max: 1 },
    { id: 'colmino_lobo', chance: 0.4, min: 1, max: 1 },
  ] },
  fox: { hp: 34, xp: 7, drops: [
    { id: 'carne_ciervo', chance: 0.45, min: 1, max: 1 }, { id: 'cuero', chance: 0.5, min: 1, max: 1 },
  ] },
  boar: { hp: 58, xp: 10, drops: [
    { id: 'carne_jabali', chance: 1, min: 1, max: 3 }, { id: 'colmino_jabali', chance: 0.45, min: 1, max: 1 },
    { id: 'piel_bestia', chance: 0.35, min: 1, max: 1 },
  ] },
};

export function applyWildlifeDamage(currentHp: number, damage: number) {
  const hp = Math.max(0, currentHp - Math.max(1, Math.floor(damage)));
  return { hp, killed: hp === 0 };
}
