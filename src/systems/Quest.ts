import { bus } from '../core/Bus';
import type {
  ActiveQuest,
  ItemStack,
  PlayerSave,
  QuestDef,
  QuestObjective,
} from '../data/types';

export interface QuestRewardHooks {
  addItems?: (items: ItemStack[]) => boolean | void;
  addGold?: (amount: number) => boolean | void;
  addXp?: (amount: number) => boolean | void;
  addReputation?: (faction: string, amount: number) => boolean | void;
  addSkillPoints?: (amount: number) => boolean | void;
}

export interface QuestStartResult {
  ok: boolean;
  quest?: QuestDef;
  reason?: 'unknown_quest' | 'already_active' | 'already_completed' | 'failed' | 'level_too_low' | 'requirements_missing';
}

export interface QuestProgressResult {
  updated: number;
  advanced: number;
  completed: string[];
}

export interface QuestCompletionResult {
  ok: boolean;
  quest?: QuestDef;
  rewards?: {
    gold?: number;
    xp?: number;
    items?: ItemStack[];
    rep?: { faction: string; amount: number }[];
    skillPoints?: number;
  };
  reason?: 'unknown_quest' | 'not_active' | 'not_complete' | 'already_completed' | 'reward_failed';
}

export interface QuestOptions extends QuestRewardHooks {
  onQuestStarted?: (quest: QuestDef) => void;
  onQuestCompleted?: (quest: QuestDef) => void;
}

export type ObjectiveProgressType = QuestObjective['type'];

/**
 * Motor de misiones independiente de los datos. Gestiona disponibilidad,
 * progreso, objetivos de posición/colección y entrega de recompensas.
 */
export class QuestSystem {
  private readonly definitions = new Map<string, QuestDef>();
  private readonly active = new Map<string, ActiveQuest>();
  private readonly completed = new Set<string>();
  private readonly failed = new Set<string>();
  private readonly reached = new Set<string>();

  constructor(definitions: readonly QuestDef[] = [], options: QuestOptions = {}) {
    for (const quest of definitions) this.definitions.set(quest.id, quest);
    this.options = options;
  }

  private readonly options: QuestOptions;

  get size(): number {
    return this.definitions.size;
  }

  all(): QuestDef[] {
    return [...this.definitions.values()];
  }

  get(id: string): QuestDef | undefined {
    return this.definitions.get(id);
  }

  isActive(id: string): boolean {
    const state = this.active.get(id);
    return !!state && !state.completed;
  }

  isCompleted(id: string): boolean {
    return this.completed.has(id);
  }

  isFailed(id: string): boolean {
    return this.failed.has(id);
  }

  activeQuests(): ActiveQuest[] {
    return [...this.active.values()]
      .filter(state => !state.completed)
      .map(state => this.cloneState(state));
  }

  completedQuests(): string[] {
    return [...this.completed];
  }

  failedQuests(): string[] {
    return [...this.failed];
  }

  /** Misiones que se pueden aceptar con el nivel y los prerequisite dados. */
  available(level = 1, completedOverride?: readonly string[]): QuestDef[] {
    const completedIds = completedOverride ?? [...this.completed];
    return this.all().filter(quest => this.canStart(quest.id, level, completedIds));
  }

  canStart(id: string, level = 1, completedOverride?: readonly string[]): boolean {
    const quest = this.definitions.get(id);
    if (!quest) return false;
    if (this.completed.has(id) || this.failed.has(id) || this.isActive(id)) return false;
    if (level < quest.level) return false;
    const completedIds = completedOverride ?? [...this.completed];
    if (completedIds.includes(id)) return false;
    if (quest.requires && !completedIds.includes(quest.requires)) return false;
    return true;
  }

  start(id: string, level = 1): QuestStartResult {
    const quest = this.definitions.get(id);
    if (!quest) return { ok: false, reason: 'unknown_quest' };
    if (this.completed.has(id)) return { ok: false, quest, reason: 'already_completed' };
    if (this.failed.has(id)) return { ok: false, quest, reason: 'failed' };
    if (this.isActive(id)) return { ok: false, quest, reason: 'already_active' };
    if (level < quest.level) return { ok: false, quest, reason: 'level_too_low' };
    if (quest.requires && !this.completed.has(quest.requires)) {
      return { ok: false, quest, reason: 'requirements_missing' };
    }

    const state: ActiveQuest = {
      id,
      objectives: quest.objectives.map(objective => ({ done: 0 })),
      started: true,
      completed: false,
      stage: 0,
    };
    this.active.set(id, state);
    this.options.onQuestStarted?.(quest);
    bus.emit('quest', { id, event: 'started', quest });
    return { ok: true, quest };
  }

