/** Compact structure-of-arrays store for hot gameplay entity state. */
export type EntityId = number;

export const enum EntityComponent {
  Transform = 1 << 0,
  Velocity = 1 << 1,
  Health = 1 << 2,
  Faction = 1 << 3,
  AIState = 1 << 4,
  Renderable = 1 << 5,
  Collider = 1 << 6,
  Interactable = 1 << 7,
  Inventory = 1 << 8,
  Schedule = 1 << 9,
}

const enum AIStateCode {
  Idle, Chase, Windup, Attack, Hurt, Dead, Patrol, Defend, Work, Rest,
  Socialize, Mission, Heal, Court, Walk, Run, Jump, Fall, Dodge, Cast,
}
const AI_STATE_TO_CODE: Record<string, AIStateCode> = {
  idle: AIStateCode.Idle, chase: AIStateCode.Chase, windup: AIStateCode.Windup,
  attack: AIStateCode.Attack, hurt: AIStateCode.Hurt, dead: AIStateCode.Dead,
  patrol: AIStateCode.Patrol, defend: AIStateCode.Defend, work: AIStateCode.Work,
  rest: AIStateCode.Rest, socialize: AIStateCode.Socialize, mission: AIStateCode.Mission,
  heal: AIStateCode.Heal, court: AIStateCode.Court,
  walk: AIStateCode.Walk, run: AIStateCode.Run, jump: AIStateCode.Jump,
  fall: AIStateCode.Fall, dodge: AIStateCode.Dodge, cast: AIStateCode.Cast,
  heavy: AIStateCode.Attack,
};
const AI_CODE_TO_STATE = [
  'idle', 'chase', 'windup', 'attack', 'hurt', 'dead', 'patrol', 'defend',
  'work', 'rest', 'socialize', 'mission', 'heal', 'court', 'walk', 'run',
  'jump', 'fall', 'dodge', 'cast',
] as const;

/** Enemy and NPC simulation state stored contiguously for cache-friendly iteration. */
export class EntityStore {
  private masks = new Uint16Array(64);
  private active = new Uint8Array(64);
  x = new Float32Array(64);
  y = new Float32Array(64);
  z = new Float32Array(64);
  vx = new Float32Array(64);
  vy = new Float32Array(64);
  vz = new Float32Array(64);
  health = new Float32Array(64);
  maxHealth = new Float32Array(64);
  faction = new Uint16Array(64);
  aiState = new Uint8Array(64);
  colliderRadius = new Float32Array(64);
  inventoryIndex = new Int32Array(64);
  scheduleIndex = new Int32Array(64);
  private free: number[] = [];
  private length = 0;

  create(mask: number): EntityId {
    const id = this.free.pop() ?? this.length++;
    this.ensureCapacity(id + 1);
    this.active[id] = 1;
    this.masks[id] = mask;
    this.x[id] = this.y[id] = this.z[id] = 0;
    this.vx[id] = this.vy[id] = this.vz[id] = 0;
    this.health[id] = this.maxHealth[id] = 0;
    this.faction[id] = this.aiState[id] = 0;
    this.colliderRadius[id] = 0;
    this.inventoryIndex[id] = -1;
    this.scheduleIndex[id] = -1;
    return id;
  }

  destroy(id: EntityId): void {
    if (!this.has(id)) return;
    this.active[id] = 0;
    this.masks[id] = 0;
    this.free.push(id);
  }

  has(id: EntityId, component?: EntityComponent): boolean {
    if (id < 0 || id >= this.length || this.active[id] !== 1) return false;
    return component === undefined || (this.masks[id] & component) !== 0;
  }

  setAIState(id: EntityId, state: string): void {
    if (this.has(id, EntityComponent.AIState)) this.aiState[id] = AI_STATE_TO_CODE[state] ?? AIStateCode.Idle;
  }

  getAIState(id: EntityId): string {
    return AI_CODE_TO_STATE[this.aiState[id]] ?? 'idle';
  }

  *query(required: number): IterableIterator<EntityId> {
    for (let id = 0; id < this.length; id++) {
      if (this.active[id] && (this.masks[id] & required) === required) yield id;
    }
  }

  private ensureCapacity(required: number): void {
    if (required <= this.active.length) return;
    let capacity = this.active.length;
    while (capacity < required) capacity *= 2;
    this.masks = grow(this.masks, capacity);
    this.active = grow(this.active, capacity);
    this.x = grow(this.x, capacity); this.y = grow(this.y, capacity); this.z = grow(this.z, capacity);
    this.vx = grow(this.vx, capacity); this.vy = grow(this.vy, capacity); this.vz = grow(this.vz, capacity);
    this.health = grow(this.health, capacity); this.maxHealth = grow(this.maxHealth, capacity);
    this.faction = grow(this.faction, capacity); this.aiState = grow(this.aiState, capacity);
    this.colliderRadius = grow(this.colliderRadius, capacity); this.inventoryIndex = grow(this.inventoryIndex, capacity);
    this.scheduleIndex = grow(this.scheduleIndex, capacity);
  }
}

function grow<T extends Float32Array | Uint8Array | Uint16Array | Int32Array>(source: T, capacity: number): T {
  const ArrayType = source.constructor as new (length: number) => T;
  const target = new ArrayType(capacity);
  target.set(source);
  return target;
}

export const gameplayEntityStore = new EntityStore();
