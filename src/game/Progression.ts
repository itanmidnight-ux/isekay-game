import type { PlayerSave, SkillState, StatKey } from '../data/types';
import { SKILLS } from '../data/skills';
import { xpNeeded } from './Player';

export interface ProgressionResult {
  levelUps: number;
  skillPointsGained: number;
  statPointsGained: number;
}

export interface SkillMasteryResult {
  skillId: string;
  previousRank: number;
  newRank: number;
  xpGained: number;
  leveledUp: boolean;
  powerMultiplier: number;
  cooldownFactor: number;
}

/**
 * Progresión de personaje: XP, stats, habilidades y maestría por uso.
 */
export class Progression {
  addXp(save: PlayerSave, amount: number): ProgressionResult {
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000) {
      return { levelUps: 0, skillPointsGained: 0, statPointsGained: 0 };
    }
    save.level = Number.isFinite(save.level) ? Math.max(1, Math.floor(save.level)) : 1;
    save.xp = Number.isFinite(save.xp) ? Math.max(0, Math.floor(save.xp)) : 0;
    save.freePoints = Number.isFinite(save.freePoints) ? Math.max(0, Math.floor(save.freePoints)) : 0;
    save.skillPoints = Number.isFinite(save.skillPoints) ? Math.max(0, Math.floor(save.skillPoints)) : 0;
    save.xp += Math.floor(amount);
    let levelUps = 0;
    let skillPointsGained = 0;
    let statPointsGained = 0;
    while (save.xp >= xpNeeded(save.level)) {
      save.xp -= xpNeeded(save.level);
      save.level++;
      levelUps++;
      skillPointsGained++;
      statPointsGained += 3;
      save.freePoints += 3;
      save.skillPoints++;
      save.hp += 18;
      save.mp += 9;
    }
    return { levelUps, skillPointsGained, statPointsGained };
  }

  spendStat(save: PlayerSave, stat: StatKey, amount = 1): boolean {
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(save.freePoints)) return false;
    const points = Math.floor(amount);
    if (points <= 0 || save.freePoints < points || !Object.hasOwn(save.stats, stat)) return false;
    const current = save.stats[stat];
    if (!Number.isFinite(current)) return false;
    save.stats[stat] = current + points;
    save.freePoints -= points;
    return true;
  }

  learnSkill(save: PlayerSave, skillId: string): boolean {
    const def = SKILLS.find(s => s.id === skillId);
    if (!def || def.reqLevel > save.level) return false;
    const existing = save.skills.find(s => s.id === skillId);
    if (existing) {
      if (existing.rank >= def.maxRank) return false;
      if (save.skillPoints < 1) return false;
      existing.rank++;
      existing.xp = 0;
      save.skillPoints--;
      return true;
    }
    if (save.skillPoints < (def.cost ?? 1)) return false;
    save.skillPoints -= def.cost ?? 1;
    save.skills.push({ id: skillId, rank: 1, xp: 0 });
    return true;
  }

  /** XP base necesaria para subir de rango de habilidad. */
  static skillXpForRank(rank: number): number {
    return 10 * rank * rank; // 10, 40, 90, 160, 250...
  }

  /** Multiplicador de poder por rango (1.0 base, +15% por rango). */
  static skillPowerMultiplier(rank: number): number {
    return 1 + (rank - 1) * 0.15;
  }

  /** Factor de enfriamiento por rango (1.0 base, -8% por rango, mínimo 0.4). */
  static skillCooldownFactor(rank: number): number {
    return Math.max(0.4, 1 - (rank - 1) * 0.08);
  }

  /** Aplica maestría por uso de habilidad (y opcionalmente por kill con ella). */
  skillUse(save: PlayerSave, skillId: string, amount = 1, killed = false): SkillMasteryResult | null {
    if (!Number.isFinite(amount) || amount < 0 || amount > 10_000) return null;
    const state = save.skills.find(s => s.id === skillId);
    if (!state) return null;
    const def = SKILLS.find(s => s.id === skillId);
    if (!def) return null;

    const previousRank = state.rank;
    // XP base por uso + bonus por kill
    const baseXp = amount;
    const killBonus = killed ? 3 : 0;
    const totalXp = baseXp + killBonus;
    state.xp += totalXp;

    let leveledUp = false;
    while (state.rank < def.maxRank && state.xp >= Progression.skillXpForRank(state.rank)) {
      state.xp -= Progression.skillXpForRank(state.rank);
      state.rank++;
      leveledUp = true;
      save.skillPoints++; // Bonus de punto de habilidad al subir maestría
    }

    return {
      skillId,
      previousRank,
      newRank: state.rank,
      xpGained: totalXp,
      leveledUp,
      powerMultiplier: Progression.skillPowerMultiplier(state.rank),
      cooldownFactor: Progression.skillCooldownFactor(state.rank),
    };
  }

  /** Obtiene el estado de maestría de una habilidad. */
  getSkillMastery(save: PlayerSave, skillId: string): { rank: number; xp: number; xpNext: number; powerMultiplier: number; cooldownFactor: number } | null {
    const state = save.skills.find(s => s.id === skillId);
    const def = SKILLS.find(s => s.id === skillId);
    if (!state || !def) return null;
    return {
      rank: state.rank,
      xp: state.xp,
      xpNext: Progression.skillXpForRank(state.rank),
      powerMultiplier: Progression.skillPowerMultiplier(state.rank),
      cooldownFactor: Progression.skillCooldownFactor(state.rank),
    };
  }

  rank(save: PlayerSave) {
    const ranks = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SS★'];
    const index = Math.min(ranks.length - 1, Math.floor(save.guildXp / 300));
    return ranks[index];
  }

  guildXpNeeded(save: PlayerSave) {
    const ranks = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SS★'];
    const index = Math.min(ranks.length - 1, Math.floor(save.guildXp / 300));
    return { rank: ranks[index], next: (index + 1) * 300, xp: save.guildXp };
  }
}