  /** Inicia automáticamente las misiones marcadas como autoStart. */
  startAutoStart(level = 1): QuestDef[] {
    const started: QuestDef[] = [];
    for (const quest of this.all()) {
      if (!quest.autoStart || !this.canStart(quest.id, level)) continue;
      const result = this.start(quest.id, level);
      if (result.ok) started.push(quest);
    }
    return started;
  }

  progress(id: string): { done: number; required: number; complete: boolean } | undefined {
    const quest = this.definitions.get(id);
    const state = this.active.get(id);
    if (!quest || !state) return undefined;
    const required = quest.objectives.reduce((total, objective) => total + Math.max(1, objective.count ?? 1), 0);
    const done = state.objectives.reduce((total, objective) => total + objective.done, 0);
    return { done, required, complete: this.isReadyToComplete(id) };
  }

  /** Informa progreso por tipo y objetivo; target vacío afecta a todos. */
  report(
    type: ObjectiveProgressType,
    target?: string,
    amount = 1,
  ): QuestProgressResult {
    const increment = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
    let updated = 0;
    let advanced = 0;
    const completedNow: string[] = [];

    for (const [questId, state] of this.active) {
      const quest = this.definitions.get(questId);
      if (!quest || state.completed || !increment) continue;

      quest.objectives.forEach((objective, index) => {
        if (objective.type !== type) return;
        if (target && objective.target && objective.target !== target) return;
        if (target && !objective.target) {
          // Un objetivo sin target solo avanza si el evento es indiscriminado.
          if (target !== '*') return;
        }

        const required = Math.max(1, objective.count ?? 1);
        const before = state.objectives[index]?.done ?? 0;
        const after = Math.min(required, before + increment);
        state.objectives[index] = { done: after };
        updated++;
        if (after > before) advanced++;
      });

      if (this.isReadyToComplete(questId)) {
        const result = this.complete(questId);
        if (result.ok) completedNow.push(questId);
      }
    }

    if (updated) bus.emit('quest', { event: 'progress', type, target, updated, advanced });
    return { updated, advanced, completed: completedNow };
  }

  reportKill(enemyId: string, amount = 1): QuestProgressResult {
    return this.report('kill', enemyId, amount);
  }

  reportTalk(npcId: string): QuestProgressResult {
    return this.report('talk', npcId);
  }

  reportInteract(target: string, amount = 1): QuestProgressResult {
    return this.report('interact', target, amount);
  }

  reportCraft(itemId: string, amount = 1): QuestProgressResult {
    return this.report('craft', itemId, amount);
  }

  reportEquip(itemId: string): QuestProgressResult {
    return this.report('equip', itemId);
  }

  reportSkill(skillId: string): QuestProgressResult {
    return this.report('skill', skillId);
  }

  reportExplore(target: string): QuestProgressResult {
    return this.report('explore', target);
  }

  reportEscort(target: string): QuestProgressResult {
    return this.report('escort', target);
  }

  reportBoss(bossId: string): QuestProgressResult {
    return this.report('boss', bossId);
  }

  /** Actualiza objetivos de región/localización y los completa al entrar. */
  updatePosition(x: number, z: number): QuestProgressResult {
    let updated = 0;
    let advanced = 0;
    const completedNow: string[] = [];

    for (const [questId, state] of this.active) {
      const quest = this.definitions.get(questId);
      if (!quest || state.completed) continue;

      quest.objectives.forEach((objective, index) => {
        if (objective.type !== 'reach') return;
        if (objective.x === undefined || objective.z === undefined) return;
        const radius = Math.max(0.5, objective.radius ?? 8);
        const distance = Math.hypot(x - objective.x, z - objective.z);
        if (distance > radius) return;

        const latch = `${questId}:${index}`;
        if (this.reached.has(latch)) return;
        const required = Math.max(1, objective.count ?? 1);
        const before = state.objectives[index]?.done ?? 0;
        const after = Math.min(required, before + 1);
        state.objectives[index] = { done: after };
        this.reached.add(latch);
        updated++;
        if (after > before) advanced++;
      });

      if (this.isReadyToComplete(questId)) {
        const result = this.complete(questId);
        if (result.ok) completedNow.push(questId);
      }
    }

    return { updated, advanced, completed: completedNow };
  }

