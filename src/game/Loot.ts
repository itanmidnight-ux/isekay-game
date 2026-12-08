import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import type { EnemyDef, ItemDef } from '../data/types';
import { ITEMS } from '../data/items';
import { glowSprite } from '../render/Materials';

export interface LootCollect { id: string; qty: number; item?: ItemDef; }
export interface CoinDrop { copper: number; silver: number; gold: number; }

interface Drop {
  root: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Sprite;
  id: string;
  qty: number;
  active: boolean;
  age: number;
  baseY: number;
  phase: number;
}

export interface LootDropSave {
  id: string;
  qty: number;
  position: [number, number, number];
  age: number;
}

/** Botín físico con pooling: cada muerte puede dejar objetos recogibles y monedas. */
export class LootSystem {
  readonly group = new THREE.Group();
  private drops: Drop[] = [];
  private geometry = new THREE.IcosahedronGeometry(0.18, 1);
  private materials = new Map<string, THREE.MeshStandardMaterial>();

  constructor(scene: THREE.Scene, private maxDrops = 32) {
    scene.add(this.group);
    for (let i = 0; i < maxDrops; i++) this.drops.push(this.makeDrop(i));
  }

  private makeDrop(index: number): Drop {
    const root = new THREE.Group();
    root.visible = false;
    const core = new THREE.Mesh(this.geometry, this.material('common', 0xd8b46a));
    core.castShadow = false;
    const halo = glowSprite(0xffd479, 0.85, 0.3);
    root.add(core, halo);
    this.group.add(root);
    return { root, core, halo, id: '', qty: 0, active: false, age: 0, baseY: 0, phase: index * 0.73 };
  }

