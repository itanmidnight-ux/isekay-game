import type { SchoolKey } from '../data/types';

export interface CompanionCombatProfile {
  range: number;
  ranged: boolean;
  element: string;
  cooldown: number;
  damage: number;
}

export function companionCombatProfile(school: SchoolKey | undefined, level: number): CompanionCombatProfile {
  const classId = school ?? 'swordsman';
  const ranged = ['archer', 'arcane_archer', 'mage', 'summoner', 'necromancer', 'spellblade'].includes(classId);
  const element = classId === 'mage' || classId === 'summoner' || classId === 'necromancer' ? 'fire'
    : classId === 'spellblade' || classId === 'arcane_archer' ? 'lightning' : 'physical';
  return {
    range: !ranged ? 3.6 : classId === 'archer' || classId === 'arcane_archer' ? 22 : 16,
    ranged,
    element,
    cooldown: classId === 'mage' || classId === 'summoner' ? 2.1 : ranged ? 1.45 : classId === 'assassin' ? 0.78 : 1,
    damage: (ranged ? 12 : 16) + level * (ranged ? 4 : 4.5),
  };
}
