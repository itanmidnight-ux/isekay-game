export interface RoyalAudienceProgress {
  level: number;
  guildRank: number;
  learnedSkills: number;
  kills: number;
}

export function royalAudienceRequirements(progress: RoyalAudienceProgress) {
  const unmet: string[] = [];
  if (progress.level < 20) unmet.push('alcanza el nivel 20');
  if (progress.guildRank < 3) unmet.push('consigue el rango C del gremio');
  if (progress.learnedSkills < 3) unmet.push('aprende 3 habilidades');
  if (progress.kills < 12) unmet.push('completa 12 derrotas registradas');
  return unmet;
}

/** The royal debrief is valid only after reaching, examining, and defending the seal. */
export function royalDebriefReady(objectiveProgress: readonly number[]): boolean {
  return (objectiveProgress[0] ?? 0) >= 1
    && (objectiveProgress[1] ?? 0) >= 1
    && (objectiveProgress[2] ?? 0) >= 3;
}
