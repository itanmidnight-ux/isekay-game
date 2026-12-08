export type RecruitResult = 'already_recruited' | 'party_full' | 'level_too_low' | 'relation_too_low' | 'available';

export function companionRecruitmentResult(
  party: readonly string[], npcId: string, playerLevel: number, requiredLevel: number, relation: number, limit = 3,
): RecruitResult {
  if (party.includes(npcId)) return 'already_recruited';
  if (party.length >= limit) return 'party_full';
  if (playerLevel < requiredLevel) return 'level_too_low';
  if (relation < 0) return 'relation_too_low';
  return 'available';
}
