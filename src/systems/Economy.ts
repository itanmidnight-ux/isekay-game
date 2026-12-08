import { bus } from '../core/Bus';
import { InventorySystem } from './Inventory';

export interface ShopEntry {
  itemId: string;
  stock?: number;
  unlimited?: boolean;
  buyEnabled?: boolean;
  sellEnabled?: boolean;
  buyMultiplier?: number;
  sellMultiplier?: number;
}

export interface ShopDefinition {
  npcId: string;
  entries: ShopEntry[];
  restockSoldItems?: boolean;
  marketProfile?: string; // e.g. 'capital', 'frontier', 'magic', 'blacksmith', 'port'
}

export interface MarketProfile {
  name: string;
  buyMultiplier: number;    // global buy price multiplier
  sellMultiplier: number;   // global sell price multiplier
  typeModifiers: Record<string, { buy: number; sell: number }>; // per item kind
  restockRate: number;      // items per in-game hour
  specialties: string[];    // item tags that get better prices
}

export interface EconomyOptions {
  initialGold?: number;
  defaultBuyMultiplier?: number;
  defaultSellMultiplier?: number;
  relationBuyDiscount?: number;
  relationSellBonus?: number;
  tax?: number;
}

export interface PriceQuote {
  unitPrice: number;
  totalPrice: number;
  quantity: number;
  relation: number;
}

export interface CoinDisplay {
  gold: number;
  silver: number;
  copper: number;
  formatted: string;
}

export type TransactionResult =
  | {
      ok: true;
      action: 'buy' | 'sell';
      itemId: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
      gold: number;
    }
  | {
      ok: false;
      action: 'buy' | 'sell';
      itemId: string;
      quantity: number;
      reason:
        | 'invalid_quantity'
        | 'unknown_shop'
        | 'item_not_sold'
        | 'unknown_item'
        | 'out_of_stock'
        | 'insufficient_gold'
        | 'insufficient_inventory'
        | 'inventory_full';
      gold: number;
    };

/**
 * Casas de cambio, tiendas y precios de venta. Las operaciones son atómicas:
 * si falla una condición no se modifica ni el inventario ni el oro.
 * Incluye perfiles de mercado regionales y formateo de monedas reales.
 */
export class EconomySystem {
  gold: number;
  readonly defaultBuyMultiplier: number;
  readonly defaultSellMultiplier: number;
  readonly relationBuyDiscount: number;
  readonly relationSellBonus: number;
  readonly tax: number;
  private readonly shops = new Map<string, ShopDefinition>();
  private readonly stock = new Map<string, Map<string, number>>();
  private readonly marketProfiles = new Map<string, MarketProfile>();
  private npcData: Map<string, import('../data/types').NpcDef> = new Map();
  private readonly regionalMultipliers = new Map<string, { buy: number; sell: number }>();

  constructor(
    private readonly inventory: InventorySystem,
    options: EconomyOptions = {},
  ) {
    this.gold = Math.max(0, Math.floor(options.initialGold ?? 0));
    this.defaultBuyMultiplier = Math.max(0.01, options.defaultBuyMultiplier ?? 1);
    this.defaultSellMultiplier = Math.max(0, options.defaultSellMultiplier ?? 0.45);
    this.relationBuyDiscount = Math.max(0, options.relationBuyDiscount ?? 0.002);
    this.relationSellBonus = Math.max(0, options.relationSellBonus ?? 0.003);
    this.tax = Math.min(0.9, Math.max(0, options.tax ?? 0));
    this.initDefaultMarketProfiles();
  }

  /** Inicializa tiendas desde datos de NPC con oficio (profession). */
  initShopsFromNPCs(npcs: readonly import('../data/types').NpcDef[]): void {
    for (const npc of npcs) {
      if (!npc.profession || !npc.shop?.length) continue;
      const entries: ShopEntry[] = npc.shop.map(itemId => ({
        itemId,
        stock: npc.professionStock?.[itemId],
        unlimited: npc.professionStock?.[itemId] === undefined,
      }));
      const marketProfile = this.professionToMarketProfile(npc.profession);
      this.registerShop(npc.id, entries, {
        restockSoldItems: true,
        marketProfile,
      });
      // Sobrescribe stock inicial si viene de professionStock
      if (npc.professionStock) {
        const stock = this.stock.get(npc.id)!;
        for (const [itemId, qty] of Object.entries(npc.professionStock)) {
          stock.set(itemId, Math.max(0, Math.floor(qty)));
        }
      }
      // Guarda referencia al NPC para restock dinámico
      this.npcData.set(npc.id, npc);
    }
  }

