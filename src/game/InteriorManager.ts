import * as THREE from 'three';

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
    this.staffClone = staff;
    this.buildRoom(visit);
    if (staff) this.group.add(staff);
    this.group.visible = true;
    player.position.set(this.exit.x, 0, this.exit.z - 1.8);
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
    if (Math.abs(x) > 8.7 - radius || Math.abs(z) > 6.7 - radius) return true;
    if (exitDoorBlocks(x, z, radius, this.exitDoorTarget > 0)) return true;
    for (const collider of this.roomColliders) {
      if (Math.abs(x - collider.x) < collider.hw + radius && Math.abs(z - collider.z) < collider.hd + radius) return true;
    }
    // Keep the doorway clear and use the same broad counter footprint as the visuals.
    const active = this.active;
    if (!active || Math.abs(x) > 2.0 || z < -2.2 || z > 0.6) return false;
    return true;
  }

  private buildRoom(visit: InteriorVisit) {
    this.features = [];
    this.roomColliders = this.staffClone || visit.kind !== 'house'
      ? [{ x: 0, z: -3.15, hw: 0.38, hd: 0.38 }]
      : [];
    const palette = this.palette(visit.kind);
    const mat = (color: number, roughness = 0.82) => new THREE.MeshStandardMaterial({ color, roughness });
    const floorMat = mat(palette.floor), wallMat = mat(palette.wall), trimMat = mat(palette.trim);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(18, 0.24, 14), floorMat);
    floor.position.y = -0.12;
    floor.receiveShadow = true;
    this.group.add(floor);
    const addWall = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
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
    const insetMaterial = new THREE.MeshStandardMaterial({ color: 0x34251e, roughness: 0.88 });
    for (const y of [1.05, 3.05]) {
      const inset = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.45, 0.055), insetMaterial);
      inset.position.set(1.94, y, 0.08); door.add(inset);
    }
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd5ad5d, metalness: 0.76, roughness: 0.3 }));
    handle.position.set(3.55, 2.0, 0.13); door.add(handle);
    this.group.add(door);
    this.exitDoor = door;
  }

  private buildFurniture(kind: InteriorKind) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x573a29, roughness: 0.84 });
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x34251e, roughness: 0.92 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb18a4b, metalness: 0.68, roughness: 0.36 });
    const paper = new THREE.MeshStandardMaterial({ color: 0xe1cba0, roughness: 0.96 });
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
      addBox(1.7, 0.65, 1.15, -5.7, 1.8, -4.6, new THREE.MeshStandardMaterial({ color: 0x3f3333, roughness: 0.56, metalness: 0.3 }));
      addBox(0.6, 0.45, 0.85, -5.7, 2.35, -4.6, brass);
      const fire = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff6929 }));
      fire.position.set(-5.7, 2.3, -4.6); this.group.add(fire);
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
              const jar = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), new THREE.MeshStandardMaterial({ color: [0x49a778, 0x5794d1, 0xb04b78][(i + 1) % 3], roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.86 }));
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
        const hay = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.72, 0.8), new THREE.MeshStandardMaterial({ color: 0xb99a4c, roughness: 1 }));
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
    const material = (color: number, roughness = 0.78) => new THREE.MeshStandardMaterial({ color, roughness });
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
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: texture }));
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
    this.roomColliders = [];
    this.features = [];
  }
}
