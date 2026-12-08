import type { NpcDef } from '../data/types';

export type TownAnchor = 'gate' | 'castle' | 'bakery';
export interface NpcRoutinePoints { home: [number, number]; work: [number, number]; }

/** Convierte la rutina local del catálogo a coordenadas globales de su ciudad. */
export function npcRoutineWorldPoints(
  def: Pick<NpcDef, 'id' | 'role' | 'home' | 'work'>,
  offset: [number, number],
  castle?: [number, number],
): NpcRoutinePoints {
  const hasCastlePost = def.role === 'king' || def.id === 'guardia_real_1' || def.id === 'guardia_real_2';
  const localWork = hasCastlePost && castle ? castle : def.work;
  const localHome = hasCastlePost && castle ? castle : def.home;
  return {
    home: [localHome[0] + offset[0], localHome[1] + offset[1]],
    work: [localWork[0] + offset[0], localWork[1] + offset[1]],
  };
}