  /** Mapea profesión a perfil de mercado. */
  private professionToMarketProfile(profession: string): string {
    const map: Record<string, string> = {
      blacksmith: 'blacksmith',
      alchemist: 'magic',
      enchanter: 'magic',
      cook: 'capital',
      merchant: 'port',
      gatherer: 'nature',
    };
    return map[profession] || 'capital';
  }

  /** Inicializa perfiles de mercado por tipo de ciudad. */
  private initDefaultMarketProfiles(): void {
    this.marketProfiles.set('capital', {
      name: 'Capital',
      buyMultiplier: 1.0,
      sellMultiplier: 0.5,
      typeModifiers: {
        weapon: { buy: 1.1, sell: 0.55 },
        armor: { buy: 1.1, sell: 0.55 },
        potion: { buy: 0.9, sell: 0.45 },
        material: { buy: 0.95, sell: 0.5 },
        food: { buy: 0.85, sell: 0.4 },
        book: { buy: 1.2, sell: 0.6 },
      },
      restockRate: 12,
      specialties: ['legendary', 'rare', 'guild'],
    });
    this.marketProfiles.set('frontier', {
      name: 'Frontera',
      buyMultiplier: 1.25,
      sellMultiplier: 0.4,
      typeModifiers: {
        weapon: { buy: 1.3, sell: 0.45 },
        armor: { buy: 1.3, sell: 0.45 },
        potion: { buy: 1.1, sell: 0.5 },
        material: { buy: 1.0, sell: 0.55 },
        food: { buy: 1.2, sell: 0.5 },
      },
      restockRate: 6,
      specialties: ['survival', 'weapon', 'armor'],
    });
    this.marketProfiles.set('magic', {
      name: 'Ciudad Mágica',
      buyMultiplier: 1.1,
      sellMultiplier: 0.45,
      typeModifiers: {
        weapon: { buy: 1.0, sell: 0.4 },
        armor: { buy: 1.0, sell: 0.4 },
        potion: { buy: 0.8, sell: 0.55 },
        material: { buy: 0.9, sell: 0.6 },
        book: { buy: 0.9, sell: 0.65 },
      },
      restockRate: 8,
      specialties: ['magic', 'spellbook', 'essence'],
    });
    this.marketProfiles.set('blacksmith', {
      name: 'Ciudad Herrera',
      buyMultiplier: 1.05,
      sellMultiplier: 0.5,
      typeModifiers: {
        weapon: { buy: 0.9, sell: 0.6 },
        armor: { buy: 0.9, sell: 0.6 },
        material: { buy: 0.85, sell: 0.65 },
      },
      restockRate: 10,
      specialties: ['metal', 'forge', 'weapon', 'armor'],
    });
    this.marketProfiles.set('port', {
      name: 'Puerto Comercial',
      buyMultiplier: 0.95,
      sellMultiplier: 0.55,
      typeModifiers: {
        material: { buy: 0.9, sell: 0.6 },
        food: { buy: 0.8, sell: 0.5 },
        weapon: { buy: 1.05, sell: 0.5 },
      },
      restockRate: 15,
      specialties: ['trade', 'exotic', 'material'],
    });
    this.marketProfiles.set('dark', {
      name: 'Mercado Oscuro',
      buyMultiplier: 1.5,
      sellMultiplier: 0.3,
      typeModifiers: {
        weapon: { buy: 1.4, sell: 0.35 },
        armor: { buy: 1.4, sell: 0.35 },
        material: { buy: 1.2, sell: 0.4 },
        book: { buy: 1.5, sell: 0.4 },
      },
      restockRate: 4,
      specialties: ['dark', 'demon', 'cursed', 'forbidden'],
    });
    this.marketProfiles.set('nature', {
      name: 'Mercado Natural',
      buyMultiplier: 1.0,
      sellMultiplier: 0.48,
      typeModifiers: {
        weapon: { buy: 1.1, sell: 0.45 },
        armor: { buy: 1.1, sell: 0.45 },
        potion: { buy: 0.9, sell: 0.5 },
        material: { buy: 0.9, sell: 0.55 },
        food: { buy: 0.85, sell: 0.45 },
      },
      restockRate: 8,
      specialties: ['beast', 'nature', 'herb', 'wood'],
    });
  }

