import { bus } from '../core/Bus';
import type { NpcDef, PlayerSave, QuestDef, RelationState } from '../data/types';

export interface NpcLocation {
  place: 'home' | 'work' | 'tavern' | 'patrol' | 'market' | 'temple' | 'guild' | 'castle' | 'inn';
  position: [number, number];
  scheduleLabel: string;
}

export interface InnService {
  npcId: string;
  town: string;
  costPerNight: number; // en cobre
  roomsAvailable: number;
  roomTypes: Array<{ name: string; cost: number; description: string }>;
}

export interface CastleAccess {
  npcId: string;
  town: string;
  requiresPermission: boolean;
  permissionFlags: string[];
  audienceHours: { h0: number; h1: number };
}

export interface NpcQuery {
  town?: string;
  role?: NpcDef['role'];
  service?: string;
  faction?: string;
}

export interface RelationChange {
  npc: string;
  previous: number;
  value: number;
  delta: number;
}

/**
 * Índice de NPC, horarios, relaciones y servicios. Los datos de cada NPC se
 * cargan por inyección para mantener este módulo independiente del motor.
 */
export class NpcSystem {
  private readonly npcs = new Map<string, NpcDef>();
  private readonly relations = new Map<string, RelationState>();

  constructor(definitions: readonly NpcDef[] = []) {
    for (const npc of definitions) this.npcs.set(npc.id, npc);
  }

  get size(): number {
    return this.npcs.size;
  }

  all(): NpcDef[] {
    return [...this.npcs.values()];
  }

  get(id: string): NpcDef | undefined {
    return this.npcs.get(id);
  }

  require(id: string): NpcDef {
    const npc = this.npcs.get(id);
    if (!npc) throw new Error(`NPC desconocido: ${id}`);
    return npc;
  }

  find(query: NpcQuery = {}): NpcDef[] {
    return this.all().filter(npc => {
      if (query.town && npc.town !== query.town) return false;
      if (query.role && npc.role !== query.role) return false;
      if (query.faction && npc.faction !== query.faction) return false;
      if (query.service && !npc.services?.includes(query.service)) return false;
      return true;
    });
  }

  byTown(town: string): NpcDef[] {
    return this.find({ town });
  }

  byRole(role: NpcDef['role']): NpcDef[] {
    return this.find({ role });
  }

  byService(service: string): NpcDef[] {
    return this.find({ service });
  }

  nearest(x: number, z: number, maxDistance = Infinity): NpcDef | undefined {
    let closest: NpcDef | undefined;
    let closestDistance = maxDistance * maxDistance;
    for (const npc of this.npcs.values()) {
      const [nx, nz] = npc.work;
      const dx = nx - x;
      const dz = nz - z;
      const distance = dx * dx + dz * dz;
      if (distance <= closestDistance) {
        closest = npc;
        closestDistance = distance;
      }
    }
    return closest;
  }

  /** Devuelve la actividad que el NPC realiza a una hora concreta. */
  locationAt(id: string, hour: number): NpcLocation | undefined {
    const npc = this.npcs.get(id);
    if (!npc) return undefined;

    const normalizedHour = ((Math.floor(hour) % 24) + 24) % 24;
    let selected = npc.schedule.find(entry => this.isHourInEntry(normalizedHour, entry.h0, entry.h1));

    // Los horarios superpuestos se resuelven a favor del último bloque.
    for (const entry of npc.schedule) {
      if (this.isHourInEntry(normalizedHour, entry.h0, entry.h1)) selected = entry;
    }

    const place = selected?.place ?? 'work';
    const position = selected?.pos
      ? [...selected.pos] as [number, number]
      : place === 'home'
        ? [...npc.home] as [number, number]
        : [...npc.work] as [number, number];

    return {
      place,
      position,
      scheduleLabel: this.scheduleLabel(place),
    };
  }

  /** Programación completa, útil para depurar el mundo. */
  schedule(id: string): NpcDef['schedule'] {
    return this.require(id).schedule.map(entry => ({ ...entry }));
  }

  meet(id: string): RelationState {
    const state = this.ensureRelation(id);
    if (!state.met) {
      state.met = true;
      bus.emit('dialogue', { npc: id, event: 'meet' });
    }
    return { ...state, flags: [...state.flags] };
  }

