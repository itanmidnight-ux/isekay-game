import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import { hash, mulberry32 } from '../core/MathUtils';

const RESPAWN_SECONDS = 21600;
const SITES = [
  { id: 'kharun', x: -1020, z: 620, radius: 260, tier: 'dwarf' as const },
  { id: 'dragon_mountains', x: 60, z: -1080, radius: 290, tier: 'high' as const },
];
const ORE_COLORS = { iron: 0x7f8994, silver: 0xcbd5e1, gold: 0xf2bd45, mithril: 0x62d9ed };
const ORE_NAMES = { iron: 'Hierro', silver: 'Plata', gold: 'Oro', mithril: 'Mitrilo' };
type OreTier = keyof typeof ORE_COLORS;
type SiteTier = 'dwarf' | 'high';
interface Deposit { id: string; x: number; z: number; tier: SiteTier; ore: OreTier; group: THREE.Group; respawnAt: number; }
export interface MiningState { id: string; respawnAt: number; }

/** Vetas visibles y agotables en las dos cordilleras del mapa. */
export class MiningSystem {
  readonly group = new THREE.Group();
  private deposits: Deposit[] = [];
  private rocks = new THREE.DodecahedronGeometry(0.62, 0);
  private crystal = new THREE.OctahedronGeometry(0.38, 0);
  private rockMaterial = finishSurface(new THREE.MeshStandardMaterial({ color: 0x625d59, roughness: 0.94 }), 'stone');
  private oreMaterials = new Map<OreTier, THREE.MeshStandardMaterial>();

  constructor(scene: THREE.Scene, private groundHeight: (x: number, z: number) => number) {
    scene.add(this.group);
    for (const site of SITES) {
      for (let i = 0; i < 8; i++) {
        const random = mulberry32(hash(`${site.id}_vein_${i}`));
        const angle = random() * Math.PI * 2;
        const radius = site.radius * (0.36 + random() * 0.58);
        const x = site.x + Math.cos(angle) * radius;
        const z = site.z + Math.sin(angle) * radius;
        const id = `${site.id}_vein_${i}`;
        const value = random();
        const ore: OreTier = site.tier === 'high'
          ? value < 0.24 ? 'iron' : value < 0.47 ? 'silver' : value < 0.73 ? 'gold' : 'mithril'
          : value < 0.38 ? 'iron' : value < 0.7 ? 'silver' : value < 0.92 ? 'gold' : 'mithril';
        const group = this.createDeposit(id, x, z, ore, random);
        this.deposits.push({ id, x, z, tier: site.tier, ore, group, respawnAt: 0 });
      }
    }
  }

  private material(ore: OreTier) {
    let material = this.oreMaterials.get(ore);
    if (!material) {
      material = finishSurface(new THREE.MeshStandardMaterial({ color: ORE_COLORS[ore], roughness: 0.3, metalness: 0.58, emissive: ORE_COLORS[ore], emissiveIntensity: 0.18 }), 'metal');
      this.oreMaterials.set(ore, material);
    }
    return material;
  }

  private createDeposit(id: string, x: number, z: number, ore: OreTier, random: () => number) {
    const group = new THREE.Group();
    group.name = id;
    group.position.set(x, this.groundHeight(x, z), z);
    const rock = new THREE.Mesh(this.rocks, this.rockMaterial);
    rock.position.set(0, 0.4, 0);
    rock.scale.set(1.35, 0.9, 1.05);
    group.add(rock);
    const vein = new THREE.Mesh(this.crystal, this.material(ore));
    vein.name = `ore-${ore}`;
    vein.position.set((random() - 0.5) * 0.5, 0.82, (random() - 0.5) * 0.48);
    vein.scale.set(0.8, 1.7, 0.8);
    vein.rotation.set(random() * 0.4, random() * Math.PI, random() * 0.35);
    group.add(vein);
    this.group.add(group);
    return group;
  }

  nearby(x: number, z: number, now: number) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(now) || now < 0) return undefined;
    let nearest: Deposit | undefined;
    let distanceSq = 3.2 * 3.2;
    for (const deposit of this.deposits) {
      const dx = x - deposit.x, dz = z - deposit.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < distanceSq) { nearest = deposit; distanceSq = d2; }
    }
    if (!nearest) return undefined;
    const exhausted = nearest.respawnAt > now;
    return { id: nearest.id, label: exhausted ? `Veta agotada · ${Math.ceil((nearest.respawnAt - now) / 60)} min` : `Extraer veta de ${ORE_NAMES[nearest.ore]}`, exhausted };
  }

  mine(id: string, now: number) {
    if (!id || !Number.isFinite(now) || now < 0) return undefined;
    const deposit = this.deposits.find(candidate => candidate.id === id);
    if (!deposit || deposit.respawnAt > now) return undefined;
    const random = mulberry32(hash(`${id}_${Math.floor(now / RESPAWN_SECONDS)}`));
    const ore = deposit.ore;
    deposit.respawnAt = now + RESPAWN_SECONDS;
    deposit.group.visible = false;
    const itemId = ore === 'iron' ? 'mineral_hierro' : ore === 'silver' ? 'mena_plata' : ore === 'gold' ? 'mena_oro' : 'mena_mitrilo';
    const qty = ore === 'mithril' ? 1 : 2 + Math.floor(random() * 3);
    return { itemId, qty, ore };
  }

  update(now: number) {
    if (!Number.isFinite(now) || now < 0) return;
    for (const deposit of this.deposits) {
      if (deposit.respawnAt > 0 && deposit.respawnAt <= now) {
        deposit.respawnAt = 0;
        deposit.group.visible = true;
      }
    }
  }

  restoreDeposit(id: string) {
    const deposit = this.deposits.find(candidate => candidate.id === id);
    if (!deposit) return;
    deposit.respawnAt = 0;
    deposit.group.visible = true;
  }

  serialize(): MiningState[] {
    return this.deposits.filter(deposit => deposit.respawnAt > 0).map(({ id, respawnAt }) => ({ id, respawnAt }));
  }

  load(state?: readonly MiningState[]) {
    const byId = new Map<string, number>();
    if (Array.isArray(state)) {
      for (const row of state) {
        if (!row || typeof row.id !== 'string' || !Number.isFinite(row.respawnAt) || row.respawnAt <= 0) continue;
        byId.set(row.id, row.respawnAt);
      }
    }
    for (const deposit of this.deposits) {
      deposit.respawnAt = Math.max(0, byId.get(deposit.id) ?? 0);
      deposit.group.visible = deposit.respawnAt === 0;
    }
  }

  setVisible(visible: boolean) { this.group.visible = visible; }
}