  /** Registra o actualiza un perfil de mercado. */
  setMarketProfile(id: string, profile: MarketProfile): void {
    this.marketProfiles.set(id, profile);
  }

  /** Obtiene un perfil de mercado. */
  getMarketProfile(id: string): MarketProfile | undefined {
    return this.marketProfiles.get(id);
  }

  /** Asigna un perfil de mercado a una tienda existente. */
  assignMarketProfile(npcId: string, profileId: string): boolean {
    const shop = this.shops.get(npcId);
    if (!shop) return false;
    shop.marketProfile = profileId;
    return true;
  }

  registerShop(
    npcId: string,
    entriesOrItems: readonly ShopEntry[] | readonly string[],
    options: Partial<ShopDefinition> = {},
  ): ShopDefinition {
    const entries: ShopEntry[] = (entriesOrItems as readonly ShopEntry[]).map(entry =>
      typeof entry === 'string' ? { itemId: entry } : { ...entry },
    );
    const definition: ShopDefinition = {
      npcId,
      entries,
      restockSoldItems: options.restockSoldItems ?? false,
      marketProfile: options.marketProfile,
    };
    this.shops.set(npcId, definition);

    const stock = new Map<string, number>();
    for (const entry of entries) {
      if (entry.stock !== undefined) stock.set(entry.itemId, Math.max(0, Math.floor(entry.stock)));
    }
    this.stock.set(npcId, stock);
    return definition;
  }

  removeShop(npcId: string): boolean {
    this.stock.delete(npcId);
    return this.shops.delete(npcId);
  }

  getShop(npcId: string): ShopDefinition | undefined {
    const shop = this.shops.get(npcId);
    return shop ? { ...shop, entries: shop.entries.map(entry => ({ ...entry })) } : undefined;
  }

  shopItem(npcId: string, itemId: string): ShopEntry | undefined {
    const entry = this.shops.get(npcId)?.entries.find(candidate => candidate.itemId === itemId);
    return entry ? { ...entry } : undefined;
  }

  stockOf(npcId: string, itemId: string): number | undefined {
    return this.stock.get(npcId)?.get(itemId);
  }

  restock(npcId: string, itemId: string, quantity = Infinity): number {
    const definition = this.shops.get(npcId);
    const entry = definition?.entries.find(candidate => candidate.itemId === itemId);
    if (!definition || !entry) return 0;

    const stock = this.stock.get(npcId)!;
    const current = stock.get(itemId) ?? 0;
    const maximum = entry.stock ?? current;
    const target = quantity === Infinity ? maximum : Math.min(maximum, current + Math.max(0, Math.floor(quantity)));
    const added = Math.max(0, target - current);
    stock.set(itemId, target);
    return added;
  }

  /** Reposición automática de stock para mercados vivos (llamar cada hora de juego). */
  processRestock(npcId: string, hoursElapsed = 1): number {
    const definition = this.shops.get(npcId);
    if (!definition) return 0;
    // Usa restockRate del NPC si tiene profesión, sino del perfil de mercado
    const npc = this.npcData.get(npcId);
    const profile = definition.marketProfile ? this.marketProfiles.get(definition.marketProfile) : null;
    const restockRate = npc?.restockRate ?? profile?.restockRate ?? 6;
    let totalRestocked = 0;

    const stock = this.stock.get(npcId)!;
    for (const entry of definition.entries) {
      if (entry.unlimited === false && entry.stock !== undefined) {
        const current = stock.get(entry.itemId) ?? 0;
        if (current < entry.stock) {
          const toAdd = Math.min(entry.stock - current, Math.floor(restockRate * hoursElapsed));
          stock.set(entry.itemId, current + toAdd);
          totalRestocked += toAdd;
        }
      }
    }
    return totalRestocked;
  }

  /** Reposición global para todas las tiendas (llamar en ciclo día/noche). */
  processGlobalRestock(hoursElapsed = 1): number {
    let total = 0;
    for (const npcId of this.shops.keys()) {
      total += this.processRestock(npcId, hoursElapsed);
    }
    return total;
  }

  addGold(amount: number): number {
    if (!Number.isFinite(amount)) return this.gold;
    const next = Math.max(0, this.gold + Math.floor(amount));
    const delta = next - this.gold;
    this.gold = next;
    if (delta) bus.emit('gold', { amount: delta, total: this.gold, reason: 'gain' });
    return this.gold;
  }

