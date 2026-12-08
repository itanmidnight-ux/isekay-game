import { GLB_ASSETS, type GLBAssetConfig } from './GLBLoader';
import type { NpcDef } from '../data/types';

/** Authored model coverage; unknown species keep their procedural gameplay rig. */
export function creatureAssetForEnemyId(id: string): GLBAssetConfig | undefined {
  const key = id.toLowerCase();
  if (key === 'oso_caverna') return GLB_ASSETS.caveBear;
  if (key === 'pantera_nocturna') return GLB_ASSETS.nightPanther;
  if (/dragon/.test(key)) return GLB_ASSETS.youngDragon;
  if (/golem_piedra/.test(key)) return GLB_ASSETS.stoneGolem;
  if (/slime/.test(key)) return GLB_ASSETS.greenSlime;
  if (/arana|arania|araña|spider/.test(key)) return GLB_ASSETS.caveSpider;
  if (/senor_demonio/.test(key)) return GLB_ASSETS.demonLord;
  if (/demonio|demon|azrael|malakar/.test(key)) return GLB_ASSETS.demonKnight;
  if (/no_muerto_rey/.test(key)) return GLB_ASSETS.skeletonWarrior;
  if (/wolf|lobo/.test(key)) return GLB_ASSETS.direWolf;
  if (/goblin|duende/.test(key)) return GLB_ASSETS.goblinRaider;
  if (/orco|orc/.test(key)) return GLB_ASSETS.orcWarrior;
  if (/esqueleto|skeleton/.test(key)) return GLB_ASSETS.skeletonWarrior;
  if (/jabali|boar/.test(key)) return GLB_ASSETS.wildBoar;
  if (/aguila|eagle/.test(key)) return GLB_ASSETS.stormEagle;
  return undefined;
}

/** Detailed adult race models; children and unknown races retain the original rig. */
export function raceAssetForNpc(npc: Pick<NpcDef, 'race' | 'age'>): GLBAssetConfig | undefined {
  if (npc.age < 18) return undefined;
  if (npc.race === 'elfo') return GLB_ASSETS.elfRanger;
  if (npc.race === 'enano') return GLB_ASSETS.dwarfSmith;
  if (npc.race === 'demonio') return GLB_ASSETS.demonKnight;
  return undefined;
}
