type Aabb2 = { x: number; z: number; hw: number; hd: number };

interface GridEntry<T> {
  value: T;
  seenAt: number;
}

/** Static uniform grid for broadphase queries in the XZ plane. */
export class SpatialGrid<T extends Aabb2> {
  private readonly cells = new Map<number, GridEntry<T>[]>();
  private queryStamp = 0;

  constructor(readonly cellSize = 32) {}

  insert(value: T) {
    const minX = this.cell(value.x - value.hw);
    const maxX = this.cell(value.x + value.hw);
    const minZ = this.cell(value.z - value.hd);
    const maxZ = this.cell(value.z + value.hd);
    const entry: GridEntry<T> = { value, seenAt: 0 };
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        const key = this.key(x, z);
        const bucket = this.cells.get(key);
        if (bucket) bucket.push(entry);
        else this.cells.set(key, [entry]);
      }
    }
  }

  /** Visits unique candidates near a circle; returns early when visit returns true. */
  forEachNear(x: number, z: number, radius: number, visit: (value: T) => boolean): boolean {
    if (this.queryStamp >= Number.MAX_SAFE_INTEGER) {
      for (const bucket of this.cells.values()) for (const entry of bucket) entry.seenAt = 0;
      this.queryStamp = 0;
    }
    const stamp = ++this.queryStamp;
    const minX = this.cell(x - radius);
    const maxX = this.cell(x + radius);
    const minZ = this.cell(z - radius);
    const maxZ = this.cell(z + radius);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const bucket = this.cells.get(this.key(cx, cz));
        if (!bucket) continue;
        for (const entry of bucket) {
          if (entry.seenAt === stamp) continue;
          entry.seenAt = stamp;
          if (visit(entry.value)) return true;
        }
      }
    }
    return false;
  }

  private cell(value: number) { return Math.floor(value / this.cellSize); }

  private key(x: number, z: number) {
    // World coordinates stay far inside this signed 16-bit cell range.
    return (x + 32768) * 65536 + (z + 32768);
  }
}
