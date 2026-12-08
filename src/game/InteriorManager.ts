import { finishSurface } from '../render/TextureGen';
import { useWorldDetail } from '../render/WorldDetail';
import { applyMasonryUV, getDetailTexture, masonryMaterial, oakPlanks, surfaceDetail } from '../render/Materials';
import * as THREE from 'three';
import { fireFlame } from '../world/Build';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { npcEyeOpenness } from './NpcAppearance';

export type InteriorKind = 'castle' | 'shop' | 'smith' | 'guild' | 'inn' | 'temple' | 'chapel' | 'barn' | 'warehouse' | 'alchemy' | 'training' | 'house';
const INTERIOR_KIND_SET = new Set<InteriorKind>(['castle', 'shop', 'smith', 'guild', 'inn', 'temple', 'chapel', 'barn', 'warehouse', 'alchemy', 'training', 'house']);

export function resolveInteriorKind(kind: string): InteriorKind | undefined {
  return INTERIOR_KIND_SET.has(kind as InteriorKind) ? kind as InteriorKind : undefined;
}

export interface InteriorVisit {
  buildingId: string;
  name: string;
  kind: InteriorKind;
  returnPosition: THREE.Vector3;
  returnRotation: number;
  serviceNpcId?: string;
  footprint?: { width: number; depth: number };
}

export interface InteriorFeature {
  id: 'bed' | 'guild_board' | 'anvil' | 'altar' | 'training' | 'chest';
  label: string;
  x: number;
  z: number;
}

export function stepDoorProgress(progress: number, target: number, dt: number) {
  return progress + (target - progress) * Math.min(1, Math.max(0, dt) * 5.5);
}

export function exitDoorBlocks(x: number, z: number, radius: number, open: boolean) {
  return !open && Math.abs(z - 6.25) < radius + 0.12 && Math.abs(x) < 1.9 + radius;
}

/** Procedural walkable interiors sized for the first-person controller. */
export class InteriorManager {
  readonly group = new THREE.Group();
  private active?: InteriorVisit;
  private staffClone?: THREE.Object3D;
  private roomColliders: { x: number; z: number; hw: number; hd: number }[] = [];
  private features: InteriorFeature[] = [];
  private exitDoor?: THREE.Group;
  private exitDoorProgress = 0;
  private exitDoorTarget = 0;
  private halfWidth = 9;
  private halfDepth = 7;
  private hearth?: THREE.PointLight;
  private hearthTime = 0;
  private staffTime = 0;
  private staffHead?: THREE.Object3D;
  private staffEyes?: THREE.Object3D;
  private readonly exit = new THREE.Vector3(0, 0, 5.3);

  constructor(private readonly scene: THREE.Scene) {
    this.group.name = 'interior';
    this.group.visible = false;
    scene.add(this.group);
  }

  get current() { return this.active; }
  get exitPosition() { return this.exit; }
  get exitDoorOpen() { return this.exitDoorTarget > 0; }
  get exitDoorReady() { return this.exitDoorProgress >= 0.94; }

  openExitDoor() { this.exitDoorTarget = 1; }

  update(dt: number) {
    this.exitDoorProgress = stepDoorProgress(this.exitDoorProgress, this.exitDoorTarget, dt);
    if (this.exitDoor) this.exitDoor.rotation.y = this.exitDoorProgress * Math.PI * 0.5;
    if (this.staffHead && this.staffEyes) {
      this.staffTime += dt;
      this.staffHead.rotation.x = Math.sin(this.staffTime * 1.7) * 0.018;
      this.staffHead.rotation.y = Math.sin(this.staffTime * 0.9) * 0.09;
      this.staffEyes.scale.y = 0.08 + npcEyeOpenness(this.staffTime, 3.8) * 0.92;
    }
    if (this.hearth) {
      this.hearthTime += dt;
      this.hearth.intensity = 5 + Math.sin(this.hearthTime * 8.4) * 0.65 + Math.sin(this.hearthTime * 13.1) * 0.34;
    }
  }

  nearbyFeature(x: number, z: number, radius = 2.7) {
    let nearest: InteriorFeature | undefined;
    let best = radius * radius;
    for (const feature of this.features) {
      const distance = (x - feature.x) ** 2 + (z - feature.z) ** 2;
      if (distance < best) { best = distance; nearest = feature; }
    }
    return nearest;
  }

