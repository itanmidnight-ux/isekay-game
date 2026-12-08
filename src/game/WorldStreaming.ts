export interface SectorRequest { sx: number; sz: number; id: string; dist: number; }

export type WorldQuality = 'low' | 'medium' | 'high' | 'ultra';

export function worldQualityProfile(quality: WorldQuality) {
  if (quality === 'low') return { loadedRadius: 1, sectorSize: 160 } as const;
  if (quality === 'medium') return { loadedRadius: 2, sectorSize: 120 } as const;
  if (quality === 'ultra') return { loadedRadius: 4, sectorSize: 120 } as const;
  return { loadedRadius: 3, sectorSize: 120 } as const;
}

/** Missing sectors nearest-first; a fresh center replaces stale requests. */
export function worldSectorQueue(
  cx: number, cz: number, radius: number, sectorSize: number, loaded: ReadonlySet<string>,
  travel?: { x: number; z: number },
): SectorRequest[] {
  const queue: SectorRequest[] = [];
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const sx = cx + dx, sz = cz + dz;
      const id = `${sx}_${sz}`;
      if (loaded.has(id)) continue;
      const distance = Math.hypot(dx * sectorSize, dz * sectorSize);
      const directionalBias = travel ? (dx * travel.x + dz * travel.z) * sectorSize * 0.22 : 0;
      queue.push({ sx, sz, id, dist: Math.max(0, distance - directionalBias) });
    }
  }
  return queue.sort((a, b) => a.dist - b.dist || a.sz - b.sz || a.sx - b.sx);
}
