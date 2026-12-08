import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import type { TownInstance } from '../world/Town';
import { hash, mulberry32 } from '../core/MathUtils';

const scorchMaterial = finishSurface(new THREE.MeshStandardMaterial({ color: 0x211d1b, roughness: 0.97, transparent: true, opacity: 0.64, depthWrite: false }), 'terrain');
const charMaterial = finishSurface(new THREE.MeshStandardMaterial({ color: 0x302720, roughness: 1 }), 'wood');
const rubbleMaterial = finishSurface(new THREE.MeshStandardMaterial({ color: 0x625b54, roughness: 1 }), 'stone');
const scorchGeometry = new THREE.CircleGeometry(1, 12);
const charGeometry = new THREE.BoxGeometry(1, 1, 0.09);
const rubbleGeometry = new THREE.IcosahedronGeometry(1, 0);

/** Persistent, low-cost signs of raid damage attached to affected town buildings. */
export class VillageAftermath {
  private readonly groups = new Map<string, THREE.Group>();

  apply(town: TownInstance, severity: number) {
    this.remove(town.id);
    const count = Math.max(0, Math.min(3, Math.floor(severity)));
    if (!count) return;
    const candidates = town.buildings.filter(building => building.kind !== 'castle');
    if (!candidates.length) return;
    const random = mulberry32(hash(`${town.id}:raid_aftermath`));
    const ordered = [...candidates].sort((a, b) => hash(`${town.id}:${a.id}`) - hash(`${town.id}:${b.id}`));
    const root = new THREE.Group();
    root.name = `raid-aftermath:${town.id}`;
    for (const building of ordered.slice(0, Math.min(count, ordered.length))) {
      const site = new THREE.Group();
      site.position.copy(building.pos);
      site.rotation.y = building.rot;
      const side = hash(building.id) % 2 ? 1 : -1;
      const mark = new THREE.Mesh(scorchGeometry, scorchMaterial);
      mark.rotation.x = -Math.PI / 2;
      mark.position.set(side * building.w * 0.2, 0.09, building.d / 2 + 1.35);
      mark.scale.set(2.1 + random() * 0.7, 1.25 + random() * 0.6, 1);
      site.add(mark);

      const charredFacade = new THREE.Mesh(charGeometry, charMaterial);
      charredFacade.position.set(side * building.w * 0.24, Math.min(building.h * 0.62, building.h - 0.45), building.d / 2 + 0.055);
      charredFacade.scale.set(Math.max(1.1, building.w * 0.22), Math.max(0.8, building.h * 0.24), 1);
      site.add(charredFacade);
      for (let i = 0; i < 4; i++) {
        const rubble = new THREE.Mesh(rubbleGeometry, rubbleMaterial);
        rubble.position.set((random() - 0.5) * 2.9, 0.18 + random() * 0.25, building.d / 2 + 0.6 + random() * 1.9);
        rubble.scale.set(0.24 + random() * 0.5, 0.22 + random() * 0.38, 0.25 + random() * 0.5);
        rubble.rotation.set(random() * 0.8, random() * Math.PI, random() * 0.8);
        site.add(rubble);
      }
      root.add(site);
    }
    town.group.add(root);
    this.groups.set(town.id, root);
  }

  private remove(townId: string) {
    const group = this.groups.get(townId);
    if (!group) return;
    group.removeFromParent();
    this.groups.delete(townId);
  }
}