  spendGold(amount: number): boolean {
    const cost = this.normalizeQuantity(amount);
    if (!cost || cost > this.gold) return false;
    this.gold -= cost;
    bus.emit('gold', { amount: -cost, total: this.gold, reason: 'spend' });
    return true;
  }

  setGold(amount: number): number {
    this.gold = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
    return this.gold;
  }

  setRegionalMultiplier(npcId: string, buy: number, sell: number) {
    if (!this.shops.has(npcId)) return;
    this.regionalMultipliers.set(npcId, {
      buy: Math.max(0.5, Math.min(3, buy)),
      sell: Math.max(0.25, Math.min(1.5, sell)),
    });
  }

  /** Convierte cobre total en monedas reales (100 cobre = 1 plata, 100 plata = 1 oro). */
  static toCoins(totalCopper: number): CoinDisplay {
    const copper = Math.max(0, Math.floor(totalCopper));
    const gold = Math.floor(copper / 10000);
    const silver = Math.floor((copper % 10000) / 100);
    const remainingCopper = copper % 100;
    const formatted = [gold, silver, remainingCopper]
      .map((v, i) => v > 0 ? `${v}${i === 0 ? '🟡' : i === 1 ? '🔷' : '🔶'}` : '')
      .filter(Boolean)
      .join(' ') || '0🔶';
    return { gold, silver, copper: remainingCopper, formatted };
  }

  /** Formatea monedas para UI. Alias estático. */
  static formatCoins(totalCopper: number): string {
    return this.toCoins(totalCopper).formatted;
  }

  /** Formatea el oro del jugador para UI. */
  formatPlayerGold(): string {
    return EconomySystem.formatCoins(this.gold);
  }

  /** Obtiene el oro del jugador desglosado. */
  getPlayerCoins(): CoinDisplay {
    return EconomySystem.toCoins(this.gold);
  }

  quoteBuy(npcId: string, itemId: string, quantity = 1, relation = 0): PriceQuote | undefined {
    const entry = this.shopItem(npcId, itemId);
    const item = this.inventory.item(itemId);
    if (!entry || entry.buyEnabled === false || !item) return undefined;

    const qty = this.normalizeQuantity(quantity);
    const normalizedRelation = this.normalizeRelation(relation);

    // Aplicar perfil de mercado
    const shop = this.shops.get(npcId);
    const profile = shop?.marketProfile ? this.marketProfiles.get(shop.marketProfile) : null;
    const globalBuyMult = profile?.buyMultiplier ?? 1;
    const typeMod = profile?.typeModifiers[item.kind]?.buy ?? 1;
    const tagBonus = profile?.specialties.some(tag => item.tags?.includes(tag)) ? 0.95 : 1;

    const discount = 1 - Math.min(0.5, Math.max(0, normalizedRelation) * this.relationBuyDiscount);
    const penalty = Math.max(0.5, 1 - Math.max(0, -normalizedRelation) * this.relationBuyDiscount);
    const regional = this.regionalMultipliers.get(npcId)?.buy ?? 1;
    const multiplier = (entry.buyMultiplier ?? this.defaultBuyMultiplier) * globalBuyMult * typeMod * tagBonus * (discount * penalty) * regional;
    const taxed = multiplier * (1 - this.tax);
    const unitPrice = Math.max(1, Math.round(item.price * taxed));
    return { unitPrice, totalPrice: unitPrice * qty, quantity: qty, relation: normalizedRelation };
  }

  quoteSell(npcId: string, itemId: string, quantity = 1, relation = 0): PriceQuote | undefined {
    const entry = this.shopItem(npcId, itemId);
    const item = this.inventory.item(itemId);
    if (!entry || entry.sellEnabled === false || !item) return undefined;

    const qty = this.normalizeQuantity(quantity);
    const normalizedRelation = this.normalizeRelation(relation);

    // Aplicar perfil de mercado
    const shop = this.shops.get(npcId);
    const profile = shop?.marketProfile ? this.marketProfiles.get(shop.marketProfile) : null;
    const globalSellMult = profile?.sellMultiplier ?? 1;
    const typeMod = profile?.typeModifiers[item.kind]?.sell ?? 1;
    const tagBonus = profile?.specialties.some(tag => item.tags?.includes(tag)) ? 1.05 : 1;

    const bonus = 1 + Math.min(0.5, Math.max(0, normalizedRelation) * this.relationSellBonus);
    const penalty = Math.max(0.5, 1 - Math.max(0, -normalizedRelation) * this.relationSellBonus);
    const regional = this.regionalMultipliers.get(npcId)?.sell ?? 1;
    const multiplier = (entry.sellMultiplier ?? this.defaultSellMultiplier) * globalSellMult * typeMod * tagBonus * bonus * penalty * regional;
    const unitPrice = Math.max(0, Math.round(item.price * multiplier));
    return { unitPrice, totalPrice: unitPrice * qty, quantity: qty, relation: normalizedRelation };
  }

