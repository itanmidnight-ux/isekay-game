import { bus } from '../core/Bus';
import type {
  EquipSet,
  EquipSlot,
  ItemDef,
  ItemStack,
  ItemStats,
  PlayerSave,
  StatKey,
} from '../data/types';
import { repairWeapon, wearWeapon, weaponCondition } from './WeaponCondition';

const EQUIP_SLOTS: EquipSlot[] = [
  'weapon', 'offhand', 'armor', 'helmet', 'gloves', 'boots', 'ring', 'amulet',
];

export interface InventoryOptions {
  capacity?: number;
  defaultStack?: number;
}

export interface InventoryUseState {
  hp: number;
  mp: number;
  maxHp?: number;
  maxMp?: number;
  stamina?: number;
  xp?: number;
  stats?: Partial<Record<StatKey, number>>;
}

export interface UseItemResult {
  ok: boolean;
  used: number;
  effect?: ItemDef['effect'];
  message?: string;
  reason?: string;
}

export interface InventorySnapshot {
  inventory: ItemStack[];
  equipped: EquipSet;
}

/**
 * Estado de inventario y equipo. No conoce la partida ni modifica el save:
 * el orquestador decide cuándo serializar sus datos.
 */
export class InventorySystem {
  readonly capacity: number;
  readonly defaultStack: number;
  private readonly catalog = new Map<string, ItemDef>();
  private readonly stacks: ItemStack[] = [];
  private readonly equipment: EquipSet = {};

  constructor(items: readonly ItemDef[] = [], options: InventoryOptions = {}) {
    this.capacity = Math.max(1, Math.floor(options.capacity ?? 40));
    this.defaultStack = Math.max(1, Math.floor(options.defaultStack ?? 99));
    for (const item of items) this.catalog.set(item.id, item);
  }

  item(id: string): ItemDef | undefined {
    return this.catalog.get(id);
  }

  hasItem(id: string): boolean {
    return this.catalog.has(id);
  }

  /** Copia segura para que la interfaz no pueda mutar el estado interno. */
  entries(): ItemStack[] {
    return this.stacks.map(stack => ({ ...stack }));
  }

  get size(): number {
    return this.stacks.length;
  }

  get freeSlots(): number {
    return Math.max(0, this.capacity - this.stacks.length);
  }

  count(id: string): number {
    return this.stacks.reduce((total, stack) => total + (stack.id === id ? stack.qty : 0), 0);
  }

  countIncludingEquipped(id: string): number {
    let total = this.count(id);
    for (const slot of EQUIP_SLOTS) {
      const equipped = this.equipment[slot];
      if (equipped?.id === id) total += equipped.qty;
    }
    return total;
  }

  has(id: string, qty = 1): boolean {
    return this.count(id) >= this.normalizeQuantity(qty);
  }

  maxStack(id: string): number {
    const item = this.catalog.get(id);
    if (!item) return 0;
    if (item.slot) return Math.max(1, item.stack ?? 1);
    return Math.max(1, item.stack ?? this.defaultStack);
  }

  /** Añade objetos y devuelve cuántos pudieron añadirse realmente. */
  add(id: string, qty = 1, durability?: number): number {
    return this.addInternal(id, qty, durability, true);
  }

  private addInternal(id: string, qty: number, durability: number | undefined, emitLoot: boolean): number {
    const amount = this.normalizeQuantity(qty);
    if (!amount) return 0;

    const item = this.catalog.get(id);
    if (!item) return 0;
    const itemDurability = item.weapon
      ? (Number.isFinite(durability) ? Math.max(0, Math.min(100, durability!)) : 100)
      : undefined;

    const limit = this.maxStack(id);
    let remaining = amount;
    let added = 0;

    const existing = this.stacks.find(stack => stack.id === id && stack.durability === itemDurability && stack.qty < limit);
    if (existing) {
      const room = limit - existing.qty;
      const accepted = Math.min(room, remaining);
      existing.qty += accepted;
      remaining -= accepted;
      added += accepted;
    }

    while (remaining > 0 && this.stacks.length < this.capacity) {
      const accepted = Math.min(limit, remaining);
      this.stacks.push({ id, qty: accepted, ...(itemDurability === undefined ? {} : { durability: itemDurability }) });
      remaining -= accepted;
      added += accepted;
    }

    if (emitLoot && added > 0) bus.emit('loot', { id, qty: added, kind: item.kind });
    return added;
  }

