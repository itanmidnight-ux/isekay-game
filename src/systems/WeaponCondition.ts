import type { ItemStack } from '../data/types';

export const MAX_WEAPON_CONDITION = 100;

export function weaponCondition(value: number | undefined) {
  return Number.isFinite(value) ? Math.max(0, Math.min(MAX_WEAPON_CONDITION, value)) : MAX_WEAPON_CONDITION;
}

export function wearWeapon(item: ItemStack | undefined, amount: number) {
  if (!item || !Number.isFinite(amount) || amount <= 0) return weaponCondition(item?.durability);
  const next = Math.max(0, weaponCondition(item.durability) - amount);
  item.durability = next;
  return next;
}

export function weaponPowerMultiplier(condition: number) {
  const value = Number.isFinite(condition) ? Math.max(0, Math.min(MAX_WEAPON_CONDITION, condition)) : MAX_WEAPON_CONDITION;
  return Math.round((0.55 + value * 0.0045) * 10000) / 10000;
}

export function weaponRepairCost(price: number, condition: number) {
  if (!Number.isFinite(price) || price <= 0) return 0;
  const value = Number.isFinite(condition) ? Math.max(0, Math.min(MAX_WEAPON_CONDITION, condition)) : MAX_WEAPON_CONDITION;
  if (value >= MAX_WEAPON_CONDITION) return 0;
  return Math.max(1, Math.ceil(price * (MAX_WEAPON_CONDITION - value) / MAX_WEAPON_CONDITION * 0.25));
}

export function repairWeapon(item: ItemStack | undefined) {
  if (!item) return false;
  item.durability = MAX_WEAPON_CONDITION;
  return true;
}
