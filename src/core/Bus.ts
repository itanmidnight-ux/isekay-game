// Tiny typed event bus.
type Handler = (payload?: any) => void;

class Bus {
  private map = new Map<string, Set<Handler>>();
  on(evt: string, fn: Handler) {
    let set = this.map.get(evt);
    if (!set) { set = new Set(); this.map.set(evt, set); }
    set.add(fn);
    return () => set!.delete(fn);
  }
  off(evt: string, fn: Handler) { this.map.get(evt)?.delete(fn); }
  emit(evt: string, payload?: any) {
    const set = this.map.get(evt);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (e) { console.error('[bus]', evt, e); }
    }
  }
  clear() { this.map.clear(); }
}

export const bus = new Bus();

export type GameEvent =
  | 'xp' | 'levelup' | 'quest' | 'damage' | 'kill' | 'loot' | 'gold' | 'notify'
  | 'combat' | 'cast' | 'dialogue' | 'death' | 'respawn' | 'region' | 'time'
  | 'weather' | 'save' | 'load' | 'equip' | 'stat' | 'interact' | 'boss';