  canBuy(npcId: string, itemId: string, quantity = 1, relation = 0): boolean {
    const qty = this.normalizeQuantity(quantity);
    const quote = this.quoteBuy(npcId, itemId, qty, relation);
    const entry = this.shopItem(npcId, itemId);
    if (!qty || !quote || !entry) return false;
    if (entry.unlimited === false && (this.stockOf(npcId, itemId) ?? 0) < qty) return false;
    return quote.totalPrice <= this.gold;
  }

  canSell(npcId: string, itemId: string, quantity = 1, relation = 0): boolean {
    const qty = this.normalizeQuantity(quantity);
    return !!qty && !!this.quoteSell(npcId, itemId, qty, relation) && this.inventory.has(itemId, qty);
  }

  buy(npcId: string, itemId: string, quantity = 1, relation = 0): TransactionResult {
    const qty = this.normalizeQuantity(quantity);
    if (!qty) return this.failed('buy', itemId, qty, 'invalid_quantity');
    if (!this.shops.has(npcId)) return this.failed('buy', itemId, qty, 'unknown_shop');
    const quote = this.quoteBuy(npcId, itemId, qty, relation);
    const entry = this.shopItem(npcId, itemId);
    if (!entry) return this.failed('buy', itemId, qty, 'item_not_sold');
    if (!quote) return this.failed('buy', itemId, qty, 'unknown_item');
    if (entry.unlimited === false && (this.stockOf(npcId, itemId) ?? 0) < qty) {
      return this.failed('buy', itemId, qty, 'out_of_stock');
    }
    if (quote.totalPrice > this.gold) {
      return this.failed('buy', itemId, qty, 'insufficient_gold');
    }

    const added = this.inventory.add(itemId, qty);
    if (added !== qty) {
      if (added > 0) this.inventory.remove(itemId, added);
      return this.failed('buy', itemId, qty, 'inventory_full');
    }

    this.gold -= quote.totalPrice;
    if (entry.unlimited === false) {
      const stock = this.stock.get(npcId)!;
      stock.set(itemId, Math.max(0, (stock.get(itemId) ?? 0) - qty));
    }
    bus.emit('gold', { amount: -quote.totalPrice, total: this.gold, reason: 'buy' });
    bus.emit('loot', { id: itemId, qty, reason: 'purchase' });
    return {
      ok: true,
      action: 'buy',
      itemId,
      quantity: qty,
      unitPrice: quote.unitPrice,
      totalPrice: quote.totalPrice,
      gold: this.gold,
    };
  }

  sell(npcId: string, itemId: string, quantity = 1, relation = 0): TransactionResult {
    const qty = this.normalizeQuantity(quantity);
    if (!qty) return this.failed('sell', itemId, qty, 'invalid_quantity');
    if (!this.shops.has(npcId)) return this.failed('sell', itemId, qty, 'unknown_shop');
    const quote = this.quoteSell(npcId, itemId, qty, relation);
    const entry = this.shopItem(npcId, itemId);
    if (!entry) return this.failed('sell', itemId, qty, 'item_not_sold');
    if (!quote) return this.failed('sell', itemId, qty, 'unknown_item');
    if (!this.inventory.has(itemId, qty)) {
      return this.failed('sell', itemId, qty, 'insufficient_inventory');
    }

    const removed = this.inventory.remove(itemId, qty);
    if (removed !== qty) {
      if (removed > 0) this.inventory.add(itemId, removed);
      return this.failed('sell', itemId, qty, 'insufficient_inventory');
    }

    this.gold += quote.totalPrice;
    const definition = this.shops.get(npcId);
    if (definition?.restockSoldItems && entry.unlimited === false) {
      const stock = this.stock.get(npcId)!;
      stock.set(itemId, (stock.get(itemId) ?? 0) + qty);
    }
    bus.emit('gold', { amount: quote.totalPrice, total: this.gold, reason: 'sell' });
    return {
      ok: true,
      action: 'sell',
      itemId,
      quantity: qty,
      unitPrice: quote.unitPrice,
      totalPrice: quote.totalPrice,
      gold: this.gold,
    };
  }