  enter(visit: InteriorVisit, player: THREE.Object3D, staff?: THREE.Object3D) {
    this.clearRoom();
    this.active = visit;
    this.exitDoorProgress = 0;
    this.exitDoorTarget = 0;
    this.staffClone = visit.kind === 'house' ? undefined : staff;
    this.halfWidth = visit.kind === 'house' ? (visit.footprint?.width ?? 6) / 2 - 0.14 : 9;
    this.halfDepth = visit.kind === 'house' ? (visit.footprint?.depth ?? 5) / 2 - 0.14 : 7;
    this.exit.z = visit.kind === 'house' ? this.halfDepth - 0.58 : 5.3;
    if (visit.kind === 'house') this.buildHome(visit.buildingId);
    else this.buildRoom(visit);
    if (this.staffClone) this.group.add(this.staffClone);
    this.staffTime = 0;
    this.staffHead = this.staffClone?.getObjectByName('npc-head');
    this.staffEyes = this.staffClone?.getObjectByName('npc-eyes');
    this.group.visible = true;
    player.position.set(this.exit.x, 0, this.exit.z - (visit.kind === 'house' ? 0.85 : 1.8));
    player.rotation.y = Math.PI;
  }

  leave(player: THREE.Object3D) {
    const visit = this.active;
    if (!visit) return undefined;
    this.group.visible = false;
    this.active = undefined;
    this.exitDoor = undefined;
    player.position.copy(visit.returnPosition);
    player.rotation.y = visit.returnRotation;
    this.clearRoom();
    return visit;
  }

  /** Rectangular room boundary and furniture collision, in local coordinates. */
  collide(x: number, z: number, radius: number) {
    if (Math.abs(x) > this.halfWidth - 0.2 - radius || Math.abs(z) > this.halfDepth - 0.2 - radius) return true;
    if (this.active?.kind === 'house') {
      if (!this.exitDoorReady && Math.abs(z - (this.halfDepth - 0.44)) < radius + 0.08 && Math.abs(x) < 0.52 + radius) return true;
    } else if (exitDoorBlocks(x, z, radius, this.exitDoorTarget > 0)) return true;
    for (const collider of this.roomColliders) {
      if (Math.abs(x - collider.x) < collider.hw + radius && Math.abs(z - collider.z) < collider.hd + radius) return true;
    }
    // Keep the doorway clear and use the same broad counter footprint as the visuals.
    const active = this.active;
    if (!active || active.kind === 'house' || Math.abs(x) > 2.0 || z < -2.2 || z > 0.6) return false;
    return true;
  }