  relation(id: string): number {
    return this.ensureRelation(id).value;
  }

  relationState(id: string): RelationState | undefined {
    const state = this.relations.get(id);
    return state ? { ...state, flags: [...state.flags] } : undefined;
  }

  adjustRelation(id: string, delta: number): RelationChange | undefined {
    if (!this.npcs.has(id) || !Number.isFinite(delta)) return undefined;
    const state = this.ensureRelation(id);
    const previous = state.value;
    state.value = Math.max(-100, Math.min(100, previous + Math.round(delta)));
    const result = { npc: id, previous, value: state.value, delta: state.value - previous };
    bus.emit('dialogue', { npc: id, event: 'relation', ...result });
    return result;
  }

  setRelation(id: string, value: number): RelationChange | undefined {
    if (!this.npcs.has(id) || !Number.isFinite(value)) return undefined;
    const state = this.ensureRelation(id);
    const previous = state.value;
    state.value = Math.max(-100, Math.min(100, Math.round(value)));
    return { npc: id, previous, value: state.value, delta: state.value - previous };
  }

  addFlag(id: string, flag: string): boolean {
    const state = this.ensureRelation(id);
    if (state.flags.includes(flag)) return false;
    state.flags.push(flag);
    return true;
  }

  removeFlag(id: string, flag: string): boolean {
    const state = this.ensureRelation(id);
    const index = state.flags.indexOf(flag);
    if (index < 0) return false;
    state.flags.splice(index, 1);
    return true;
  }

  hasFlag(id: string, flag: string): boolean {
    return this.ensureRelation(id).flags.includes(flag);
  }

  services(id: string): string[] {
    return [...(this.npcs.get(id)?.services ?? [])];
  }

  shopItems(id: string): string[] {
    return [...(this.npcs.get(id)?.shop ?? [])];
  }

  dialogue(id: string): string | undefined {
    return this.npcs.get(id)?.dialogue;
  }

  questGivers(quests: readonly QuestDef[]): NpcDef[] {
    const giverIds = new Set(quests.map(quest => quest.giver).filter(Boolean));
    return [...giverIds]
      .map(id => this.npcs.get(id!))
      .filter((npc): npc is NpcDef => !!npc);
  }

  questsFrom(quests: readonly QuestDef[], npcId: string): QuestDef[] {
    return quests.filter(quest => quest.giver === npcId);
  }

  /** Un NPC ofrece una misión si su nivel y sus requisitos ya son válidos. */
  canOffer(
    npcId: string,
    quest: QuestDef,
    level: number,
    completed: readonly string[] = [],
  ): boolean {
    if (quest.giver !== npcId || level < quest.level) return false;
    if (completed.includes(quest.id)) return false;
    if (quest.requires && !completed.includes(quest.requires)) return false;
    return true;
  }

  loadRelations(states: readonly RelationState[] = []): void {
    this.relations.clear();
    for (const state of states) {
      if (!this.npcs.has(state.npc)) continue;
      this.relations.set(state.npc, {
        npc: state.npc,
        value: Math.max(-100, Math.min(100, Math.round(state.value))),
        met: !!state.met,
        flags: [...new Set(state.flags ?? [])],
      });
    }
  }

  serializeRelations(): RelationState[] {
    return [...this.relations.values()].map(state => ({
      npc: state.npc,
      value: state.value,
      met: state.met,
      flags: [...state.flags],
    }));
  }

  loadPlayer(data: Pick<PlayerSave, 'relations'>): void {
    this.loadRelations(data.relations ?? []);
  }

  private ensureRelation(id: string): RelationState {
    const existing = this.relations.get(id);
    if (existing) return existing;
    const npc = this.npcs.get(id);
    const state: RelationState = {
      npc: id,
      value: npc?.relationStart ?? 0,
      met: false,
      flags: [],
    };
    this.relations.set(id, state);
    return state;
  }

  private isHourInEntry(hour: number, from: number, to: number): boolean {
    const start = ((Math.floor(from) % 24) + 24) % 24;
    const end = ((Math.floor(to) % 24) + 24) % 24;
    if (start === end) return true;
    return start < end ? hour >= start && hour < end : hour >= start || hour < end;
  }

