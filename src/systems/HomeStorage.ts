import type { ItemStack, PlayerSave } from '../data/types';
import type { InventorySystem } from './Inventory';

/** Persistent, separate item storage for each owned home. */
export class HomeStorageSystem {
  private homes = new Map<string, ItemStack[]>();

  load(data: PlayerSave['homeStorage'] | undefined) {
    this.homes.clear();
    if (!data || typeof data !== 'object') return;
    for (const [homeId, stacks] of Object.entries(data)) {
      if (!Array.isArray(stacks)) continue;
      const valid = stacks.filter(stack => typeof stack.id === 'string' && Number.isInteger(stack.qty) && stack.qty > 0)
        .map(stack => ({ id: stack.id, qty: stack.qty }));
      if (valid.length) this.homes.set(homeId, valid);
    }
  }

  entries(homeId: string): ItemStack[] {
    return (this.homes.get(homeId) ?? []).map(stack => ({ ...stack }));
  }

  deposit(homeId: string, itemId: string, quantity: number, inventory: InventorySystem): number {
    const moved = inventory.remove(itemId, quantity);
    if (!moved) return 0;
    const stacks = this.homes.get(homeId) ?? [];
    const existing = stacks.find(stack => stack.id === itemId);
    if (existing) existing.qty += moved;
    else stacks.push({ id: itemId, qty: moved });
    this.homes.set(homeId, stacks);
    return moved;
  }

  withdraw(homeId: string, itemId: string, quantity: number, inventory: InventorySystem): number {
    const stacks = this.homes.get(homeId);
    const stored = stacks?.find(stack => stack.id === itemId);
    if (!stacks || !stored) return 0;
    const moved = inventory.add(itemId, Math.min(stored.qty, Math.max(0, Math.floor(quantity))));
    stored.qty -= moved;
    if (stored.qty <= 0) stacks.splice(stacks.indexOf(stored), 1);
    if (!stacks.length) this.homes.delete(homeId);
    return moved;
  }

  serialize(): NonNullable<PlayerSave['homeStorage']> {
    return Object.fromEntries([...this.homes].map(([homeId, stacks]) => [homeId, stacks.map(stack => ({ ...stack }))]));
  }
}

export function homePurchasePrice(width: number, depth: number, townId: string): number {
  const area = Math.max(1, Number.isFinite(width * depth) ? width * depth : 1);
  const townFactor = townId === 'aldoria' || townId === 'kharun' || townId === 'fangoria' ? 1.55 : 1;
  return Math.round((350 + area * 12) * townFactor);
}
