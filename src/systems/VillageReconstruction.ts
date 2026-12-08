import type { EconomySystem } from './Economy';
import type { VillageRaidManager } from './VillageRaids';

export type ReconstructionResult =
  | { kind: 'repaired'; townId: string; cost: number; remaining: number }
  | { kind: 'insufficient'; townId: string; cost: number }
  | { kind: 'already_repaired'; townId: string };

export function villageReconstructionChoice(
  townId: string,
  raids: VillageRaidManager,
  economy: EconomySystem,
  onResult: (result: ReconstructionResult) => void,
) {
  const initialDamage = raids.damageLevel(townId);
  if (!initialDamage) return undefined;
  return {
    text: `Contribuir a la reconstrucción · ${initialDamage * 420} monedas`,
    onPick: () => {
      const currentDamage = raids.damageLevel(townId);
      if (!currentDamage) {
        onResult({ kind: 'already_repaired', townId });
        return;
      }
      const cost = currentDamage * 420;
      if (!economy.spendGold(cost)) {
        onResult({ kind: 'insufficient', townId, cost });
        return;
      }
      onResult({ kind: 'repaired', townId, cost, remaining: raids.repairOne(townId) });
    },
  };
}
