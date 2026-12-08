import type { RecipeDef } from '../data/types';
import { RECIPE_BY_ID } from '../data/items';

export type ForgeOrderStatus = 'working' | 'ready' | 'claimed';
export interface ForgeOrderSave {
  id: string;
  recipeId: string;
  quantity: number;
  laborCost: number;
  createdAt: number;
  readyAt: number;
  status: ForgeOrderStatus;
}

/** Persistent commissions paid up front and delivered on the game clock. */
export class ForgeOrderSystem {
  private orders: ForgeOrderSave[] = [];
  private nextId = 1;

  load(saved: readonly ForgeOrderSave[] = []) {
    const seen = new Set<string>();
    this.orders = (Array.isArray(saved) ? saved : []).filter(order => {
      if (!order || typeof order.id !== 'string' || !order.id || seen.has(order.id) ||
        typeof order.recipeId !== 'string' || !RECIPE_BY_ID.has(order.recipeId) ||
        !Number.isInteger(order.quantity) || order.quantity < 1 || order.quantity > 10 ||
        !Number.isFinite(order.laborCost) || order.laborCost < 0 ||
        !Number.isFinite(order.createdAt) || order.createdAt < 0 ||
        !Number.isFinite(order.readyAt) || order.readyAt < order.createdAt ||
        !['working', 'ready', 'claimed'].includes(order.status)) return false;
      seen.add(order.id);
      return true;
    }).map(order => ({ ...order }));
    this.nextId = this.orders.reduce((next, order) => {
      const suffix = Number(order.id.slice(order.id.lastIndexOf('-') + 1));
      return Number.isInteger(suffix) ? Math.max(next, suffix + 1) : next;
    }, 1);
  }

  commission(recipe: RecipeDef, quantity: number, laborCost: number, now: number): ForgeOrderSave | undefined {
    const count = Math.floor(quantity);
    if (count < 1 || count > 10 || this.orders.filter(order => order.status !== 'claimed').length >= 8 ||
      !RECIPE_BY_ID.has(recipe.id) || !Number.isFinite(now) || now < 0 ||
      !Number.isFinite(recipe.time) || recipe.time < 0 || !Number.isFinite(laborCost) || laborCost < 0) return undefined;
    const order: ForgeOrderSave = {
      id: `forge-${this.nextId++}`,
      recipeId: recipe.id,
      quantity: count,
      laborCost: Math.floor(laborCost),
      createdAt: now,
      readyAt: now + Math.max(1, recipe.time),
      status: 'working',
    };
    this.orders.push(order);
    return { ...order };
  }

  advance(now: number): ForgeOrderSave[] {
    if (!Number.isFinite(now) || now < 0) return [];
    const completed: ForgeOrderSave[] = [];
    for (const order of this.orders) {
      if (order.status === 'working' && now >= order.readyAt) {
        order.status = 'ready';
        completed.push({ ...order });
      }
    }
    return completed;
  }

  claim(id: string, now: number): ForgeOrderSave | undefined {
    if (!id || !Number.isFinite(now) || now < 0) return undefined;
    this.advance(now);
    const order = this.orders.find(candidate => candidate.id === id && candidate.status === 'ready');
    if (!order) return undefined;
    order.status = 'claimed';
    return { ...order };
  }

  list(): ForgeOrderSave[] { return this.orders.map(order => ({ ...order })); }
  serialize(): ForgeOrderSave[] { return this.list(); }
}
