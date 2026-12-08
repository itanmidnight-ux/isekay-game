import { hash, mulberry32 } from '../core/MathUtils';
import type { EnemyDef } from '../data/types';

export function enemyAppearance(def: Pick<EnemyDef, 'id' | 'body' | 'behaviour' | 'level'>) {
  const random = mulberry32(hash(def.id));
  const ranged = def.behaviour === 'ranged' || def.behaviour === 'caster';
  const boss = def.behaviour === 'boss';
  const small = def.body === 'slime' || def.body === 'spider';
  return {
    width: (boss ? 1.13 : ranged ? 0.91 : 1) * (0.91 + random() * 0.18),
    height: 0.94 + random() * 0.12,
    depth: (small ? 1.06 : 1) * (0.91 + random() * 0.18),
    ornament: random(),
    colorShift: (random() - 0.5) * 0.072,
    patrolRadius: boss ? 1.2 : 2.1 + random() * (def.body === 'beast' ? 4 : 2.2),
    patrolRate: 0.65 + random() * 0.7,
  };
}
