import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import { transform, box, cyl, mergedMesh, sph, type Part } from '../world/Build';
import { applyMasonryUV, masonryMaterial } from '../render/Materials';
import { hash, mulberry32 } from '../core/MathUtils';
import type { DungeonDef, DungeonTheme } from '../data/dungeons';

const THEMES = {
  cave: { floor: 0x5a565f, wall: 0x41434d, accent: 0x8b7b69, glow: 0xffa54a },
  ruin: { floor: 0x6b655c, wall: 0x514b46, accent: 0xb49c73, glow: 0xffc86a },
  forest: { floor: 0x3f5143, wall: 0x2d3d33, accent: 0x6d8c59, glow: 0x78e69a },
  fire: { floor: 0x4b3432, wall: 0x2d2428, accent: 0x8d4b36, glow: 0xff642e },
  ice: { floor: 0x718a9b, wall: 0x536a7d, accent: 0xb8e6f2, glow: 0x79dcff },
  dark: { floor: 0x352f48, wall: 0x211c31, accent: 0x70558d, glow: 0xb069ff },
  mine: { floor: 0x514a43, wall: 0x39342f, accent: 0x8f7655, glow: 0xffb14e },
} as const;

const FLOOR_THEME_PATHS: Record<DungeonTheme, readonly DungeonTheme[]> = {
  cave: ['cave', 'mine', 'ruin', 'dark', 'ice'],
  ruin: ['ruin', 'cave', 'forest', 'dark', 'fire'],
  forest: ['forest', 'ruin', 'cave', 'ice', 'dark'],
  fire: ['fire', 'ruin', 'cave', 'dark', 'ice'],
  ice: ['ice', 'cave', 'ruin', 'dark', 'fire'],
  dark: ['dark', 'fire', 'ruin', 'ice', 'cave'],
  mine: ['mine', 'cave', 'ruin', 'fire', 'dark'],
};

export function dungeonFloorTheme(base: DungeonTheme, floor: number): DungeonTheme {
  const path = FLOOR_THEME_PATHS[base];
  const index = Math.max(0, Math.floor(Number.isFinite(floor) ? floor : 0));
  return path[index % path.length];
}

interface Area { x: number; z: number; w: number; d: number; }
interface RoomArea extends Area { openings: Partial<Record<'north' | 'south' | 'east' | 'west', { offset: number; width: number }[]>>; }
export const DUNGEON_SECRET_REWARDS = ['pocion_vida_mayor', 'gema_bruta', 'hierba_lunar', 'esencia_oscura', 'lingote_acero'] as const;

export function dungeonFloorBlueprint(id: string, floor: number) {
  const random = mulberry32(hash(`${id}_${floor}_floor`));
  const shift = random() < 0.5 ? -3 : 3;
  const branch = random() < 0.5 ? -1 : 1;
  const branchZ = -10 + Math.round(random() * 4 - 2);
  const sideW = 11 + Math.floor(random() * 4);
  const hub: RoomArea = {
    x: shift, z: -10, w: 18, d: 14,
    openings: { north: [{ offset: -shift, width: 4 }], south: [{ offset: -shift, width: 4 }], [branch < 0 ? 'west' : 'east']: [{ offset: branchZ + 10, width: 4 }] },
  };
  const entry: RoomArea = { x: 0, z: 12, w: 18, d: 14, openings: { north: [{ offset: 0, width: 5 }] } };
  const arena: RoomArea = { x: 0, z: -34, w: 22, d: 14, openings: { south: [{ offset: 0, width: 5 }] } };
  const sideX = shift + branch * (9 + 1 + sideW / 2);
  const side: RoomArea = {
    x: sideX, z: branchZ, w: sideW, d: 11,
    openings: { [branch < 0 ? 'east' : 'west']: [{ offset: 0, width: 4 }] },
  };
  const entryHall: Area = { x: shift / 2, z: 1, w: 4 + Math.abs(shift), d: 11 };
  const arenaHall: Area = { x: shift / 2, z: -22, w: 4 + Math.abs(shift), d: 12 };
  const sideHall: Area = { x: shift + branch * 9.5, z: branchZ, w: 3.2, d: 4 };
  return {
    areas: [entry, entryHall, hub, arenaHall, arena, sideHall, side],
    rooms: [entry, hub, arena, side], entry, hub, arena, side,
    entryHall, arenaHall, sideHall, branch, sideW,
    next: [0, -39.2] as const,
    bossSpawn: [0, -34] as const,
    secretChest: [sideX + branch * (sideW * 0.28), branchZ] as const,
  };
}

