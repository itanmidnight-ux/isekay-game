import type { PlayerSave } from '../data/types';
import type { Progression, SkillMasteryResult } from '../game/Progression';
import { SKILLS } from '../data/skills';

export interface SkillTrainingQuote {
  cost: number;
  hours: number;
  masteryXp: number;
}

export function skillTrainingQuote(rank: number): SkillTrainingQuote {
  const safeRank = Math.max(1, Math.floor(Number.isFinite(rank) ? rank : 1));
  return { cost: 75 * safeRank, hours: 2, masteryXp: 20 };
}

export function practiceLearnedSkill(
  save: PlayerSave,
  skillId: string,
  progression: Progression,
): SkillMasteryResult | undefined {
  const state = save.skills.find(skill => skill.id === skillId);
  const def = SKILLS.find(skill => skill.id === skillId);
  if (!state || !def || state.rank >= def.maxRank) return undefined;
  return progression.skillUse(save, skillId, skillTrainingQuote(state.rank).masteryXp);
}