  /** Sincroniza objetivos de colección con las existencias del inventario. */
  syncCollectObjectives(count: (itemId: string) => number): QuestProgressResult {
    let updated = 0;
    let advanced = 0;
    const completedNow: string[] = [];

    for (const [questId, state] of this.active) {
      const quest = this.definitions.get(questId);
      if (!quest || state.completed) continue;

      quest.objectives.forEach((objective, index) => {
        if (objective.type !== 'collect' || !objective.target) return;
        const required = Math.max(1, objective.count ?? 1);
        const available = Math.max(0, Math.floor(count(objective.target)));
        const before = state.objectives[index]?.done ?? 0;
        const after = Math.min(required, Math.max(before, available));
        state.objectives[index] = { done: after };
        updated++;
        if (after > before) advanced++;
      });

      if (this.isReadyToComplete(questId)) {
        const result = this.complete(questId);
        if (result.ok) completedNow.push(questId);
      }
    }

    return { updated, advanced, completed: completedNow };
  }

  isReadyToComplete(id: string): boolean {
    const quest = this.definitions.get(id);
    const state = this.active.get(id);
    if (!quest || !state || state.completed) return false;
    return quest.objectives.every((objective, index) => {
      const required = Math.max(1, objective.count ?? 1);
      return (state.objectives[index]?.done ?? 0) >= required;
    });
  }

  complete(id: string): QuestCompletionResult {
    const quest = this.definitions.get(id);
    const state = this.active.get(id);
    if (!quest) return { ok: false, reason: 'unknown_quest' };
    if (this.completed.has(id)) return { ok: false, quest, reason: 'already_completed' };
    if (!state) return { ok: false, quest, reason: 'not_active' };
    if (!this.isReadyToComplete(id)) return { ok: false, quest, reason: 'not_complete' };
    if (!this.applyRewards(quest)) return { ok: false, quest, reason: 'reward_failed' };

    state.completed = true;
    state.started = true;
    this.completed.add(id);
    this.active.delete(id);
    this.options.onQuestCompleted?.(quest);
    bus.emit('quest', { id, event: 'completed', quest, rewards: quest.rewards });
    return { ok: true, quest, rewards: quest.rewards };
  }

  fail(id: string): boolean {
    const quest = this.definitions.get(id);
    const state = this.active.get(id);
    if (!quest || !state || this.completed.has(id)) return false;
    this.failed.add(id);
    this.active.delete(id);
    bus.emit('quest', { id, event: 'failed', quest });
    return true;
  }

  abandon(id: string): boolean {
    const state = this.active.get(id);
    if (!state) return false;
    this.active.delete(id);
    bus.emit('quest', { id, event: 'abandoned' });
    return true;
  }

  load(data: Pick<PlayerSave, 'quests'>): void {
    this.active.clear();
    this.completed.clear();
    this.failed.clear();
    this.reached.clear();

    const questData = data.quests ?? { active: [], completed: [], failed: [] };
    for (const id of questData.completed ?? []) {
      if (this.definitions.has(id)) this.completed.add(id);
    }
    for (const id of questData.failed ?? []) {
      if (this.definitions.has(id)) this.failed.add(id);
    }
    for (const saved of questData.active ?? []) {
      const quest = this.definitions.get(saved.id);
      if (!quest || this.completed.has(saved.id)) continue;
      const state: ActiveQuest = {
        id: saved.id,
        objectives: quest.objectives.map((objective, index) => ({
          done: Math.min(
            Math.max(1, objective.count ?? 1),
            Math.max(0, Math.floor(saved.objectives?.[index]?.done ?? 0)),
          ),
        })),
        started: saved.started !== false,
        completed: false,
        timer: saved.timer,
        stage: saved.stage,
      };
      this.active.set(saved.id, state);
    }
  }

  serialize(): PlayerSave['quests'] {
    return {
      active: [...this.active.values()].map(state => this.cloneState(state)),
      completed: [...this.completed],
      failed: [...this.failed],
    };
  }

  private applyRewards(quest: QuestDef): boolean {
    const rewards = quest.rewards;
    if (rewards.items?.length) {
      const result = this.options.addItems?.(rewards.items);
      if (result === false) return false;
    }
    if (rewards.gold) {
      const result = this.options.addGold?.(rewards.gold);
      if (result === false) return false;
    }
    if (rewards.xp) {
      const result = this.options.addXp?.(rewards.xp);
      if (result === false) return false;
    }
    for (const rep of rewards.rep ?? []) {
      const result = this.options.addReputation?.(rep.faction, rep.amount);
      if (result === false) return false;
    }
    if (rewards.skillPoints) {
      const result = this.options.addSkillPoints?.(rewards.skillPoints);
      if (result === false) return false;
    }
    return true;
  }

  private cloneState(state: ActiveQuest): ActiveQuest {
    return {
      id: state.id,
      objectives: state.objectives.map(objective => ({ ...objective })),
      started: state.started,
      completed: state.completed,
      timer: state.timer,
      stage: state.stage,
    };
  }
}