/** Seeded multi-room floor graph with a main route, side branch and secret cache. */
export class DungeonRoom {
  readonly group = new THREE.Group();
  readonly entrance = new THREE.Vector3(0, 0, 15);
  readonly exit = new THREE.Vector3(-6, 0, 11);
  readonly next: THREE.Vector3;
  readonly bossSpawn: THREE.Vector3;
  readonly spawnPoints: THREE.Vector3[] = [];
  readonly colliders: { x: number; z: number; hw: number; hd: number }[] = [];
  readonly secretChest: THREE.Vector3;
  readonly checkpoint: THREE.Vector3;
  readonly secretReward: { id: string; qty: number };
  readonly floorTheme: DungeonTheme;
  readonly atmosphere: { background: number; fog: number; density: number };
  private readonly walkable: Area[] = [];
  private portal = new THREE.Group();
  private portalRing!: THREE.Mesh;
  private portalVeil!: THREE.Mesh;
  private portalLight: THREE.PointLight;
  private portalOpen = false;
  private chestMesh = new THREE.Group();
  private checkpointFire = new THREE.Group();
  private checkpointFlame = new THREE.Group();
  private checkpointLight!: THREE.PointLight;
  private phase = 0;

  constructor(scene: THREE.Scene, def: DungeonDef, floor: number) {
    this.floorTheme = dungeonFloorTheme(def.theme, floor);
    const theme = THEMES[this.floorTheme];
    this.atmosphere = {
      background: this.floorTheme === 'ice' ? 0x142a3c : this.floorTheme === 'forest' ? 0x101b18 : theme.wall,
      fog: this.floorTheme === 'ice' ? 0x4d8298 : this.floorTheme === 'forest' ? 0x314b38 : theme.wall,
      density: this.floorTheme === 'ice' || this.floorTheme === 'forest' ? 0.009 : 0.012,
    };
    const layout = dungeonFloorBlueprint(def.id, floor);
    const random = mulberry32(hash(`${def.id}_${floor}_details`));
    const { entry, hub, arena, side, entryHall, arenaHall, sideHall } = layout;
    this.walkable.push(...layout.areas);
    this.next = new THREE.Vector3(layout.next[0], 0, layout.next[1]);
    this.bossSpawn = new THREE.Vector3(layout.bossSpawn[0], 0, layout.bossSpawn[1]);
    this.secretChest = new THREE.Vector3(layout.secretChest[0], 0, layout.secretChest[1]);
    this.checkpoint = new THREE.Vector3(layout.hub.x, 0, layout.hub.z);
    const rewardRandom = mulberry32(hash(`${def.id}_${floor}_chest`));
    this.secretReward = { id: DUNGEON_SECRET_REWARDS[Math.floor(rewardRandom() * DUNGEON_SECRET_REWARDS.length)], qty: 1 + (rewardRandom() < 0.2 ? 1 : 0) };

    this.group.name = `dungeon-${def.id}-${floor}`;
    scene.add(this.group);
    const parts: Part[] = [];
    const flames: Part[] = [];
    for (const area of this.walkable) this.addFloor(area, theme.floor, theme.wall, parts);
    this.addRoomWalls(entry, theme.wall, theme.accent, parts);
    this.addRoomWalls(hub, theme.wall, theme.accent, parts);
    this.addRoomWalls(arena, theme.wall, theme.accent, parts);
    this.addRoomWalls(side, theme.wall, theme.accent, parts);
    this.addCorridorTrim(entryHall, theme.accent, parts);
    this.addCorridorTrim(arenaHall, theme.accent, parts);
    this.addCorridorTrim(sideHall, theme.accent, parts);
    this.addRoomDetails(entry, hub, arena, theme.accent, parts);
    this.addThemeDetails(this.floorTheme, theme.accent, random, parts);
    this.addTorches(entry, hub, arena, theme.glow, flames);

    const staticMesh = mergedMesh(parts, masonryMaterial(0xffffff, true));
    applyMasonryUV(staticMesh.geometry);
    staticMesh.castShadow = false;
    this.group.add(staticMesh);
    const flameMesh = mergedMesh(flames, finishSurface(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xff481a, emissiveIntensity: 1.2 }), 'stone'));
    this.group.add(flameMesh);
    for (const [x, z] of [[0, 12], [-12, -8], [12, -8], [0, -34]] as const) {
      const light = new THREE.PointLight(theme.glow, 15, 18, 2);
      light.position.set(x, 2.5, z); this.group.add(light);
    }

    this.portal.position.copy(this.next);
    this.portalRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.12, 8, 28), finishSurface(new THREE.MeshStandardMaterial({ color: theme.glow, emissive: theme.glow, emissiveIntensity: 1.3, transparent: true, opacity: 0.32 }), 'metal'));
    this.portalRing.position.y = 1.45; this.portal.add(this.portalRing);
    this.portalVeil = new THREE.Mesh(new THREE.CircleGeometry(1.02, 28), finishSurface(new THREE.MeshStandardMaterial({ color: theme.glow, emissive: theme.glow, emissiveIntensity: 0.9, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false }), 'water'));
    this.portalVeil.position.y = 1.45; this.portal.add(this.portalVeil);
    this.portalLight = new THREE.PointLight(theme.glow, 2.1, 12, 2);
    this.portalLight.position.y = 1.5; this.portal.add(this.portalLight); this.group.add(this.portal);

    const exitRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 7, 22), finishSurface(new THREE.MeshStandardMaterial({ color: 0x75e69a, emissive: 0x75e69a, emissiveIntensity: 1.2 }), 'metal'));
    exitRing.position.copy(this.exit); exitRing.position.y = 0.06; exitRing.rotation.x = Math.PI / 2; this.group.add(exitRing);
    this.buildSecretChest(theme.accent);
    this.buildCheckpoint(theme.glow, theme.accent);
    this.spawnPoints.push(
      new THREE.Vector3(hub.x - 5, 0, hub.z + 1), new THREE.Vector3(hub.x + 5, 0, hub.z + 1),
      new THREE.Vector3(side.x - layout.branch * 2.5, 0, side.z + 2.5),
      new THREE.Vector3(-6, 0, -32), new THREE.Vector3(6, 0, -32),
      new THREE.Vector3(-7, 0, -36), new THREE.Vector3(7, 0, -36),
    );
  }

  private addFloor(area: Area, color: number, seam: number, parts: Part[]) {
    parts.push(box(area.w, 0.5, area.d, area.x, -0.28, area.z, 0, color));
    const left = area.x - area.w / 2, right = area.x + area.w / 2;
    const top = area.z - area.d / 2, bottom = area.z + area.d / 2;
    for (let x = Math.ceil(left / 2) * 2; x < right; x += 2) parts.push(box(0.025, 0.018, area.d - 0.2, x, 0.005, area.z, 0, seam));
    for (let z = Math.ceil(top / 2) * 2; z < bottom; z += 2) parts.push(box(area.w - 0.2, 0.018, 0.025, area.x, 0.006, z, 0, seam));
  }

  private addRoomWalls(room: RoomArea, wallColor: number, trimColor: number, parts: Part[]) {
    const y = 2.65, height = 5.5, thick = 0.65;
    this.horizontalWall(room, room.z - room.d / 2, 'north', y, height, thick, wallColor, parts);
    this.horizontalWall(room, room.z + room.d / 2, 'south', y, height, thick, wallColor, parts);
    this.verticalWall(room, room.x - room.w / 2, 'west', y, height, thick, wallColor, parts);
    this.verticalWall(room, room.x + room.w / 2, 'east', y, height, thick, wallColor, parts);
    for (const x of [room.x - room.w / 2 + 1.2, room.x + room.w / 2 - 1.2]) {
      parts.push(box(0.22, 5.7, 0.22, x, 2.75, room.z, 0, trimColor));
      this.colliders.push({ x, z: room.z, hw: 0.18, hd: 0.18 });
    }
  }

  private horizontalWall(room: RoomArea, z: number, side: 'north' | 'south', y: number, h: number, d: number, color: number, parts: Part[]) {
    const lo = room.x - room.w / 2, hi = room.x + room.w / 2;
    const openings = (room.openings[side] ?? []).map(o => ({ lo: room.x + o.offset - o.width / 2, hi: room.x + o.offset + o.width / 2 })).sort((a, b) => a.lo - b.lo);
    let cursor = lo;
    for (const opening of openings) {
      if (opening.lo > cursor) parts.push(box(opening.lo - cursor, h, d, (cursor + opening.lo) / 2, y, z, 0, color));
      cursor = Math.max(cursor, opening.hi);
    }
    if (cursor < hi) parts.push(box(hi - cursor, h, d, (cursor + hi) / 2, y, z, 0, color));
  }

  private verticalWall(room: RoomArea, x: number, side: 'east' | 'west', y: number, h: number, d: number, color: number, parts: Part[]) {
    const lo = room.z - room.d / 2, hi = room.z + room.d / 2;
    const openings = (room.openings[side] ?? []).map(o => ({ lo: room.z + o.offset - o.width / 2, hi: room.z + o.offset + o.width / 2 })).sort((a, b) => a.lo - b.lo);
    let cursor = lo;
    for (const opening of openings) {
      if (opening.lo > cursor) parts.push(box(d, h, opening.lo - cursor, x, y, (cursor + opening.lo) / 2, 0, color));
      cursor = Math.max(cursor, opening.hi);
    }
    if (cursor < hi) parts.push(box(d, h, hi - cursor, x, y, (cursor + hi) / 2, 0, color));
  }

  private addCorridorTrim(area: Area, color: number, parts: Part[]) {
    const x0 = area.x - area.w / 2, x1 = area.x + area.w / 2;
    const z0 = area.z - area.d / 2, z1 = area.z + area.d / 2;
    parts.push(box(0.24, 4.8, area.d, x0, 2.35, area.z, 0, color));
    parts.push(box(0.24, 4.8, area.d, x1, 2.35, area.z, 0, color));
    const radius = area.w / 2 - 0.12;
    for (const z of [z0, z1]) {
      for (let segment = 0; segment < 11; segment++) {
        const angle = (segment + 0.5) * Math.PI / 11;
        parts.push({
          geo: transform(new THREE.BoxGeometry(radius * 0.285, 0.32, 0.55),
            area.x + Math.cos(angle) * radius, 3.1 + Math.sin(angle) * radius, z, 0, 0, angle + Math.PI / 2),
          color: new THREE.Color(color).multiplyScalar(segment === 5 ? 1.22 : 0.92 + segment % 3 * 0.06).getHex(),
        });
      }
    }
  }

  private addRoomDetails(entry: RoomArea, hub: RoomArea, arena: RoomArea, color: number, parts: Part[]) {
    for (const room of [entry, hub, arena]) {
      for (const xSign of [-1, 1]) for (const zSign of [-1, 1]) {
        const x = room.x + xSign * (room.w / 2 - 1.8), z = room.z + zSign * (room.d / 2 - 1.8);
        parts.push(cyl(0.55, 0.55, 4.3, 10, x, 2.1, z, color));
        parts.push(cyl(0.72, 0.72, 0.24, 10, x, 0.12, z, color));
        parts.push(cyl(0.65, 0.65, 0.24, 10, x, 4.25, z, color));
        this.colliders.push({ x, z, hw: 0.68, hd: 0.68 });
      }
    }
  }

  private addThemeDetails(theme: DungeonTheme, accent: number, random: () => number, parts: Part[]) {
    if (theme === 'cave' || theme === 'mine') {
      for (let i = 0; i < 20; i++) {
        const area = i < 8 ? { x: -8, z: -10, w: 15, d: 10 } : { x: 0, z: -34, w: 18, d: 10 };
        const x = area.x + (random() - 0.5) * area.w, z = area.z + (random() - 0.5) * area.d;
        parts.push(random() < 0.5 ? box(0.5, 0.6 + random(), 0.5, x, 0.3, z, random(), accent) : box(0.5, 0.7, 0.5, x, 5, z, random(), accent));
      }
    } else if (theme === 'forest') {
      for (const x of [-20, -14, 14, 20]) parts.push(cyl(0.18, 0.28, 5.4, 7, x, 2.6, -38, 0x4c3a2c));
    } else if (theme === 'ice') {
      for (let i = 0; i < 12; i++) {
        const x = -20 + random() * 40, z = -39 + random() * 12;
        parts.push(box(0.25 + random() * 0.2, 1.2 + random() * 1.4, 0.3, x, 0.55, z, random(), 0xa4d9e8));
      }
    } else {
      for (const x of [-8, 8]) parts.push(box(0.22, 3.5, 0.22, x, 1.75, -34, 0, accent));
    }
  }

  private addTorches(entry: RoomArea, hub: RoomArea, arena: RoomArea, glow: number, flames: Part[]) {
    for (const room of [entry, hub, arena]) {
      const z = room.z - room.d / 2 + 2.3;
      for (const x of [room.x - room.w / 2 + 1.2, room.x + room.w / 2 - 1.2]) {
        flames.push(cyl(0.045, 0.06, 1.15, 7, x, 1.25, z, 0x5a4030));
        flames.push(cyl(0.19, 0.13, 0.22, 8, x, 1.86, z, 0x6c625b));
        flames.push(sph(0.16, x, 2.08, z, glow, 10));
      }
    }
  }

  private buildSecretChest(color: number) {
    this.chestMesh.position.copy(this.secretChest); this.chestMesh.position.y = 0.15;
    const wood = finishSurface(new THREE.MeshStandardMaterial({ color: 0x573522, roughness: 0.76 }), 'wood');
    const metal = finishSurface(new THREE.MeshStandardMaterial({ color, metalness: 0.72, roughness: 0.3, emissive: color, emissiveIntensity: 0.18 }), 'metal');
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.78), wood); body.position.y = 0.35; body.castShadow = true; this.chestMesh.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.18, 0.82), metal); lid.position.y = 0.78; lid.castShadow = true; this.chestMesh.add(lid);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.84), metal); band.position.set(0, 0.42, 0); this.chestMesh.add(band);
    this.group.add(this.chestMesh);
    const light = new THREE.PointLight(color, 1.5, 5, 2); light.position.set(this.secretChest.x, 1.3, this.secretChest.z); this.group.add(light);
    this.colliders.push({ x: this.secretChest.x, z: this.secretChest.z, hw: 0.6, hd: 0.46 });
  }

  private buildCheckpoint(glow: number, stone: number) {
    this.checkpointFire.position.copy(this.checkpoint);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.16, 7, 18), finishSurface(new THREE.MeshStandardMaterial({ color: stone, roughness: 0.92 }), 'stone'));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.18; this.checkpointFire.add(ring);
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), finishSurface(new THREE.MeshStandardMaterial({ color: stone, roughness: 1 }), 'stone'));
      rock.position.set(Math.cos(angle) * 0.78, 0.18, Math.sin(angle) * 0.78); this.checkpointFire.add(rock);
    }
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 7), finishSurface(new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 1.35, transparent: true, opacity: 0.82, depthWrite: false }), 'stone'));
    flame.position.y = 0.75; this.checkpointFlame.add(flame);
    this.checkpointLight = new THREE.PointLight(glow, 1.8, 9, 2);
    this.checkpointLight.position.y = 1.2; this.checkpointFlame.add(this.checkpointLight);
    this.checkpointFire.add(this.checkpointFlame);
    this.group.add(this.checkpointFire);
    this.colliders.push({ x: this.checkpoint.x, z: this.checkpoint.z, hw: 0.55, hd: 0.55 });
  }

  setCheckpointActive(active: boolean) {
    this.checkpointFlame.visible = active;
  }

  setPortalOpen(open: boolean) {
    this.portalOpen = open;
    (this.portalRing.material as THREE.MeshStandardMaterial).opacity = open ? 0.9 : 0.32;
    (this.portalVeil.material as THREE.MeshStandardMaterial).opacity = open ? 0.24 : 0.045;
  }

  setSecretClaimed(claimed: boolean) { this.chestMesh.visible = !claimed; }

  collide(x: number, z: number, radius: number) {
    const inside = this.walkable.some(a => x >= a.x - a.w / 2 + radius && x <= a.x + a.w / 2 - radius &&
      z >= a.z - a.d / 2 + radius && z <= a.z + a.d / 2 - radius);
    if (!inside) return true;
    return this.colliders.some(c => Math.abs(x - c.x) < c.hw + radius && Math.abs(z - c.z) < c.hd + radius);
  }

  update(dt: number) {
    this.phase += dt;
    this.portal.rotation.y = Math.sin(this.phase * 0.7) * 0.12;
    this.portalRing.rotation.z = this.phase * (this.portalOpen ? 0.8 : 0.25);
    const pulse = 1 + Math.sin(this.phase * (this.portalOpen ? 3.2 : 1.5)) * (this.portalOpen ? 0.08 : 0.025);
    this.portalRing.scale.setScalar(pulse);
    this.portalLight.intensity = (this.portalOpen ? 2.8 : 0.8) + Math.sin(this.phase * (this.portalOpen ? 3 : 1.5)) * (this.portalOpen ? 0.55 : 0.12);
    this.checkpointLight.intensity = 1.45 + Math.sin(this.phase * 2.8) * 0.3;
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.group);
    this.group.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      }
    });
  }
}