  private material(rarity: string, color: number) {
    let mat = this.materials.get(rarity);
    if (!mat) {
      mat = finishSurface(new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.35, emissive: color, emissiveIntensity: 0.12 }), 'metal');
      this.materials.set(rarity, mat);
    }
    return mat;
  }

  private rarityColor(rarity?: string) {
    return rarity === 'legendary' ? 0xffb52e : rarity === 'epic' ? 0xc56bff : rarity === 'rare' ? 0x59b6ff : rarity === 'uncommon' ? 0x5ddc7a : 0xd8b46a;
  }

  /** Spawnea un item específico. */
  spawn(id: string, qty: number, position: THREE.Vector3) {
    const item = ITEMS.find(i => i.id === id);
    if (!item || qty <= 0) return;
    let drop = this.drops.find(d => !d.active);
    if (!drop) drop = this.drops.reduce((a, b) => a.age > b.age ? a : b);
    drop.id = id; drop.qty = Math.floor(qty); drop.active = true; drop.age = 0;
    drop.baseY = position.y + 0.32;
    drop.root.position.set(position.x + (Math.random() - 0.5) * 0.8, drop.baseY, position.z + (Math.random() - 0.5) * 0.8);
    drop.root.visible = true;
    const color = this.rarityColor(item.rarity);
    drop.core.material = this.material(item.rarity, color);
    (drop.halo.material as THREE.SpriteMaterial).color.setHex(color);
    drop.root.scale.setScalar(item.kind === 'weapon' || item.kind === 'armor' ? 1.35 : 1);
  }

  /** Convierte cobre total en monedas reales (100 cobre = 1 plata, 100 plata = 1 oro). */
  static toCoins(totalCopper: number): CoinDrop {
    const copper = Math.max(0, Math.floor(totalCopper));
    const gold = Math.floor(copper / 10000);
    const silver = Math.floor((copper % 10000) / 100);
    const remainingCopper = copper % 100;
    return { gold, silver, copper: remainingCopper };
  }

  /** Formatea monedas para UI. */
  static formatCoins(copper: number): string {
    const { gold, silver, copper: c } = this.toCoins(copper);
    const parts: string[] = [];
    if (gold) parts.push(`${gold}🟡`);
    if (silver) parts.push(`${silver}🔷`);
    if (c || parts.length === 0) parts.push(`${c}🔶`);
    return parts.join(' ');
  }

  /** Spawnea monedas reales como drops separados. */
  private spawnCoins(copper: number, position: THREE.Vector3) {
    const { gold, silver, copper: c } = LootSystem.toCoins(copper);
    if (gold > 0) this.spawn('moneda_oro', gold, position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6)));
    if (silver > 0) this.spawn('moneda_plata', silver, position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6)));
    if (c > 0) this.spawn('moneda_cobre', c, position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6)));
  }

  /** Tirada de botín según nivel, familia y rareza del enemigo. */
  spawnFromEnemy(def: EnemyDef, position: THREE.Vector3) {
    // 1. Botín definido en el enemigo (materiales específicos)
    for (const entry of def.loot) {
      if (Math.random() <= entry.chance) {
        const qty = entry.qty
          ? Math.round(entry.qty[0] + Math.random() * (entry.qty[1] - entry.qty[0]))
          : 1;
        this.spawn(entry.id, Math.max(1, qty), position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.0, 0, (Math.random() - 0.5) * 1.0)));
      }
    }

    // 2. Monedas reales según rango del enemigo
    if (def.gold) {
      const [minG, maxG] = def.gold;
      const coinAmount = Math.floor(minG + Math.random() * (maxG - minG + 1));
      this.spawnCoins(coinAmount, position);
    } else {
      // Fallback por nivel si no tiene gold definido
      const baseCopper = Math.floor(def.level * 8 + Math.random() * def.level * 4);
      this.spawnCoins(baseCopper, position);
    }

    // 3. Equipo raro según nivel/jefe
    const isBoss = def.behaviour === 'boss' || def.boss;
    const rareChance = isBoss ? 0.45 : 0.10;
    if (Math.random() < rareChance) {
      const candidates = ITEMS.filter(item =>
        (item.kind === 'weapon' || item.kind === 'armor' || item.kind === 'helmet' || item.kind === 'gloves' || item.kind === 'boots' || item.kind === 'ring' || item.kind === 'amulet') &&
        (item.level ?? 1) <= def.level + 3 &&
        (item.level ?? 1) >= Math.max(1, def.level - 10)
      );
      if (candidates.length) {
        const chosen = candidates[Math.floor(Math.random() * candidates.length)];
        this.spawn(chosen.id, 1, position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.2, (Math.random() - 0.5) * 1.2)));
      }
    }

    // 4. Bonus de jefe: materiales especiales y más monedas
    if (isBoss) {
      // Gemas brutas escaladas
      this.spawn('gema_bruta', 1 + Math.floor(def.level / 15), position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.8)));
      // Esencia según elemento del jefe
      const essenceMap: Record<string, string> = {
        fire: 'esencia_fuego', ice: 'esencia_hielo', wind: 'esencia_viento',
        lightning: 'esencia_rayo', dark: 'esencia_oscura', light: 'esencia_luz',
        nature: 'esencia_naturaleza', water: 'esencia_agua', earth: 'esencia_tierra',
        spirit: 'esencia_espiritu', space: 'esencia_magica', time: 'esencia_magica',
        gravity: 'esencia_magica', physical: 'esencia_magica'
      };
      const essenceId = essenceMap[def.element] || 'esencia_magica';
      this.spawn(essenceId, 1 + Math.floor(def.level / 20), position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.8)));
      // Monedas extra de jefe
      const bossBonusCopper = Math.floor(def.level * 25 + Math.random() * def.level * 15);
      this.spawnCoins(bossBonusCopper, position);
    }
  }

  update(dt: number, player: THREE.Vector3, collect: (drop: LootCollect) => void) {
    for (const drop of this.drops) {
      if (!drop.active) continue;
      drop.age += dt;
      drop.root.rotation.y += dt * 1.4;
      drop.root.position.y = drop.baseY + Math.sin(drop.age * 2.6 + drop.phase) * 0.09;
      const dx = player.x - drop.root.position.x;
      const dy = player.y - drop.root.position.y;
      const dz = player.z - drop.root.position.z;
      if (dx * dx + dy * dy + dz * dz < 2.1 * 2.1) {
        const item = ITEMS.find(i => i.id === drop.id);
        collect({ id: drop.id, qty: drop.qty, item });
        drop.active = false; drop.root.visible = false;
      } else if (drop.age > 180) {
        drop.active = false; drop.root.visible = false;
      }
    }
  }

  serialize(): LootDropSave[] {
    return this.drops.filter(drop => drop.active).map(drop => ({
      id: drop.id, qty: drop.qty,
      position: [drop.root.position.x, drop.root.position.y, drop.root.position.z],
      age: drop.age,
    }));
  }

  restore(saves: readonly LootDropSave[] = []) {
    this.clear();
    for (const saved of saves.slice(0, this.maxDrops)) {
      if (!saved.id || !Number.isFinite(saved.qty) || saved.qty <= 0 ||
        !Array.isArray(saved.position) || saved.position.length !== 3 || !saved.position.every(Number.isFinite)) continue;
      const drop = this.drops.find(candidate => !candidate.active);
      if (!drop) break;
      this.spawn(saved.id, saved.qty, new THREE.Vector3(...saved.position));
      drop.root.position.set(...saved.position);
      drop.baseY = saved.position[1];
      drop.age = Number.isFinite(saved.age) ? Math.max(0, saved.age) : 0;
    }
  }

  clear() { for (const drop of this.drops) { drop.active = false; drop.root.visible = false; } }

  dispose(scene: THREE.Scene) {
    scene.remove(this.group);
    this.geometry.dispose();
    for (const mat of this.materials.values()) mat.dispose();
  }
}
