import { hash, mulberry32 } from '../core/MathUtils';

export interface RaidSettlement {
  id: string;
  regionId: string;
  radius: number;
  x: number;
  z: number;
}

export const VILLAGE_RAID_INTERVAL = 480;
export const VILLAGE_RAID_DURATION = 120;
const MAX_RESTORABLE_RAID_ENEMIES = 4;

export interface VillageRaidState {
  id: string;
  townId: string;
  startedAt: number;
  resolveAt: number;
  remaining: number;
}

export interface VillageRaidSave {
  active?: VillageRaidState;
  damagedVillages: { townId: string; severity: number }[];
}

/** Small persistent campaign state; combat actors themselves are reconstructed on load. */
export class VillageRaidManager {
  private active?: VillageRaidState;
  private damaged = new Map<string, number>();

  start(townId: string, gameTime: number, enemies: number) {
    if (this.active || !townId || !Number.isFinite(gameTime) || gameTime < 0 || !Number.isFinite(enemies) || enemies <= 0) return undefined;
    const remaining = Math.min(MAX_RESTORABLE_RAID_ENEMIES, Math.floor(enemies));
    if (remaining <= 0) return undefined;
    const id = `${townId}_${Math.floor(gameTime)}`;
    this.active = { id, townId, startedAt: gameTime, resolveAt: gameTime + VILLAGE_RAID_DURATION, remaining };
    return { ...this.active };
  }

  recordKill(tags: readonly string[] = []) {
    if (!this.active || !tags.includes('village_raid') || !tags.includes(`raid_${this.active.id}`)) return undefined;
    this.active.remaining = Math.max(0, this.active.remaining - 1);
    if (this.active.remaining > 0) return undefined;
    const result = { ...this.active, outcome: 'repelled' as const };
    this.active = undefined;
    this.damaged.delete(result.townId);
    return result;
  }

  update(gameTime: number) {
    if (!this.active || gameTime < this.active.resolveAt) return undefined;
    const result = { ...this.active, outcome: 'failed' as const };
    this.active = undefined;
    this.damaged.set(result.townId, Math.min(3, (this.damaged.get(result.townId) ?? 0) + 1));
    return result;
  }

  priceMultiplier(townId: string) { return 1 + (this.damaged.get(townId) ?? 0) * 0.12; }
  damageLevel(townId: string) { return this.damaged.get(townId) ?? 0; }

  repairOne(townId: string) {
    const severity = this.damageLevel(townId);
    if (!severity) return 0;
    if (severity === 1) this.damaged.delete(townId);
    else this.damaged.set(townId, severity - 1);
    return severity - 1;
  }

  serialize(): VillageRaidSave {
    return { active: this.active ? { ...this.active } : undefined,
      damagedVillages: [...this.damaged].map(([townId, severity]) => ({ townId, severity })) };
  }

  load(save?: VillageRaidSave) {
    const active = save?.active;
    const validActive = active && typeof active.id === 'string' && active.id.length > 0
      && typeof active.townId === 'string' && active.townId.length > 0
      && Number.isFinite(active.startedAt) && active.startedAt >= 0
      && Number.isFinite(active.resolveAt) && active.resolveAt >= active.startedAt
      && Number.isInteger(active.remaining) && active.remaining > 0
      && active.remaining <= MAX_RESTORABLE_RAID_ENEMIES;
    this.active = validActive ? { ...active } : undefined;
    this.damaged.clear();
    const entries = Array.isArray(save?.damagedVillages) ? save.damagedVillages : [];
    for (const entry of entries) {
      if (entry && typeof entry.townId === 'string' && entry.townId.length > 0 && Number.isFinite(entry.severity)) {
        this.damaged.set(entry.townId, Math.max(0, Math.min(3, Math.floor(entry.severity))));
      }
    }
  }

  get current() { return this.active ? { ...this.active } : undefined; }
}

export function raidDue(gameTime: number, lastRaidAt: number, playerLevel: number, warEnded: boolean) {
  return !warEnded && playerLevel >= 12 && gameTime - lastRaidAt >= VILLAGE_RAID_INTERVAL;
}

/** Pick only a small non-demon settlement within sight of the active area. */
export function nearestRaidSettlement(settlements: readonly RaidSettlement[], x: number, z: number) {
  let nearest: RaidSettlement | undefined;
  let best = Infinity;
  for (const town of settlements) {
    if (town.radius > 42 || town.regionId === 'imperio_demoniaco') continue;
    const distance = Math.hypot(town.x - x, town.z - z);
    if (distance > town.radius + 20 || distance >= best) continue;
    nearest = town;
    best = distance;
  }
  return nearest;
}

export function raidSpawnPoints(town: RaidSettlement, gameTime: number, count = 4, playerX = town.x, playerZ = town.z) {
  const random = mulberry32(hash(`${town.id}_${Math.floor(gameTime / VILLAGE_RAID_INTERVAL)}_raid`));
  const angle = random() * Math.PI * 2;
  const dx = playerX - town.x, dz = playerZ - town.z;
  const distance = Math.hypot(dx, dz);
  const reach = Math.max(0, town.radius * 0.62);
  const centerX = distance > reach ? town.x + dx / distance * reach : playerX;
  const centerZ = distance > reach ? town.z + dz / distance * reach : playerZ;
  const points: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const a = angle + i * Math.PI * 2 / count;
    const radius = 5 + random() * 5;
    points.push([centerX + Math.cos(a) * radius, centerZ + Math.sin(a) * radius]);
  }
  return points;
}
