import type { NpcSystem } from './NPC';
import type { EconomySystem } from './Economy';

export type RomanceStage = 'unavailable' | 'friendship' | 'mutual_interest' | 'partner';

/** Romance is opt-in per adult NPC and gated by earned affinity plus explicit consent. */
export function romanceStage(age: number, romanceable: boolean, relation: number, flags: readonly string[]): RomanceStage {
  if (!romanceable || age < 18) return 'unavailable';
  if (flags.includes('romance_partner')) return 'partner';
  return relation >= 60 ? 'mutual_interest' : 'friendship';
}

export function dateAvailableToday(flags: readonly string[], day: number) {
  const lastDate = flags.find(flag => flag.startsWith('romance_date_day_'));
  return lastDate !== `romance_date_day_${Math.max(1, Math.floor(day))}`;
}

export type RomanceResult = { ok: true; message: string; value: number } | { ok: false; message: string };

/** Persistent relationship rules; scene/time advancement stays with the game loop. */
export class RomanceSystem {
  constructor(private readonly npcs: NpcSystem, private readonly economy: EconomySystem) {}

  dinner(npcId: string, day: number, hour: number): RomanceResult {
    const npc = this.npcs.get(npcId);
    if (!npc?.romanceable || npc.age < 18) return { ok: false, message: 'Esta persona no busca una relación romántica.' };
    const state = this.npcs.relationState(npcId);
    const flags = state?.flags ?? [];
    if (!dateAvailableToday(flags, day)) return { ok: false, message: `${npc.name} ya compartió una cena contigo hoy.` };
    const location = this.npcs.locationAt(npcId, hour);
    if (location?.place !== 'tavern') return { ok: false, message: `${npc.name} no está en la taberna ahora. Su horario indica: ${location?.scheduleLabel ?? 'fuera de servicio'}.` };
    if (!this.economy.spendGold(30)) return { ok: false, message: 'La cena cuesta 30 monedas. Vuelve cuando puedas pagarla.' };
    const previousDate = flags.find(flag => flag.startsWith('romance_date_day_'));
    if (previousDate) this.npcs.removeFlag(npcId, previousDate);
    this.npcs.addFlag(npcId, `romance_date_day_${Math.max(1, Math.floor(day))}`);
    const relation = this.npcs.adjustRelation(npcId, 10);
    const value = relation?.value ?? 0;
    return { ok: true, value, message: value >= 60
      ? `La cena con ${npc.name} fue especial. Hay confianza mutua para hablar de sentimientos.`
      : `Compartiste una cena con ${npc.name}. La relación mejora; vuelvan a encontrarse otro día.` };
  }

  begin(npcId: string) {
    const npc = this.npcs.get(npcId);
    if (!npc || romanceStage(npc.age, !!npc.romanceable, this.npcs.relation(npcId), this.npcs.relationState(npcId)?.flags ?? []) !== 'mutual_interest') {
      return { ok: false, message: 'Primero deben conocerse mejor; una relación requiere confianza mutua.' };
    }
    this.npcs.addFlag(npcId, 'romance_partner');
    this.npcs.adjustRelation(npcId, 5);
    return { ok: true, message: `${npc.name} corresponde a tus sentimientos. Comienza una relación, si ambos siguen eligiéndola.` };
  }

  end(npcId: string) {
    this.npcs.removeFlag(npcId, 'romance_partner');
    this.npcs.adjustRelation(npcId, -8);
  }
}