  private failed(
    action: 'buy' | 'sell',
    itemId: string,
    quantity: number,
    reason: Extract<TransactionResult, { ok: false }>['reason'],
  ): TransactionResult {
    return { ok: false, action, itemId, quantity, reason, gold: this.gold };
  }

  private normalizeQuantity(quantity: number): number {
    if (!Number.isFinite(quantity) || quantity <= 0) return 0;
    return Math.floor(quantity);
  }

  private normalizeRelation(relation: number): number {
    if (!Number.isFinite(relation)) return 0;
    return Math.max(-100, Math.min(100, Math.round(relation)));
  }

  /** Servicios de posada/hospedaje integrados con la economía. */
  /** Lista posaderas disponibles en una ciudad (NPCs con servicio 'inn'). */
  innServices(town: string): Array<{ npcId: string; name: string; costPerNight: number; roomTypes: Array<{ name: string; cost: number; description: string }> }> {
    const results: Array<{ npcId: string; name: string; costPerNight: number; roomTypes: Array<{ name: string; cost: number; description: string }> }> = [];
    for (const [npcId, shop] of this.shops) {
      const npc = this.npcData.get(npcId);
      if (!npc || npc.town !== town) continue;
      if (!npc.services?.includes('inn')) continue;
      const baseCost = npc.profession === 'cook' ? 50 : 100;
      results.push({
        npcId,
        name: npc.name,
        costPerNight: baseCost,
        roomTypes: [
          { name: 'Cama en dormitorio compartido', cost: baseCost, description: 'Cama sencilla, baño compartido' },
          { name: 'Habitación privada', cost: baseCost * 3, description: 'Cama propia, chimenea, baño' },
          { name: 'Suite del aventurero', cost: baseCost * 6, description: 'Cama grande, baño, cofre privado, desayuno' },
        ],
      });
    }
    return results;
  }

  /** Alquila una habitación: cobra el coste y devuelve true si hay oro suficiente. */
  rentRoom(npcId: string, roomType: 0 | 1 | 2): { ok: boolean; cost: number; message: string } {
    const shop = this.shops.get(npcId);
    const npc = this.npcData.get(npcId);
    if (!shop || !npc || !npc.services?.includes('inn')) {
      return { ok: false, cost: 0, message: 'Este NPC no ofrece hospedaje.' };
    }
    const baseCost = npc.profession === 'cook' ? 50 : 100;
    const costs = [baseCost, baseCost * 3, baseCost * 6];
    const cost = costs[roomType] ?? costs[0];
    if (this.gold < cost) return { ok: false, cost, message: `Necesitas ${EconomySystem.formatCoins(cost)}.` };
    this.gold -= cost;
    bus.emit('gold', { amount: -cost, total: this.gold, reason: 'inn_rent' });
    const roomNames = ['Cama en dormitorio compartido', 'Habitación privada', 'Suite del aventurero'];
    return { ok: true, cost, message: `Has alquilado "${roomNames[roomType]}" por ${EconomySystem.formatCoins(cost)}. Descansa y recupera fuerzas.` };
  }

  /** Paga audiencia real / acceso al castillo (coste en oro). */
  payCastleAccess(npcId: string, amount: number): { ok: boolean; cost: number; message: string } {
    const npc = this.npcData.get(npcId);
    if (!npc || !(npc.role === 'king' || npc.id.includes('castellano') || npc.id.includes('mayordomo'))) {
      return { ok: false, cost: 0, message: 'Este NPC no gestiona accesos al castillo.' };
    }
    if (this.gold < amount) return { ok: false, cost: amount, message: `Necesitas ${EconomySystem.formatCoins(amount)}.` };
    this.gold -= amount;
    bus.emit('gold', { amount: -amount, total: this.gold, reason: 'castle_access' });
    return { ok: true, cost: amount, message: `Has pagado ${EconomySystem.formatCoins(amount)} por el acceso al castillo.` };
  }
}