  private buildHome(id: string) {
    const w = this.halfWidth, d = this.halfDepth;
    const ceiling = 2.85, frame = 0.16;
    const rustic = !id.startsWith('aldoria');
    const boards = new THREE.MeshStandardMaterial({ color: rustic ? 0xbb9b71 : 0xc7a67e, map: oakPlanks(),
      normalMap: getDetailTexture('wood'), normalScale: new THREE.Vector2(0.27, 0.27), roughness: 0.87 });
    const plaster = new THREE.MeshStandardMaterial({ color: rustic ? 0xb4a18a : 0xd7c7a8, map: surfaceDetail(),
      normalMap: getDetailTexture('stone'), normalScale: new THREE.Vector2(0.13, 0.13), roughness: 0.97 });
    const brick = masonryMaterial(0xb48b6a);
    brick.polygonOffset = false;
    const linen = new THREE.MeshStandardMaterial({ color: 0xc8b797, normalMap: getDetailTexture('fabric'), roughness: 0.96 });
    const cloth = linen.clone();
    cloth.color.setHex(rustic ? 0x706149 : 0x7e4b42);
    finishSurface(boards, 'wood');
    finishSurface(plaster, 'stone');
    finishSurface(linen, 'fabric');
    finishSurface(cloth, 'fabric');
    useWorldDetail(plaster, 'plaster');
    useWorldDetail(brick, 'masonry');
    useWorldDetail(linen, 'linen');
    useWorldDetail(cloth, 'linen');
    const iron = finishSurface(new THREE.MeshStandardMaterial({ color: 0x494340, metalness: 0.48, roughness: 0.64 }), 'metal');
    const glass = finishSurface(new THREE.MeshStandardMaterial({ color: 0xb5cee0, emissive: 0x779caf, emissiveIntensity: 0.24, roughness: 0.31 }), 'water');
    const box = (width: number, height: number, depth: number, x: number, y: number, z: number, material: THREE.Material, parent: THREE.Object3D = this.group) => {
      if (material instanceof THREE.MeshStandardMaterial && !material.aoMap) finishSurface(material, 'wood');
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      if (material === boards || material === brick) applyMasonryUV(mesh.geometry);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const block = (x: number, z: number, hw: number, hd: number) => this.roomColliders.push({ x, z, hw, hd });
    box(w * 2, 0.16, d * 2, 0, -0.08, 0, boards);
    box(w * 2, 0.16, d * 2, 0, ceiling, 0, plaster);
    for (const side of [-1, 1]) {
      box(frame, ceiling, 2 * d, side * w, ceiling / 2, 0, plaster);
      box(w - 0.56, ceiling, frame, side * (w + 0.56) / 2, ceiling / 2, d, plaster);
      box(frame, 0.14, 2 * d, side * (w - 0.13), 0.07, 0, boards);
      box(0.13, ceiling, 0.16, side * (w - 0.16), ceiling / 2, -d + 0.12, boards);
    }
    box(2 * w, ceiling, frame, 0, ceiling / 2, -d, plaster);
    box(1.12, ceiling - 1.99, frame, 0, (ceiling + 1.99) / 2, d, plaster);
    for (const z of [-d * 0.62, 0, d * 0.62]) box(2 * w, 0.17, 0.2, 0, ceiling - 0.11, z, boards);

    const door = new THREE.Group();
    door.position.set(-0.52, 0, d - 0.12);
    box(1.04, 1.99, 0.09, 0.52, 1, 0, boards, door);
    box(0.09, 0.17, 0.09, 0.88, 1.02, -0.071, iron, door);
    for (const y of [0.37, 1.53]) box(0.87, 0.045, 0.03, 0.46, y, -0.052, iron, door);
    this.group.add(door);
    this.exitDoor = door;

    // Light from the glazed rear window and a separate fire in the hearth.
    const windowX = -w * 0.49;
    box(1.12, 1.03, 0.08, windowX, 1.64, -d + 0.1, boards);
    box(0.91, 0.82, 0.035, windowX, 1.64, -d + 0.155, glass);
    box(0.055, 0.87, 0.045, windowX, 1.64, -d + 0.18, boards);
    box(0.96, 0.055, 0.045, windowX, 1.64, -d + 0.18, boards);
    box(1.22, 0.1, 0.20, windowX, 1.15, -d + 0.18, boards);
    const daylight = new THREE.PointLight(0xd1eaff, 4, 6, 2);
    daylight.position.set(windowX, 1.77, -d + 0.46);
    this.group.add(daylight, new THREE.HemisphereLight(0xe5d8c5, 0x4c3b32, 1.28));

    const hearthX = w * 0.49, hearthZ = -d + 0.32;
    box(1.08, 0.15, 0.7, hearthX, 0.075, hearthZ, brick);
    for (const side of [-1, 1]) box(0.22, 0.83, 0.54, hearthX + side * 0.42, 0.56, hearthZ, brick);
    box(1.09, 0.19, 0.6, hearthX, 1.02, hearthZ, brick);
    box(0.66, 1.73, 0.24, hearthX, 1.92, -d + 0.2, brick);
    const embers = finishSurface(new THREE.MeshStandardMaterial({ color: 0xff803a, emissive: 0xff6319, emissiveIntensity: 1.2 }), 'stone');
    for (const offset of [-0.18, 0, 0.19]) box(0.13, 0.08, 0.24, hearthX + offset, 0.19, hearthZ, embers);
    const fire = fireFlame(0.55, 0.59);
    fire.position.set(hearthX, 0.19, hearthZ);
    this.group.add(fire);
    this.hearth = new THREE.PointLight(0xff9b57, 5, 5, 2);
    this.hearth.position.set(hearthX, 0.42, hearthZ + 0.18);
    this.group.add(this.hearth);
    block(hearthX, hearthZ, 0.55, 0.35);

    const bedX = -w + 0.77, bedZ = -d + 1.37;
    box(1.22, 0.26, 2.06, bedX, 0.35, bedZ, boards);
    const bedding = (width: number, height: number, depth: number, radius: number,
      y: number, offset: number, material: THREE.MeshStandardMaterial) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 2, radius), material);
      mesh.position.set(bedX, y, bedZ + offset);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    bedding(1.11, 0.18, 1.98, 0.075, 0.57, 0, linen);
    bedding(0.65, 0.13, 0.39, 0.062, 0.72, -0.69, linen).rotation.y = 0.09;
    bedding(1.14, 0.066, 1.34, 0.029, 0.69, 0.24, cloth);
    bedding(0.075, 0.19, 1.29, 0.033, 0.62, 0.24, cloth).position.x += 0.555;
    box(1.22, 0.66, 0.12, bedX, 0.67, bedZ - 0.99, boards);
    for (const x of [-0.5, 0.5]) for (const z of [-0.86, 0.86]) box(0.1, 0.33, 0.1, bedX + x, 0.17, bedZ + z, boards);
    block(bedX, bedZ, 0.61, 1.03);
    const chestX = w - 0.62, chestZ = -d * 0.1;
    box(0.88, 0.51, 0.51, chestX, 0.27, chestZ, boards);
    box(0.93, 0.09, 0.56, chestX, 0.57, chestZ, boards);
    box(0.12, 0.09, 0.04, chestX, 0.48, chestZ + 0.26, iron);
    block(chestX, chestZ, 0.47, 0.28);
    this.features.push({ id: 'bed', label: 'Dormir en tu cama', x: bedX + 0.62, z: bedZ });
    this.features.push({ id: 'chest', label: 'Abrir el baúl de la vivienda', x: chestX - 0.4, z: chestZ });
    const tableX = w - 0.83, tableZ = d - 0.83;
    box(0.92, 0.08, 0.68, tableX, 0.76, tableZ, boards);
    for (const x of [-0.34, 0.34]) for (const z of [-0.23, 0.23]) box(0.085, 0.72, 0.085, tableX + x, 0.36, tableZ + z, boards);
    box(0.32, 0.065, 0.23, tableX, 0.83, tableZ - 0.03, linen);
    box(0.18, 0.12, 0.17, tableX + 0.25, 0.86, tableZ + 0.06, iron);
    block(tableX, tableZ, 0.46, 0.34);
    box(1.1, 0.02, 1.46, -0.13, 0.012, 0.05, cloth);
  }

  private buildRoom(visit: InteriorVisit) {
    this.features = [];
    this.roomColliders = this.staffClone || visit.kind !== 'house'
      ? [{ x: 0, z: -3.15, hw: 0.38, hd: 0.38 }]
      : [];
    const palette = this.palette(visit.kind);
    const mat = (color: number, roughness = 0.82) => finishSurface(new THREE.MeshStandardMaterial({ color, roughness }), 'wood');
    const floorMat = masonryMaterial(palette.floor), wallMat = masonryMaterial(palette.wall), trimMat = mat(palette.trim);
    for (const material of [floorMat, wallMat]) material.polygonOffset = false;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.24, 14), floorMat);
    applyMasonryUV(floor.geometry);
    floor.position.y = -0.12;
    floor.receiveShadow = true;
    this.group.add(floor);
    const addWall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      applyMasonryUV(wall.geometry);
      wall.position.set(x, y, z); wall.receiveShadow = true; wall.castShadow = true; this.group.add(wall);
    };
    addWall(18, 5.5, 0.3, 0, 2.75, -7);
    addWall(0.3, 5.5, 14, -9, 2.75, 0);
    addWall(0.3, 5.5, 14, 9, 2.75, 0);
    // Front wall leaves a real doorway opening for the return point.
    addWall(6.8, 5.5, 0.3, -5.6, 2.75, 7);
    addWall(6.8, 5.5, 0.3, 5.6, 2.75, 7);
    addWall(4.4, 1.3, 0.3, 0, 4.85, 7);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(18, 0.22, 14), trimMat);
    ceiling.position.y = 5.5; this.group.add(ceiling);
    this.buildExitDoor(trimMat, palette.trim);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4, 1.05, 1.2), trimMat);
    counter.position.set(0, 0.53, -1.1); counter.castShadow = true; counter.receiveShadow = true; this.group.add(counter);
    if (!this.staffClone && visit.kind !== 'house') this.buildClerk(palette.trim);
    const sign = this.makeSign(`${visit.name}\n${this.serviceLabel(visit.kind)}`, palette.trim);
    sign.position.set(0, 2.25, -1.7); this.group.add(sign);
    this.buildFurniture(visit.kind);
    const rug = new THREE.Mesh(new THREE.BoxGeometry(5, 0.035, 3.5), mat(palette.rug));
    rug.position.set(0, 0.015, 2.6); this.group.add(rug);
    const lamp = new THREE.PointLight(palette.light, 34, 20, 2);
    lamp.position.set(0, 4.5, 0); this.group.add(lamp);
    const ambient = new THREE.HemisphereLight(0xffe8c8, 0x33251f, 1.3); this.group.add(ambient);
    for (const x of [-6.3, 6.3]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 0.55), trimMat);
      pillar.position.set(x, 2.2, -5.8); pillar.castShadow = true; this.group.add(pillar);
      const flame = new THREE.PointLight(0xff9a42, 7, 7, 2); flame.position.set(x, 3.5, -5.2); this.group.add(flame);
    }
  }

  private buildExitDoor(frameMaterial: THREE.Material, doorColor: number) {
    for (const x of [-2.08, 2.08]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.4, 0.34), frameMaterial);
      post.position.set(x, 2.2, 6.76); post.castShadow = true; this.group.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.28, 0.34), frameMaterial);
    lintel.position.set(0, 4.44, 6.76); lintel.castShadow = true; this.group.add(lintel);
    const door = new THREE.Group();
    door.position.set(-1.96, 0, 6.72);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(3.88, 4.1, 0.14), new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.76, metalness: 0.06 }));
    leaf.position.set(1.94, 2.05, 0); leaf.castShadow = true; leaf.receiveShadow = true; door.add(leaf);
    finishSurface(leaf.material, 'wood');
    const insetMaterial = finishSurface(new THREE.MeshStandardMaterial({ color: 0x34251e, roughness: 0.88 }), 'wood');
    for (const y of [1.05, 3.05]) {
      const inset = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.45, 0.055), insetMaterial);
      inset.position.set(1.94, y, 0.08); door.add(inset);
    }
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), finishSurface(new THREE.MeshStandardMaterial({ color: 0xd5ad5d, metalness: 0.76, roughness: 0.3 }), 'metal'));
    handle.position.set(3.55, 2.0, 0.13); door.add(handle);
    this.group.add(door);
    this.exitDoor = door;
  }

  private buildFurniture(kind: InteriorKind) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x573a29, roughness: 0.84 });
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x34251e, roughness: 0.92 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb18a4b, metalness: 0.68, roughness: 0.36 });
    const paper = new THREE.MeshStandardMaterial({ color: 0xe1cba0, roughness: 0.96 });
    finishSurface(wood, 'wood');
    finishSurface(darkWood, 'wood');
    finishSurface(brass, 'metal');
    finishSurface(paper, 'fabric');
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, material = wood) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; this.group.add(mesh); return mesh;
    };
    const addCylinder = (radius: number, height: number, x: number, y: number, z: number, material = wood) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 10), material);
      mesh.position.set(x, y, z); mesh.castShadow = true; this.group.add(mesh); return mesh;
    };
    const block = (x: number, z: number, hw: number, hd: number) => this.roomColliders.push({ x, z, hw, hd });

    if (kind === 'guild') {
      this.features.push({ id: 'guild_board', label: 'Consultar el tablón de contratos', x: -5.7, z: -5.0 });
      addBox(4.4, 2.2, 0.22, -5.7, 1.9, -6.72, darkWood);
      for (const x of [-7.0, -5.7, -4.4]) {
        const notice = addBox(0.95, 1.35, 0.08, x, 1.85, -6.57, paper);
        notice.rotation.z = (x + 5.7) * 0.025;
        addBox(0.62, 0.06, 0.035, x, 2.08, -6.51, brass);
        addBox(0.48, 0.045, 0.035, x - 0.04, 1.72, -6.51, wood);
      }
      for (const z of [1.9, 4.1]) {
        addBox(2.6, 0.16, 1.1, -5.7, 0.82, z);
        block(-5.7, z, 1.35, 0.6);
        for (const x of [-6.7, -4.7]) addBox(0.14, 0.8, 0.14, x, 0.4, z);
      }
      for (const x of [-2, 2]) addBox(0.18, 2.0, 0.12, x, 2.2, -6.65, brass);
    } else if (kind === 'smith') {
      this.features.push({ id: 'anvil', label: 'Usar el yunque · Encargar equipo', x: 5.7, z: -3.4 });
      addBox(2.2, 1.6, 1.5, -5.7, 0.8, -4.6, darkWood);
      block(-5.7, -4.6, 1.2, 0.9);
      addBox(1.7, 0.65, 1.15, -5.7, 1.8, -4.6, finishSurface(new THREE.MeshStandardMaterial({ color: 0x3f3333, roughness: 0.56, metalness: 0.3 }), 'metal'));
      addBox(0.6, 0.45, 0.85, -5.7, 2.35, -4.6, brass);
      const fire = fireFlame(0.5, 0.39);
      fire.position.set(-5.7, 2.14, -4.15);
      this.group.add(fire);
      addBox(1.1, 0.58, 0.8, 5.7, 0.52, -4.7, brass);
      block(5.7, -4.7, 0.8, 0.55);
      addBox(1.6, 0.28, 1.0, 5.7, 0.95, -4.7, brass);
      for (const x of [4.7, 5.4, 6.1, 6.8]) {
        const blade = addBox(0.08, 1.65, 0.035, x, 1.75, -6.2, brass);
        blade.rotation.z = (x - 5.7) * 0.06;
        addBox(0.55, 0.08, 0.13, x, 1.0, -6.2, darkWood);
      }
      const glow = new THREE.PointLight(0xff6929, 11, 8, 2); glow.position.set(-5.7, 2.4, -3.9); this.group.add(glow);
    } else if (kind === 'shop' || kind === 'alchemy') {
      const shelfMaterial = kind === 'alchemy' ? brass : wood;
      for (const x of [-7.35, 7.35]) {
        addBox(1.5, 3.6, 0.5, x, 1.8, -4.8, darkWood);
        block(x, -4.8, 0.85, 0.4);
        for (const y of [0.65, 1.65, 2.65]) {
          addBox(1.7, 0.13, 0.68, x, y, -4.45, shelfMaterial);
          for (let i = -1; i <= 1; i++) {
            if (kind === 'alchemy') {
              const jar = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), finishSurface(new THREE.MeshStandardMaterial({ color: [0x49a778, 0x5794d1, 0xb04b78][(i + 1) % 3], roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.86 }), 'water'));
              jar.position.set(x + i * 0.42, y + 0.34, -4.38); this.group.add(jar);
              addCylinder(0.12, 0.16, x + i * 0.42, y + 0.56, -4.38, brass);
            } else addBox(0.48, 0.54, 0.42, x + i * 0.43, y + 0.33, -4.38, i === 0 ? brass : wood);
          }
        }
      }
    } else if (kind === 'inn') {
      this.features.push({ id: 'bed', label: 'Alquilar habitación y dormir', x: 5.5, z: -3.6 });
      addBox(3.0, 0.48, 3.3, 5.5, 0.5, -3.6, darkWood);
      addBox(2.7, 0.2, 2.8, 5.5, 0.84, -3.6, paper);
      block(5.5, -3.6, 1.65, 1.8);
      for (const x of [-5, 5]) for (const z of [1.5, 4.2]) {
        addBox(2.1, 0.16, 1.5, x, 0.95, z);
        block(x, z, 1.15, 0.82);
        addCylinder(0.09, 0.9, x - 0.75, 0.45, z - 0.45);
        addCylinder(0.09, 0.9, x + 0.75, 0.45, z - 0.45);
        addCylinder(0.09, 0.9, x - 0.75, 0.45, z + 0.45);
        addCylinder(0.09, 0.9, x + 0.75, 0.45, z + 0.45);
        addCylinder(0.27, 0.52, x - 0.9, 0.28, z + 1.05);
        addCylinder(0.27, 0.52, x + 0.9, 0.28, z + 1.05);
      }
    } else if (kind === 'castle') {
      addBox(4.6, 0.45, 2.0, 0, 0.25, -4.6, brass);
      addBox(2.5, 0.5, 1.4, 0, 0.72, -4.8, darkWood);
      block(0, -4.8, 1.35, 0.8);
      addBox(1.7, 1.8, 0.45, 0, 1.85, -5.35, darkWood);
      addBox(2.5, 0.24, 0.28, 0, 2.45, -5.28, brass);
      for (const x of [-0.8, 0.8]) addBox(0.25, 1.2, 0.25, x, 1.45, -4.5, brass);
    } else if (kind === 'temple' || kind === 'chapel') {
      this.features.push({ id: 'altar', label: 'Rezar ante el altar', x: 0, z: -3.0 });
      addBox(2.6, 0.36, 1.6, 0, 0.35, -4.9, brass);
      block(0, -4.9, 1.4, 0.9);
      addBox(1.7, 0.65, 0.55, 0, 0.83, -5.25, paper);
      for (const x of [-2.6, 2.6]) {
        addBox(0.18, 1.65, 0.18, x, 0.85, -5.0, brass);
        const flame = new THREE.PointLight(0xffcf78, 3.5, 5, 2); flame.position.set(x, 1.8, -4.7); this.group.add(flame);
      }
    } else if (kind === 'barn') {
      for (const x of [-6.3, 0, 6.3]) {
        addBox(0.18, 1.25, 0.18, x, 0.62, -3.6, darkWood);
        addBox(5.8, 0.16, 0.18, x / 2, 1.05, -3.6, wood);
        block(x / 2, -3.6, 2.9, 0.2);
        if (x !== 0) {
          const side = Math.sign(x);
          addBox(0.18, 1.25, 0.18, x, 0.62, 3.8, darkWood);
          addBox(3.7, 0.16, 0.18, side * 4.45, 1.05, 3.8, wood);
          block(side * 4.45, 3.8, 1.85, 0.2);
        }
      }
      for (const [x, z] of [[-6.7, -5.2], [-5.5, -5.2], [-6.7, -4.0], [-5.5, -4.0]] as const) {
        const hay = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.72, 0.8), finishSurface(new THREE.MeshStandardMaterial({ color: 0xb99a4c, roughness: 1 }), 'fabric'));
        hay.position.set(x, 0.36, z); hay.rotation.y = (x + z) * 0.03; hay.castShadow = true; this.group.add(hay);
        block(x, z, 0.48, 0.42);
      }
    } else if (kind === 'training') {
      this.features.push({ id: 'training', label: 'Practicar en el campo de entrenamiento', x: 5.8, z: -3.5 });
      for (const x of [-6.4, 0, 6.4]) {
        addBox(0.32, 2.1, 0.32, x, 1.05, -4.6, darkWood);
        addBox(0.85, 0.36, 0.72, x, 2.25, -4.6, brass);
        addBox(0.22, 1.0, 0.22, x - 0.8, 0.5, -4.6, wood);
        addBox(0.22, 1.0, 0.22, x + 0.8, 0.5, -4.6, wood);
        block(x, -4.6, 0.65, 0.45);
      }
      for (const x of [-6.7, 6.7]) {
        addBox(1.1, 2.8, 0.45, x, 1.4, 2.6, darkWood);
        for (const y of [0.6, 1.5, 2.4]) addBox(1.2, 0.1, 0.55, x, y, 2.6, brass);
        block(x, 2.6, 0.7, 0.4);
      }
    } else if (kind === 'warehouse') {
      for (const x of [-6.4, 6.4]) {
        for (const z of [-4.8, -1.2, 2.4]) {
          addBox(2.1, 1.45, 2.2, x, 0.74, z, darkWood);
          addBox(1.9, 0.1, 2.0, x, 1.52, z, brass);
          block(x, z, 1.08, 1.12);
          for (const y of [0.35, 0.72, 1.08]) addBox(2.0, 0.06, 2.05, x, y, z, wood);
        }
      }
    } else {
      // A lived-in home has a bed, foot chest and table, all sized to the avatar.
      this.features.push({ id: 'bed', label: 'Dormir en tu cama', x: -5.3, z: -0.8 });
      this.features.push({ id: 'chest', label: 'Abrir el baúl de la vivienda', x: 5.5, z: -3.7 });
      addBox(3.1, 0.52, 4.0, -5.3, 0.52, -3.8, darkWood);
      block(-5.3, -3.8, 1.7, 2.1);
      addBox(2.8, 0.24, 3.4, -5.3, 0.91, -3.8, paper);
      addBox(2.6, 0.55, 1.5, -5.3, 0.3, -1.1, wood);
      addBox(1.8, 0.85, 1.2, 5.5, 0.43, -3.7, wood);
      block(5.5, -3.7, 1.0, 0.72);
      addBox(2.4, 0.15, 1.6, 5.5, 1.0, 1.0, darkWood);
      for (const x of [4.6, 6.4]) addBox(0.12, 0.8, 0.12, x, 0.4, 0.5);
    }
  }

  private buildClerk(outfit: number) {
    const person = new THREE.Group(); person.position.set(0, 0, -3.15);
    const material = (color: number, roughness = 0.78) => finishSurface(new THREE.MeshStandardMaterial({ color, roughness }), 'wood');
    const skin = material(0xe7b895), hair = material(0x493348), clothes = material(outfit), eye = material(0x398fbb, 0.35);
    const add = (geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geometry, mat); mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.castShadow = true; person.add(mesh);
    };
    add(new THREE.CylinderGeometry(0.2, 0.27, 0.9, 10), clothes, 0, 1.05, 0);
    add(new THREE.SphereGeometry(0.24, 12, 10), skin, 0, 1.72, 0);
    add(new THREE.SphereGeometry(0.25, 12, 10), hair, 0, 1.84, -0.035, 1.05, 0.75, 1.05);
    for (const side of [-1, 1]) add(new THREE.SphereGeometry(0.035, 8, 8), eye, side * 0.085, 1.73, 0.21);
    add(new THREE.CylinderGeometry(0.07, 0.09, 0.55, 8), skin, -0.31, 1.12, 0.01, 1, 1, 0.9);
    add(new THREE.CylinderGeometry(0.07, 0.09, 0.55, 8), skin, 0.31, 1.12, 0.01, 1, 1, 0.9);
    this.group.add(person);
  }

  private makeSign(text: string, color: number) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#241811'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`; ctx.lineWidth = 8; ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = '#fff0d3'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text.replace('\n', ' · ').slice(0, 32), 256, 64);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = finishSurface(new THREE.MeshStandardMaterial({
      map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.84,
    }), 'wood');
    material.addEventListener('dispose', () => texture.dispose());
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), material);
    sign.rotation.y = Math.PI; return sign;
  }

  private palette(kind: InteriorKind) {
    const options: Record<InteriorKind, { floor: number; wall: number; trim: number; rug: number; light: number }> = {
      castle: { floor: 0x55515a, wall: 0x857b74, trim: 0xc7a76a, rug: 0x6b2031, light: 0xffdfac },
      shop: { floor: 0x73543a, wall: 0xb69b73, trim: 0x684127, rug: 0x7a3429, light: 0xffd69a },
      smith: { floor: 0x51453e, wall: 0x76675e, trim: 0x59413a, rug: 0x422f2c, light: 0xff8b42 },
      guild: { floor: 0x664936, wall: 0x9c805e, trim: 0x8f5429, rug: 0x744126, light: 0xffd18b },
      inn: { floor: 0x765136, wall: 0xa58b69, trim: 0x5b3827, rug: 0x6d3431, light: 0xffcb80 },
      temple: { floor: 0xaaa18b, wall: 0xd1c8ad, trim: 0xc19b55, rug: 0x725b8b, light: 0xffe9bd },
      chapel: { floor: 0xaaa18b, wall: 0xc7c0af, trim: 0x9a7845, rug: 0x645381, light: 0xffe1ad },
      barn: { floor: 0x705138, wall: 0x92714b, trim: 0x67462d, rug: 0x8c7449, light: 0xffc477 },
      warehouse: { floor: 0x66503c, wall: 0x847157, trim: 0x493a2d, rug: 0x75634a, light: 0xffcc86 },
      training: { floor: 0x66503c, wall: 0x806c50, trim: 0x795b35, rug: 0x554637, light: 0xffd397 },
      alchemy: { floor: 0x514b3d, wall: 0x8b8b69, trim: 0x58704f, rug: 0x354a3d, light: 0xb8ff9c },
      house: { floor: 0x77553c, wall: 0xb69a73, trim: 0x67432d, rug: 0x714843, light: 0xffd294 },
    };
    return options[kind];
  }

  private serviceLabel(kind: InteriorKind) {
    return ({ castle: 'SALÓN REAL', shop: 'MERCANCÍAS', smith: 'FORJA Y ENCARGOS', guild: 'GREMIO DE AVENTUREROS', inn: 'POSADA', temple: 'SANTUARIO', chapel: 'CAPILLA', barn: 'ESTABLO', warehouse: 'ALMACÉN', alchemy: 'ALQUIMIA', training: 'CAMPO DE ENTRENAMIENTO', house: 'HOGAR' } as const)[kind];
  }

  private clearRoom() {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      if (child === this.staffClone) continue;
      child.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) { if (material instanceof THREE.MeshBasicMaterial && material.map) material.map.dispose(); material.dispose(); }
        }
      });
    }
    this.staffClone = undefined;
    this.staffHead = this.staffEyes = undefined;
    this.hearth = undefined;
    this.hearthTime = 0;
    this.roomColliders = [];
    this.features = [];
  }
}