  /** Retira objetos del inventario, no del equipo. */
  remove(id: string, qty = 1): number {
    const amount = this.normalizeQuantity(qty);
    if (!amount) return 0;

    let remaining = amount;
    let removed = 0;

    for (let i = this.stacks.length - 1; i >= 0 && remaining > 0; i--) {
      const stack = this.stacks[i];
      if (stack.id !== id) continue;
      const accepted = Math.min(stack.qty, remaining);
      stack.qty -= accepted;
      remaining -= accepted;
      removed += accepted;
      if (stack.qty === 0) this.stacks.splice(i, 1);
    }

    return removed;
  }

  consume(id: string, qty = 1): number {
    return this.remove(id, qty);
  }

  clear(): void {
    this.stacks.length = 0;
    for (const slot of EQUIP_SLOTS) delete this.equipment[slot];
  }

  canEquip(id: string): boolean {
    const item = this.catalog.get(id);
    return !!item?.slot && this.count(id) > 0;
  }

  /** Equipa una unidad y devuelve al inventario el objeto anterior. */
  equip(id: string): boolean {
    const item = this.catalog.get(id);
    if (!item?.slot || !this.count(id)) return false;

    const slot = item.slot;
    const previous = this.equipment[slot];
    const index = this.stacks.findIndex(stack => stack.id === id && stack.qty > 0);
    const selected = this.stacks[index];
    if (!selected) return false;
    const stacksBefore = this.stacks.map(stack => ({ ...stack }));
    const equipped: ItemStack = { id, qty: 1, ...(item.weapon ? { durability: weaponCondition(selected.durability) } : {}) };
    selected.qty--;
    if (selected.qty === 0) this.stacks.splice(index, 1);

    if (previous) {
      const restored = this.addInternal(previous.id, previous.qty, previous.durability, false);
      if (restored !== previous.qty) {
        this.stacks.splice(0, this.stacks.length, ...stacksBefore);
        return false;
      }
    }

    this.equipment[slot] = equipped;
    bus.emit('equip', { id, slot, action: 'equip' });
    return true;
  }

  unequip(slot: EquipSlot): boolean {
    const equipped = this.equipment[slot];
    if (!equipped) return false;
    const stacksBefore = this.stacks.map(stack => ({ ...stack }));
    if (this.addInternal(equipped.id, equipped.qty, equipped.durability, false) !== equipped.qty) {
      this.stacks.splice(0, this.stacks.length, ...stacksBefore);
      return false;
    }
    delete this.equipment[slot];
    bus.emit('equip', { id: equipped.id, slot, action: 'unequip' });
    return true;
  }

  equippedItem(slot: EquipSlot): ItemStack | undefined {
    const equipped = this.equipment[slot];
    return equipped ? { ...equipped } : undefined;
  }

  currentWeaponCondition() {
    return weaponCondition(this.equipment.weapon?.durability);
  }

  wearEquippedWeapon(amount: number) {
    const weapon = this.equipment.weapon;
    if (!weapon || !this.catalog.get(weapon.id)?.weapon) return 100;
    return wearWeapon(weapon, amount);
  }

  repairEquippedWeapon() {
    const weapon = this.equipment.weapon;
    return !!weapon && !!this.catalog.get(weapon.id)?.weapon && repairWeapon(weapon);
  }

  equipmentSnapshot(): EquipSet {
    const out: EquipSet = {};
    for (const slot of EQUIP_SLOTS) {
      if (this.equipment[slot]) out[slot] = { ...this.equipment[slot] };
    }
    return out;
  }

  totalArmor(): number {
    return EQUIP_SLOTS.reduce((total, slot) => {
      const id = this.equipment[slot]?.id;
      return total + (id ? this.catalog.get(id)?.armor ?? 0 : 0);
    }, 0);
  }

