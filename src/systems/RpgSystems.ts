import type {
  EquipSet,
  ItemDef,
  ItemStack,
  NpcDef,
  PlayerSave,
  QuestDef,
  RelationState,
} from '../data/types';
import { EconomySystem } from './Economy';
import { InventorySystem } from './Inventory';
import { NpcSystem } from './NPC';
import { QuestSystem } from './Quest';

export interface RpgPlayerHooks {
  addXp?: (amount: number) => boolean | void;
  addSkillPoints?: (amount: number) => boolean | void;
  addReputation?: (faction: string, amount: number) => boolean | void;
}

export interface RpgSystemsOptions {
  items: readonly ItemDef[];
  npcs: readonly NpcDef[];
  quests: readonly QuestDef[];
  inventoryCapacity?: number;
  initialGold?: number;
  player?: RpgPlayerHooks;
}

export interface RpgSavePatch {
  inventory: ItemStack[];
  equipped: EquipSet;
  gold: number;
  quests: PlayerSave['quests'];
  relations: RelationState[];
}

/**
 * Fachada única para conectar inventario, economía, misiones y NPC sin que
 * el motor del juego tenga que conocer el estado interno de cada sistema.
 */
export class RpgSystems {
  private readonly itemCatalog: readonly ItemDef[];
  readonly inventory: InventorySystem;
  readonly economy: EconomySystem;
  readonly quests: QuestSystem;
  readonly npcs: NpcSystem;

  constructor(options: RpgSystemsOptions) {
    this.itemCatalog = options.items;
    this.inventory = new InventorySystem(options.items, {
      capacity: options.inventoryCapacity,
    });
    this.economy = new EconomySystem(this.inventory, {
      initialGold: options.initialGold,
    });
    this.npcs = new NpcSystem(options.npcs);
    this.quests = new QuestSystem(options.quests, {
      addItems: items => this.addRewardItems(items),
      addGold: amount => {
        this.economy.addGold(amount);
        return true;
      },
      addXp: amount => options.player?.addXp?.(amount) ?? true,
      addSkillPoints: amount => options.player?.addSkillPoints?.(amount) ?? true,
      addReputation: (faction, amount) => options.player?.addReputation?.(faction, amount) ?? true,
    });
    this.syncNpcShops();
    this.economy.initShopsFromNPCs(options.npcs);
  }

  registerShop(npcId: string, itemIds: readonly string[]) {
    return this.economy.registerShop(npcId, itemIds);
  }

  buyFrom(npcId: string, itemId: string, quantity = 1) {
    return this.economy.buy(npcId, itemId, quantity, this.npcs.relation(npcId));
  }

  sellTo(npcId: string, itemId: string, quantity = 1) {
    return this.economy.sell(npcId, itemId, quantity, this.npcs.relation(npcId));
  }

  quoteBuy(npcId: string, itemId: string, quantity = 1) {
    return this.economy.quoteBuy(npcId, itemId, quantity, this.npcs.relation(npcId));
  }

  quoteSell(npcId: string, itemId: string, quantity = 1) {
    return this.economy.quoteSell(npcId, itemId, quantity, this.npcs.relation(npcId));
  }

  equipItem(itemId: string): boolean {
    const equipped = this.inventory.equip(itemId);
    if (equipped) this.reportEquip(itemId);
    return equipped;
  }

  talkTo(npcId: string) {
    this.npcs.meet(npcId);
    return this.reportTalk(npcId);
  }

  /** Registra las tiendas declaradas por los NPC del catálogo. */
  syncNpcShops(): void {
    for (const npc of this.npcs.all()) {
      const hasShop = !!npc.shop?.length;
      if (!hasShop && !npc.services?.includes('guild')) continue;
      const regular = npc.shop ?? [];
      const buyback = npc.services?.includes('guild')
        ? this.itemCatalog.filter(item => !regular.includes(item.id)).map(item => ({
          itemId: item.id, buyEnabled: false, sellEnabled: true, sellMultiplier: 0.45,
        }))
        : [];
      this.economy.registerShop(npc.id, [...regular.map(itemId => ({ itemId })), ...buyback]);
    }
  }

  reportKill(enemyId: string, amount = 1) {
    return this.quests.reportKill(enemyId, amount);
  }

  reportTalk(npcId: string) {
    return this.quests.reportTalk(npcId);
  }

  reportInteract(target: string, amount = 1) {
    return this.quests.reportInteract(target, amount);
  }

  reportCraft(itemId: string, amount = 1) {
    return this.quests.reportCraft(itemId, amount);
  }

  reportEquip(itemId: string) {
    return this.quests.reportEquip(itemId);
  }

  reportSkill(skillId: string) {
    return this.quests.reportSkill(skillId);
  }

  reportExplore(target: string) {
    return this.quests.reportExplore(target);
  }

  reportEscort(target: string) {
    return this.quests.reportEscort(target);
  }

  reportBoss(bossId: string) {
    return this.quests.reportBoss(bossId);
  }

  updatePosition(x: number, z: number) {
    return this.quests.updatePosition(x, z);
  }

  syncCollectObjectives() {
    return this.quests.syncCollectObjectives(itemId => this.inventory.count(itemId));
  }

  completeQuest(id: string) {
    return this.quests.complete(id);
  }

  load(save: Pick<PlayerSave, 'inventory' | 'equipped' | 'gold' | 'quests' | 'relations'>): void {
    this.inventory.load(save);
    this.economy.setGold(save.gold);
    this.quests.load(save);
    this.npcs.loadRelations(save.relations ?? []);
  }

  serialize(): RpgSavePatch {
    const inventory = this.inventory.serialize();
    return {
      inventory: inventory.inventory,
      equipped: inventory.equipped,
      gold: this.economy.gold,
      quests: this.quests.serialize(),
      relations: this.npcs.serializeRelations(),
    };
  }

  /** Entrega atómica de objetos: si no caben todos, no se entrega ninguno. */
  private addRewardItems(items: ItemStack[]): boolean {
    const before = this.inventory.serialize();
    const added: ItemStack[] = [];
    for (const item of items) {
      const qty = this.inventory.add(item.id, item.qty);
      if (qty !== item.qty) {
        this.inventory.load(before);
        return false;
      }
      added.push({ id: item.id, qty });
    }
    return added.length === items.length;
  }
}

export { EconomySystem } from './Economy';
export type {
  EconomyOptions,
  PriceQuote,
  ShopDefinition,
  ShopEntry,
  TransactionResult,
} from './Economy';
export { InventorySystem } from './Inventory';
export type {
  InventoryOptions,
  InventorySnapshot,
  InventoryUseState,
  UseItemResult,
} from './Inventory';
export { NpcSystem } from './NPC';
export type {
  NpcLocation,
  NpcQuery,
  RelationChange,
} from './NPC';
export { QuestSystem } from './Quest';
export type {
  ObjectiveProgressType,
  QuestCompletionResult,
  QuestOptions,
  QuestProgressResult,
  QuestRewardHooks,
  QuestStartResult,
} from './Quest';