  private scheduleLabel(place: NpcLocation['place']): string {
    const labels: Record<'home' | 'work' | 'tavern' | 'patrol' | 'market' | 'temple' | 'guild' | 'castle' | 'inn', string> = {
      home: 'En casa',
      work: 'Trabajando',
      tavern: 'En la taberna',
      patrol: 'De patrulla',
      market: 'En el mercado',
      temple: 'En el templo',
      guild: 'En el gremio',
      castle: 'En el castillo',
      inn: 'En la posada',
    };
    return labels[place];
  }

  /** Devuelve NPCs que ofrecen servicio de posada/hospedaje en una ciudad. */
  innServices(town: string): InnService[] {
    const results: InnService[] = [];
    for (const npc of this.npcs.values()) {
      if (npc.town !== town) continue;
      if (!npc.services?.includes('inn')) continue;
      // Extraer coste por noche del diálogo o usar base
      const baseCost = npc.profession === 'cook' ? 50 : 100; // cobre por noche
      results.push({
        npcId: npc.id,
        town,
        costPerNight: baseCost,
        roomsAvailable: 4,
        roomTypes: [
          { name: 'Cama en dormitorio compartido', cost: baseCost, description: 'Cama sencilla, baño compartido' },
          { name: 'Habitación privada', cost: baseCost * 3, description: 'Cama propia, chimenea, baño' },
          { name: 'Suite del aventurero', cost: baseCost * 6, description: 'Cama grande, baño, cofre privado, desayuno' },
        ],
      });
    }
    return results;
  }

  /** Alquila una habitación en la posada (devuelve true si hay habitación y se paga). */
  rentRoom(npcId: string, roomType: number, playerGold: number): { ok: boolean; cost: number; message: string } {
    const npc = this.npcs.get(npcId);
    if (!npc || !npc.services?.includes('inn')) return { ok: false, cost: 0, message: 'Este NPC no ofrece hospedaje.' };
    const baseCost = npc.profession === 'cook' ? 50 : 100;
    const costs = [baseCost, baseCost * 3, baseCost * 6];
    const cost = costs[roomType] ?? costs[0];
    if (playerGold < cost) return { ok: false, cost, message: `Necesitas ${cost} monedas de cobre.` };
    return { ok: true, cost, message: `Has alquilado una habitación por ${cost} cobres. Descansa y recupera fuerzas.` };
  }

  /** Devuelve NPCs de castillo (realeza, guardia real, castellanos) en una ciudad. */
  castleNpcs(town: string): NpcDef[] {
    return this.all().filter(npc =>
      npc.town === town &&
      (npc.role === 'king' || npc.role === 'noble' || npc.id.includes('castellano') || npc.id.includes('guardia_real') || npc.id.includes('mayordomo'))
    );
  }

  /** Verifica si el jugador tiene audiencia con el gobernante del castillo. */
  canAudience(npcId: string, playerFlags: string[] = []): { ok: boolean; reason: string } {
    const npc = this.npcs.get(npcId);
    if (!npc) return { ok: false, reason: 'NPC no encontrado.' };
    if (npc.role === 'king') return { ok: true, reason: 'El rey te concede audiencia.' };
    if (npc.id.includes('castellano')) return { ok: true, reason: 'El castellano te recibe.' };
    // Guardia real requiere bandera de permiso
    if (npc.id.includes('guardia_real') && !playerFlags.includes('royal_audience')) {
      return { ok: false, reason: 'El guardia real bloquea el paso: "Solo aquellos con audiencia real pueden pasar."' };
    }
    return { ok: true, reason: 'Puedes entrar.' };
  }

  /** Solicita audiencia real (puede requerir misión completada o reputación). */
  requestAudience(npcId: string, playerReputation: number, completedQuests: string[]): { ok: boolean; message: string } {
    const npc = this.npcs.get(npcId);
    if (!npc) return { ok: false, message: 'NPC no encontrado.' };
    // Rey requiere reputación alta o misión principal avanzada
    if (npc.role === 'king') {
      if (playerReputation >= 50 || completedQuests.includes('guerra_alianza')) {
        return { ok: true, message: 'El rey acepta verte. "Habla, aventurero."' };
      }
      return { ok: false, message: 'El rey no recibe a cualquiera. Gana renombre o avanza en la historia principal.' };
    }
    return { ok: true, message: 'Se te concede acceso.' };
  }
}