  equipmentStats(): ItemStats {
    const stats: ItemStats = {};
    for (const slot of EQUIP_SLOTS) {
      const id = this.equipment[slot]?.id;
      const itemStats = id ? this.catalog.get(id)?.stats : undefined;
      if (!itemStats) continue;
      for (const [key, value] of Object.entries(itemStats)) {
        const stat = key as keyof ItemStats;
        (stats[stat] as number) = ((stats[stat] as number | undefined) ?? 0) + (value ?? 0);
      }
    }
    return stats;
  }

  /** Consume un consumible y aplica su efecto al estado recibido. */
  useItem(id: string, state: InventoryUseState): UseItemResult {
    const item = this.catalog.get(id);
    if (!item) return { ok: false, used: 0, reason: 'unknown_item' };
    if (!item.effect) return { ok: false, used: 0, reason: 'not_consumable' };
    if (!this.has(id, 1)) return { ok: false, used: 0, reason: 'missing_item' };

    const effect = item.effect;
    let message = '';
    switch (effect.type) {
      case 'heal': {
        const before = state.hp;
        state.hp = state.maxHp === undefined
          ? state.hp + effect.amount
          : Math.min(state.maxHp, state.hp + effect.amount);
        message = `Recuperas ${Math.max(0, state.hp - before)} de vida.`;
        break;
      }
      case 'mana': {
        const before = state.mp;
        state.mp = state.maxMp === undefined
          ? state.mp + effect.amount
          : Math.min(state.maxMp, state.mp + effect.amount);
        message = `Recuperas ${Math.max(0, state.mp - before)} de maná.`;
        break;
      }
      case 'stamina': {
        const before = state.stamina ?? 0;
        state.stamina = Math.max(0, before + effect.amount);
        message = `Modificas tu resistencia (${state.stamina}).`;
        break;
      }
      case 'buff': {
        const stat = effect.stat;
        if (stat && state.stats) state.stats[stat] = (state.stats[stat] ?? 0) + effect.amount;
        message = stat ? `Aumentas ${stat} temporalmente.` : 'Aplicas un efectoTemporal.';
        break;
      }
      case 'xp':
        if (state.xp !== undefined) state.xp += effect.amount;
        message = `Ganas ${effect.amount} puntos de experiencia.`;
        break;
      case 'cure':
        message = 'El estado anormal ha sido curado.';
        break;
    }

    this.remove(id, 1);
    bus.emit('notify', { message, item: id, effect });
    return { ok: true, used: 1, effect, message };
  }

  load(data: Pick<PlayerSave, 'inventory' | 'equipped'>): void {
    this.stacks.length = 0;
    for (const slot of EQUIP_SLOTS) delete this.equipment[slot];

    for (const stack of data.inventory ?? []) {
      if (!this.catalog.has(stack.id)) continue;
      const amount = this.normalizeQuantity(stack.qty);
      if (!amount) continue;
      let remaining = amount;
      while (remaining > 0 && this.stacks.length < this.capacity) {
        const accepted = Math.min(this.maxStack(stack.id), remaining);
        const item = this.catalog.get(stack.id);
        const durability = item?.weapon ? weaponCondition(stack.durability) : undefined;
        this.stacks.push({ id: stack.id, qty: accepted, ...(durability === undefined ? {} : { durability }) });
        remaining -= accepted;
      }
    }

    for (const slot of EQUIP_SLOTS) {
      const equipped = data.equipped?.[slot];
      if (!equipped || !this.catalog.has(equipped.id)) continue;
      const item = this.catalog.get(equipped.id);
      if (!item?.slot || item.slot !== slot) continue;
      this.equipment[slot] = {
        id: equipped.id, qty: 1,
        ...(item.weapon ? { durability: weaponCondition(equipped.durability) } : {}),
      };
    }
  }

  serialize(): InventorySnapshot {
    return {
      inventory: this.entries(),
      equipped: this.equipmentSnapshot(),
    };
  }

  private normalizeQuantity(qty: number): number {
    if (!Number.isFinite(qty) || qty <= 0) return 0;
    return Math.floor(qty);
  }
}
