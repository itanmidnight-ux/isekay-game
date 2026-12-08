import type { EnemyDef, JobId, JobSaveState } from '../data/types';

export type { JobId } from '../data/types';
export type JobState = JobSaveState;

export const JOB_NAMES: Record<JobId, string> = {
  combat: 'Cazador', smithing: 'Herrero', alchemy: 'Alquimista', gathering: 'Recolector',
};
export const JOB_RANKS = ['Novato', 'Aprendiz', 'Adepto', 'Experto', 'Maestro', 'Gran maestro'];

const emptyXp = (): Record<JobId, number> => ({ combat: 0, smithing: 0, alchemy: 0, gathering: 0 });

/** Progresión laboral persistente e independiente del nivel del personaje. */
export class JobSystem {
  private state: JobState = { xp: emptyXp(), points: 0 };

  get points() { return this.state.points; }

  rankXp(job: JobId) { return this.state.xp[job]; }
  rank(job: JobId) { return JOB_RANKS[this.rankIndex(job)]; }
  rankIndex(job: JobId) {
    const xp = this.state.xp[job];
    let rank = 0;
    while (rank < JOB_RANKS.length - 1 && xp >= this.nextRankXp(rank)) rank++;
    return rank;
  }
  nextRankXp(rank: number) { return Math.round(80 * Math.pow(rank + 1, 2.15)); }

  award(job: JobId, amount: number) {
    const gained = Math.max(0, Math.floor(amount));
    if (!gained) return 0;
    const before = this.rankIndex(job);
    this.state.xp[job] += gained;
    const ranks = this.rankIndex(job) - before;
    if (ranks > 0) this.state.points += ranks;
    return gained;
  }

  awardKill(def: EnemyDef) {
    const factor = def.behaviour === 'boss' ? 3 : def.behaviour === 'caster' ? 1.25 : 1;
    return this.award('combat', Math.max(2, Math.round((4 + def.level * 1.4) * factor)));
  }

  awardCraft(station: string, level = 1) {
    return this.award(station === 'alchemy' || station === 'cook' ? 'alchemy' : 'smithing', 8 + level * 3);
  }

  awardGather(level = 1) { return this.award('gathering', 5 + level * 2); }

  spendPoint() {
    if (this.state.points <= 0) return false;
    this.state.points--;
    return true;
  }

  view(): Record<JobId, { name: string; rank: string; xp: number; next: number; index: number }> {
    return {
      combat: this.jobView('combat'), smithing: this.jobView('smithing'),
      alchemy: this.jobView('alchemy'), gathering: this.jobView('gathering'),
    };
  }

  private jobView(job: JobId) {
    const index = this.rankIndex(job);
    return { name: JOB_NAMES[job], rank: JOB_RANKS[index], xp: this.state.xp[job], next: this.nextRankXp(index), index };
  }

  serialize(): JobState { return { xp: { ...this.state.xp }, points: this.state.points }; }

  load(data?: Partial<JobState> | null) {
    this.state = { xp: emptyXp(), points: Math.max(0, data?.points ?? 0) };
    if (data?.xp) for (const job of Object.keys(this.state.xp) as JobId[]) {
      this.state.xp[job] = Math.max(0, Math.floor(data.xp[job] ?? 0));
    }
  }
}
