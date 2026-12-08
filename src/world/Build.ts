import { finishSurface } from '../render/TextureGen';
import { skyWeather } from '../render/SkyReflections';
import { DoorPanel } from './DoorPanel';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, surfaceDetail, getDetailTexture } from '../render/Materials';
import { mulberry32, hash } from '../core/MathUtils';

export type Part = { geo: THREE.BufferGeometry; color: number };

function prep(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  geo.deleteAttribute('uv2');
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  }
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!geo.attributes.normal) geo.computeVertexNormals();
  return geo;
}

export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  for (const p of parts) {
    if (!p.geo.attributes.position) continue;
    geos.push(prep(p.geo, p.color));
  }
  if (!geos.length) return new THREE.BufferGeometry();
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged || new THREE.BufferGeometry();
}

export function transform(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  geo.applyMatrix4(m);
  return geo;
}

export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0, color = 0xffffff): Part {
  return { geo: transform(new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry, 0), color };
}
export function cyl(rt: number, rb: number, h: number, seg: number, x = 0, y = 0, z = 0, color = 0xffffff, ry = 0): Part {
  return { geo: transform(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, 0, ry, 0), color };
}
export function cone(r: number, h: number, seg: number, x = 0, y = 0, z = 0, color = 0xffffff): Part {
  return { geo: transform(new THREE.ConeGeometry(r, h, seg), x, y, z), color };
}
export function sph(r: number, x = 0, y = 0, z = 0, color = 0xffffff, seg = 8): Part {
  return { geo: transform(new THREE.IcosahedronGeometry(r, seg > 8 ? 2 : 1), x, y, z), color };
}

export function mergedMesh(parts: Part[], mat?: THREE.Material): THREE.Mesh {
  const geo = mergeParts(parts);
  const m = mat || new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: false, map: surfaceDetail(), normalMap: getDetailTexture('terrain'),
    normalScale: new THREE.Vector2(0.12, 0.12), roughness: 0.88, metalness: 0.025,
  });
  const mesh = new THREE.Mesh(geo, m instanceof THREE.MeshStandardMaterial ? finishSurface(m, 'terrain') : m);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

function surfaceMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: false, map: surfaceDetail(), normalMap: getDetailTexture('terrain'),
    normalScale: new THREE.Vector2(0.12, 0.12), roughness: 0.88, metalness: 0.025,
  });
}

let sharedDoorSurface: THREE.MeshStandardMaterial | undefined;
function doorSurface() {
  return sharedDoorSurface ??= new THREE.MeshStandardMaterial({
    vertexColors: true, map: surfaceDetail(), normalMap: getDetailTexture('wood'),
    normalScale: new THREE.Vector2(0.32, 0.32), roughness: 0.86,
  });
}

/** Procedural, traversable-looking landmark used for every overworld dungeon. */
export function dungeonEntrance(id: string, name: string, biome: string): THREE.Group {
  const lower = `${id} ${name} ${biome}`.toLowerCase();
  const icy = /ice|hielo|snow|escarcha|congelad/.test(lower);
  const cursed = /demon|abismo|maldito|sombra|oscuro|dark/.test(lower);
  const desert = /desierto|faraon|arena|coliseo/.test(lower);
  const forest = /raices|bosque|forest|templo/.test(lower);
  const stone = icy ? 0x93aabc : cursed ? 0x30283a : desert ? 0xa98254 : forest ? 0x625b45 : 0x77736b;
  const trim = icy ? 0xc5ecf5 : cursed ? 0x7b405f : desert ? 0xd1b77b : forest ? 0x9a7547 : 0xb4a078;
  const glow = icy ? 0x77dfff : cursed ? 0xd33b75 : desert ? 0xffbe56 : forest ? 0x7ce286 : 0x86cfff;
  const parts: Part[] = [];

  // Worn approach, broad threshold and shallow stair, aligned so the opening faces +Z.
  parts.push(box(8.2, 0.34, 7.4, 0, 0.17, -0.9, 0, stone));
  for (let i = 0; i < 4; i++) {
    const depth = 0.85;
    parts.push(box(4.7 + i * 0.45, 0.18, depth, 0, 0.09 + i * 0.16, 2.45 - i * 0.72, 0, i % 2 ? trim : stone));
  }

  // Side buttresses and a heavy lintel leave a clear human-sized doorway.
  for (const side of [-1, 1]) {
    const x = side * 2.25;
    parts.push(box(0.8, 4.7, 1.0, x, 2.35, -0.85, 0, stone));
    parts.push(box(1.08, 0.32, 1.2, x, 4.12, -0.85, 0, trim));
    parts.push(box(0.9, 0.42, 1.15, x, 0.32, -0.85, 0, trim));
    for (let band = 0; band < 3; band++) {
      parts.push(box(0.88, 0.08, 1.04, x, 1.15 + band * 0.9, -0.85, 0, trim));
    }
    // Broken shoulder walls ground the monument into its surroundings.
    parts.push(box(1.65, 1.35, 1.0, side * 3.1, 0.68, -1.0, side * 0.06, stone));
  }
  parts.push(box(4.8, 0.72, 1.18, 0, 4.55, -0.85, 0, stone));
  parts.push(box(5.1, 0.2, 1.35, 0, 4.98, -0.85, 0, trim));

  // Regional marks: ice spires, roots, sandstone teeth or demonic obelisks.
  if (icy || cursed || forest || desert) {
    const points = icy ? 7 : 5;
    for (let i = 0; i < points; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (2.9 + (i % 3) * 0.55);
      const height = (icy ? 2.4 : 1.6) + (i % 3) * 0.65;
      parts.push(cone(icy ? 0.32 : 0.42, height, icy ? 5 : 4, x, height / 2, -0.6 - (i % 2) * 0.55, i % 2 ? trim : stone));
    }
  }
  // Carved runes and a low-poly halo read clearly at mobile viewing distance.
  for (let i = 0; i < 5; i++) {
    parts.push(box(0.11, 0.42 + (i % 2) * 0.18, 0.08, -0.72 + i * 0.36, 3.65 + (i % 2) * 0.16, -0.22, 0, glow));
  }
  parts.push({ geo: transform(new THREE.TorusGeometry(1.55, 0.14, 5, 16, Math.PI), 0, 2.9, -0.76), color: trim });

  const group = new THREE.Group();
  const stonework = mergedMesh(parts, new THREE.MeshStandardMaterial({
    vertexColors: true, map: surfaceDetail(), roughness: 0.88, metalness: icy || cursed ? 0.12 : 0.02,
  }));
  stonework.castShadow = true;
  stonework.receiveShadow = true;
  group.add(stonework);

  const portal = new THREE.Mesh(
    new THREE.PlaneGeometry(2.45, 3.35),
    finishSurface(new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 0.75, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }), 'fabric'),
  );
  portal.position.set(0, 2.0, -0.7);
  portal.name = `dungeon-gate:${id}`;
  portal.renderOrder = 1;
  group.add(portal);
  return group;
}

function glowMaterial(color: number): THREE.MeshStandardMaterial {
  return finishSurface(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.87, roughness: 0.36 }), 'metal');
}

function gableGeometry(w: number, h: number, depth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

// ---------------------------------------------------------------- vegetation
function branch(from: THREE.Vector3, to: THREE.Vector3, radius: number, color: number): Part {
  const axis = new THREE.Vector3().subVectors(to, from);
  const geo = new THREE.CylinderGeometry(radius * 0.58, radius, axis.length(), 5);
  const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), rotation, new THREE.Vector3(1, 1, 1)));
  return { geo, color };
}

/** Near-field tree silhouette. Far sectors keep the compact low-detail form. */
export function pineTree(h: number, tint: number, trunk = 0x5a4030, detailed = false, rng: () => number = mulberry32(hash(`pine_${h}_${tint}`))): Part[] {
  const p: Part[] = [];
  const darkTint = new THREE.Color(tint).multiplyScalar(0.84).getHex();
  const lightTint = new THREE.Color(tint).lerp(new THREE.Color(0xc8ef98), 0.14).getHex();
  p.push(cyl(0.08 + h * 0.012, 0.16 + h * 0.025, h * 0.42, 6, 0, h * 0.21, 0, trunk));
  p[0].geo.userData.solidFootprint = true;
  if (detailed) {
    for (let level = 0; level < 4; level++) {
      const y = h * (0.27 + level * 0.14);
      const length = h * (0.18 - level * 0.022);
      for (let arm = 0; arm < 5; arm++) {
        const a = arm * Math.PI * 0.4 + level * 0.63 + rng() * 0.18;
        const start = new THREE.Vector3(Math.cos(a) * 0.08, y, Math.sin(a) * 0.08);
        const end = new THREE.Vector3(Math.cos(a) * length, y - h * 0.035, Math.sin(a) * length);
        p.push(branch(start, end, Math.max(0.035, h * 0.012), trunk));
        p.push(cone(h * (0.12 - level * 0.012), h * 0.17, 6, end.x, end.y + h * 0.035, end.z, level % 2 ? tint : darkTint));
      }
    }
  }
  // Raíces visibles en la base
  for (let r = 0; r < 3; r++) {
    const a = (r / 3) * Math.PI * 2 + 0.4;
    p.push(box(0.24, 0.16, 0.48, Math.cos(a) * 0.24, 0.08, Math.sin(a) * 0.24, -a, trunk));
  }
  const layers = 4;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const col = i === 0 ? darkTint : i === layers - 1 ? lightTint : tint;
    p.push(cone(h * (0.44 - t * 0.22), h * (0.36 - t * 0.08), 8, 0, h * (0.36 + t * 0.46), 0, col));
  }
  return p;
}
export function broadTree(h: number, tint: number, trunk = 0x6a4a34, detailed = false, rng: () => number = mulberry32(hash(`broad_${h}_${tint}`))): Part[] {
  const p: Part[] = [];
  const shade = new THREE.Color(tint).multiplyScalar(0.85).getHex();
  const highlight = new THREE.Color(tint).lerp(new THREE.Color(0xfff0a8), 0.16).getHex();
  p.push(cyl(0.14, 0.28, h * 0.54, 7, 0, h * 0.27, 0, trunk));
  p[0].geo.userData.solidFootprint = true;
  if (detailed) {
    for (let arm = 0; arm < 6; arm++) {
      const a = arm * Math.PI / 3 + rng() * 0.16;
      const start = new THREE.Vector3(0, h * 0.43, 0);
      const end = new THREE.Vector3(Math.cos(a) * h * 0.3, h * (0.65 + rng() * 0.08), Math.sin(a) * h * 0.3);
      p.push(branch(start, end, h * 0.035, trunk));
    }
  }
  for (let r = 0; r < 3; r++) {
    const a = (r / 3) * Math.PI * 2;
    p.push(box(0.22, 0.18, 0.52, Math.cos(a) * 0.26, 0.09, Math.sin(a) * 0.26, -a, trunk));
  }
  p.push(sph(h * 0.35, 0, h * 0.74, 0, highlight, 8));
  p.push(sph(h * 0.27, h * 0.23, h * 0.61, 0.12, tint, 8));
  p.push(sph(h * 0.25, -h * 0.22, h * 0.65, -0.1, tint, 8));
  p.push(sph(h * 0.22, 0.05, h * 0.58, -h * 0.22, shade, 8));
  p.push(sph(h * 0.2, -0.08, h * 0.6, h * 0.21, shade, 8));
  if (detailed) {
    for (let leaf = 0; leaf < 7; leaf++) {
      const a = rng() * Math.PI * 2;
      const radius = h * (0.16 + rng() * 0.17);
      const color = leaf % 3 === 0 ? highlight : leaf % 3 === 1 ? shade : tint;
      p.push(sph(h * (0.11 + rng() * 0.045), Math.cos(a) * radius, h * (0.65 + rng() * 0.2), Math.sin(a) * radius, color, 6));
    }
  }
  return p;
}
export function deadTree(h: number, tint: number): Part[] {
  const p: Part[] = [];
  p.push(cyl(0.06, 0.18, h * 0.7, 5, 0, h * 0.35, 0, tint));
  p[0].geo.userData.solidFootprint = true;
  p.push(cyl(0.03, 0.07, h * 0.35, 4, h * 0.12, h * 0.65, 0, tint, 0.6));
  p.push(cyl(0.03, 0.07, h * 0.3, 4, -h * 0.1, h * 0.6, 0.05, tint, -0.8));
  return p;
}
export function cactus(h: number, tint: number): Part[] {
  const p: Part[] = [];
  p.push(cyl(0.28, 0.34, h, 7, 0, h / 2, 0, tint));
  p[0].geo.userData.solidFootprint = true;
  p.push(cyl(0.16, 0.18, h * 0.42, 6, 0.34, h * 0.55, 0, tint, 0));
  const arm: Part = { geo: transform(new THREE.CylinderGeometry(0.16, 0.18, h * 0.3, 6), 0.34, h * 0.62, 0, 0, 0, Math.PI / 2), color: 0x6a8a4a };
  p.push(arm);
  return p;
}
export function rock(size: number, tint: number, rng: () => number = mulberry32(hash(`rock_${size}_${tint}`))): Part[] {
  const g = new THREE.IcosahedronGeometry(size, 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  // Use directional noise so neighbouring triangles share the same surface.
  const seed = rng() * Math.PI * 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / size, y = pos.getY(i) / size, z = pos.getZ(i) / size;
    const bedding = Math.sin((y + x * 0.24 - z * 0.18) * 14 + seed) * 0.037;
    const erosion = Math.sin(x * 4.8 + z * 2.3 + seed) * Math.cos(y * 5.6 + z * 4.4) * 0.12;
    const f = 0.87 + bedding + erosion;
    const fracture = Math.min(y * f * 0.68, 0.42 + x * 0.19 - z * 0.13);
    pos.setXYZ(i, x * size * f * 1.08, Math.max(-size * 0.43, fracture), z * size * f);
  }
  g.computeVertexNormals();
  const part: Part = { geo: transform(g, 0, size * 0.35, 0), color: tint };
  part.geo.userData.solidFootprint = true;
  return [part];
}
export function grassTuft(tint: number, rng: () => number = mulberry32(hash(`grass_${tint}`))): Part[] {
  const p: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.ConeGeometry(0.06, 0.5 + rng() * 0.3, 3);
    p.push({ geo: transform(g, (rng() - 0.5) * 0.3, 0.25, (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.4, 0, (rng() - 0.5) * 0.4), color: tint });
  }
  return p;
}
export function flower(tint: number, stem = 0x4a7a3a): Part[] {
  const parts: Part[] = [
    { geo: transform(new THREE.CylinderGeometry(0.011, 0.019, 0.36, 5), 0, 0.18, 0), color: stem },
    { geo: transform(new THREE.IcosahedronGeometry(0.037, 0).scale(1, 0.55, 1), 0, 0.379, 0), color: 0xd9aa4e },
  ];
  for (let petal = 0; petal < 5; petal++) {
    const angle = petal * Math.PI * 0.4;
    const shape = new THREE.IcosahedronGeometry(1, 0).scale(0.056, 0.011, 0.034);
    parts.push({ geo: transform(shape, Math.cos(angle) * 0.058, 0.365, Math.sin(angle) * 0.058,
      0, -angle, 0.24), color: tint });
  }
  for (const side of [-1, 1]) {
    const leaf = new THREE.IcosahedronGeometry(1, 0).scale(0.077, 0.009, 0.026);
    parts.push({ geo: transform(leaf, side * 0.055, side === 1 ? 0.22 : 0.14, 0,
      0, 0.37, side * 0.37), color: stem });
  }
  return parts;
}
export function mushroom(tint: number): Part[] {
  return [
    { geo: transform(new THREE.CylinderGeometry(0.04, 0.05, 0.22, 5), 0, 0.11, 0), color: 0xe8dcc0 },
    { geo: transform(new THREE.SphereGeometry(0.16, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.22, 0), color: tint },
  ];
}

// ---------------------------------------------------------------- structures
export interface Built {
  group: THREE.Group;
  colliders: { x: number; z: number; hw: number; hd: number }[];
  door?: THREE.Object3D;
}

/**
 * Casa medieval de tejado a dos aguas. La estructura, el cristal cálido y la
 * puerta son tres mallas como máximo; los detalles se fusionan por material.
 */
export function house(w: number, d: number, h: number, wall: number, roof: number, opts: { doorSide?: 1 | -1 | 2 | -2; lit?: boolean; windows?: boolean } = {}): Built {
  const parts: Part[] = [];
  const glowParts: Part[] = [];
  const colliders: { x: number; z: number; hw: number; hd: number }[] = [];

  const roofIsElf = roof === 0x3d7a6a || roof === 0x3f8d67;
  const roofIsDwarf = roof === 0x343b42;
  const roofIsDemon = roof === 0x6a2a3a || roof === 0x671e2d;
  const roofIsSnow = roof === 0x5a6a7a || roof === 0x334554;
  const beam = roofIsElf ? 0xc4a36f : roofIsDwarf ? 0x352c27 : roofIsDemon ? 0x241b25 : roofIsSnow ? 0x5a463c : 0x513827;
  const foundation = roofIsElf ? 0x87958a : roofIsDwarf ? 0x41444a : roofIsDemon ? 0x28212d : roofIsSnow ? 0x809ba7 : 0x817a70;
  const metal = roofIsDwarf ? 0x9ca8ad : 0x66513a;

  // Zócalo de piedra y cuerpo de yeso.
  parts.push(box(w + 0.36, 0.48, d + 0.36, 0, 0.24, 0, 0, foundation));

  const ds = opts.doorSide ?? 2;
  const doorRot = ds === 2 ? 0 : ds === -2 ? Math.PI : ds === 1 ? Math.PI / 2 : -Math.PI / 2;
  const doorNx = Math.sin(doorRot), doorNz = Math.cos(doorRot);
  const doorCx = ds === 1 ? w / 2 : ds === -1 ? -w / 2 : 0;
  const doorCz = ds === 2 ? d / 2 : ds === -2 ? -d / 2 : 0;
  const doorW = 1.22, doorH = Math.min(2.35, Math.max(1.65, h * 0.58));

  type Facade = { rot: number; cx: number; cz: number; width: number };
  const facades: Facade[] = [
    { rot: 0, cx: 0, cz: d / 2, width: w },
    { rot: Math.PI, cx: 0, cz: -d / 2, width: w },
    { rot: Math.PI / 2, cx: w / 2, cz: 0, width: d },
    { rot: -Math.PI / 2, cx: -w / 2, cz: 0, width: d },
  ];
  const facadeBox = (target: Part[], fw: number, fh: number, fd: number, offset: number, y: number, out: number, color: number, f: Facade) => {
    const tx = Math.cos(f.rot), tz = -Math.sin(f.rot);
    const nx = Math.sin(f.rot), nz = Math.cos(f.rot);
    target.push(box(fw, fh, fd, f.cx + tx * offset + nx * out, y, f.cz + tz * offset + nz * out, f.rot, color));
  };

  // Receso de entrada: el vano queda visible cuando gira la hoja.
  const doorDepth = 0.38;
  const facadeWidth = Math.abs(ds) === 2 ? w : d;
  const sideWidth = (facadeWidth - doorW) / 2;
  const facade = { rot: doorRot, cx: doorCx, cz: doorCz, width: facadeWidth };
  parts.push(box(w - Math.abs(doorNx) * doorDepth, h, d - Math.abs(doorNz) * doorDepth,
    -doorNx * doorDepth / 2, h / 2, -doorNz * doorDepth / 2, 0, wall));
  for (const side of [-1, 1]) {
    facadeBox(parts, sideWidth, h, doorDepth, side * (doorW + sideWidth) / 2, h / 2, -doorDepth / 2, wall, facade);
  }
  facadeBox(parts, doorW, h - doorH, doorDepth, 0, (h + doorH) / 2, -doorDepth / 2, wall, facade);
  facadeBox(parts, doorW, doorH, 0.03, 0, doorH / 2, -doorDepth + 0.025, 0x272019, facade);

  // Entramado visible: postes, travesaños, beltines y vetas verticales.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(box(0.2, h, 0.2, sx * (w / 2 - 0.1), h / 2, sz * (d / 2 - 0.1), 0, beam));
  }
  for (const f of facades) {
    for (const y of [0.5, h * 0.52, h - 0.16]) {
      if (f.rot === doorRot && y - 0.08 < doorH) {
        for (const side of [-1, 1]) facadeBox(parts, sideWidth, 0.16, 0.18, side * (doorW + sideWidth) / 2, y, 0.035, beam, f);
      } else facadeBox(parts, f.width, 0.16, 0.18, 0, y, 0.035, beam, f);
    }
    const count = Math.max(2, Math.floor(f.width / 1.45));
    for (let i = 1; i < count; i++) {
      const offset = -f.width / 2 + (i * f.width) / count;
      const isDoorFacade = f.rot === doorRot && Math.abs(offset) < doorW * 0.65;
      if (!isDoorFacade) facadeBox(parts, 0.16, h - 0.28, 0.18, offset, h / 2, 0.035, beam, f);
    }
  }

  // Ventanas de cristal cálido con marco de madera. Todas comparten una malla emisiva.
  if (opts.windows !== false) {
    for (const f of facades) {
      const winW = THREE.MathUtils.clamp(f.width * 0.16, 0.72, 1.18);
      const winH = Math.min(1.35, h * 0.3);
      for (const offset of [-f.width * 0.27, f.width * 0.27]) {
        const y = h * 0.59;
        facadeBox(parts, winW + 0.2, 0.11, 0.2, offset, y + winH / 2, 0.06, beam, f);
        facadeBox(parts, winW + 0.2, 0.11, 0.2, offset, y - winH / 2, 0.06, beam, f);
        facadeBox(parts, 0.11, winH, 0.2, offset - winW / 2, y, 0.06, beam, f);
        facadeBox(parts, 0.11, winH, 0.2, offset + winW / 2, y, 0.06, beam, f);
        facadeBox(glowParts, winW, winH, 0.07, offset, y, 0.075, 0xffffff, f);
        facadeBox(parts, 0.07, winH, 0.09, offset, y, 0.11, beam, f);
      }
    }
  }

  // Puerta, jambas, escalón y farol junto al acceso.
  const doorFacade: Facade = { rot: doorRot, cx: doorCx, cz: doorCz, width: ds === 1 || ds === -1 ? d : w };
  facadeBox(parts, 0.16, doorH + 0.18, 0.24, -doorW / 2 - 0.08, doorH / 2, 0.07, beam, doorFacade);
  facadeBox(parts, 0.16, doorH + 0.18, 0.24, doorW / 2 + 0.08, doorH / 2, 0.07, beam, doorFacade);
  facadeBox(parts, doorW + 0.34, 0.2, 0.26, 0, doorH + 0.1, 0.08, beam, doorFacade);
  facadeBox(parts, doorW + 0.45, 0.22, 0.72, 0, 0.11, 0.33, foundation, doorFacade);
  facadeBox(parts, doorW + 0.14, 0.08, 0.34, 0, 0.04, 0.13, metal, doorFacade);

  const lanternOffset = doorW / 2 + 0.52;
  const lanternY = Math.min(2.1, doorH * 0.82);
  facadeBox(parts, 0.09, 0.09, 0.48, lanternOffset, lanternY + 0.25, 0.18, metal, doorFacade);
  facadeBox(parts, 0.32, 0.07, 0.28, lanternOffset, lanternY + 0.17, 0.2, metal, doorFacade);
  facadeBox(parts, 0.32, 0.07, 0.28, lanternOffset, lanternY - 0.17, 0.2, metal, doorFacade);
  facadeBox(parts, 0.07, 0.35, 0.28, lanternOffset - 0.14, lanternY, 0.2, metal, doorFacade);
  facadeBox(parts, 0.07, 0.35, 0.28, lanternOffset + 0.14, lanternY, 0.2, metal, doorFacade);
  facadeBox(glowParts, 0.23, 0.29, 0.22, lanternOffset, lanternY, 0.2, 0xffffff, doorFacade);

  const propOffset = Math.min(w * 0.34, w / 2 - 0.65);
  const barrelX = doorCx + Math.cos(doorRot) * propOffset + doorNx * 0.62;
  const barrelZ = doorCz - Math.sin(doorRot) * propOffset + doorNz * 0.62;
  const profile = [[0, 0], [0.22, 0], [0.26, 0.07], [0.3, 0.28], [0.28, 0.5],
    [0.245, 0.6], [0.222, 0.6], [0.222, 0.56], [0, 0.56]]
    .map(([radius, y]) => new THREE.Vector2(radius, y));
  parts.push({ geo: transform(new THREE.LatheGeometry(profile, 12), barrelX, 0, barrelZ, 0, doorRot, 0), color: stWood(roof) });
  for (const [height, radius] of [[0.09, 0.267], [0.46, 0.286]]) {
    parts.push({ geo: transform(new THREE.TorusGeometry(radius, 0.016, 4, 12), barrelX, height, barrelZ, Math.PI / 2, 0, doorRot), color: metal });
  }
  for (const side of [-1, 1]) {
    facadeBox(parts, 0.62, 0.38, 0.065, -propOffset, 0.2, 0.62 + side * 0.26, stWood(roof), doorFacade);
    facadeBox(parts, 0.065, 0.38, 0.52, -propOffset + side * 0.28, 0.2, 0.62, stWoodDark(roof), doorFacade);
  }
  facadeBox(parts, 0.52, 0.09, 0.48, -propOffset, 0.31, 0.62, 0x392d25, doorFacade);
  const planterX = doorCx - Math.cos(doorRot) * propOffset + doorNx * 0.62;
  const planterZ = doorCz + Math.sin(doorRot) * propOffset + doorNz * 0.62;
  for (const [index, color] of [0xbac2e4, 0xe6ceb0].entries()) {
    for (const part of flower(color)) {
      part.geo.scale(0.58, 0.58, 0.58);
      part.geo.translate(planterX + (index - 0.5) * 0.23, 0.36, planterZ);
      parts.push(part);
    }
  }

  // Tejado a dos aguas: dos losas inclinadas, cumbrera, alero y hastiales.
  const rh = Math.max(1.7, w * 0.42);
  const overhang = 0.52;
  const run = w / 2 + overhang;
  const slope = Math.hypot(run, rh);
  const angle = Math.atan2(rh, run);
  for (const side of [-1, 1]) {
    parts.push({ geo: transform(new THREE.BoxGeometry(slope, 0.17, d + overhang * 2), side * run / 2, h + rh / 2, 0, 0, 0, -side * angle), color: roof });
    parts.push(box(0.18, 0.24, d + overhang * 2, side * (w / 2 + overhang - 0.04), h - 0.02, 0, 0, beam));
    // Hiladas de teja: dan lectura de tejado a dos aguas aun a distancia.
    for (let row = -2; row <= 2; row++) {
      parts.push({ geo: transform(new THREE.BoxGeometry(slope - 0.12, 0.055, 0.12), side * run / 2, h + rh / 2 + 0.115, row * (d + overhang * 1.5) / 5.5, 0, 0, -side * angle), color: roof });
    }
  }
  parts.push(box(0.24, 0.22, d + overhang * 2 + 0.12, 0, h + rh + 0.01, 0, 0, roof));
  parts.push({ geo: transform(gableGeometry(w, rh, 0.16), 0, h, d / 2 - 0.08), color: wall });
  parts.push({ geo: transform(gableGeometry(w, rh, 0.16), 0, h, -d / 2 + 0.08), color: wall });

  // Chimenea de piedra con remate.
  parts.push(box(0.58, rh * 0.9 + 0.75, 0.62, w * 0.27, h + rh * 0.52, -d * 0.2, 0, foundation));
  parts.push(box(0.74, 0.16, 0.78, w * 0.27, h + rh * 0.98, -d * 0.2, 0, beam));

  const group = new THREE.Group();
  const shell = mergedMesh(parts, surfaceMaterial());
  shell.name = 'house-shell';
  group.add(shell);
  if (glowParts.length) {
    const glow = new THREE.Mesh(mergeParts(glowParts), glowMaterial(opts.lit === false ? 0x69818d : 0xffc46a));
    glow.name = opts.lit === false ? 'house-glass-unlit' : 'house-glass';
    glow.castShadow = false; glow.receiveShadow = false;
    group.add(glow);
  }

  // Puerta interactiva, con el marco ya integrado en la estructura.
  const door = new DoorPanel();
  const leaf = [
    box(doorW, doorH, 0.12, doorW / 2, doorH / 2, 0, 0, roofIsDemon ? 0x4a2630 : 0x805838),
  ];
  for (const y of [doorH * 0.28, doorH * 0.58]) {
    leaf.push(box(doorW * 0.86, 0.075, 0.035, doorW / 2, y, 0.07, 0, beam));
  }
  leaf.push({
    geo: transform(new THREE.TorusGeometry(0.075, 0.017, 6, 10), doorW * 0.81, doorH * 0.52, 0.085),
    color: 0xbc8c54,
  });
  for (const y of [doorH * 0.22, doorH * 0.78]) {
    leaf.push(cyl(0.032, 0.032, 0.15, 6, 0.035, y, 0.075, metal));
  }
  door.addLeaf(-doorW / 2, -1, mergedMesh(leaf, doorSurface()));
  door.position.set(doorCx + doorNx * 0.075, 0, doorCz + doorNz * 0.075);
  door.rotation.y = doorRot;
  group.add(door);

  colliders.push({ x: 0, z: 0, hw: w / 2, hd: d / 2 },
    { x: barrelX, z: barrelZ, hw: 0.3, hd: 0.3 },
    { x: planterX, z: planterZ, hw: 0.31, hd: 0.31 });
  return { group, colliders, door };
}

function stWood(roof: number): number {
  if (roof === 0x3d7a6a || roof === 0x3f8d67) return 0xb58b58;
  if (roof === 0x343b42) return 0x4a3528;
  if (roof === 0x6a2a3a || roof === 0x671e2d) return 0x3a2730;
  return 0x765039;
}

function stWoodDark(roof: number): number {
  return Math.floor(stWood(roof) * 0.88);
}

export function tower(r: number, h: number, stone: number, roof: number): Built {
  const parts: Part[] = [];
  const glow: Part[] = [];
  parts.push(cyl(r * 1.18, r * 1.3, 0.7, 10, 0, 0.35, 0, stone));
  parts.push(cyl(r * 0.9, r, h, 10, 0, h / 2, 0, stone));
  for (let i = 0; i < 4; i++) parts.push(cyl(r * 1.04, r * 1.04, 0.24, 10, 0, 0.8 + i * (h / 4.3), 0, i % 2 ? stone : 0x686860));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    parts.push(box(0.24, h * 0.68, 0.24, Math.cos(a) * r * 0.92, h * 0.46, Math.sin(a) * r * 0.92, -a, stone));
  }
  parts.push(cyl(r * 1.16, r * 1.16, 0.32, 10, 0, h + 0.05, 0, roof));
  const rh = r * 1.45;
  parts.push(cone(r * 1.2, rh, 10, 0, h + rh / 2 + 0.15, 0, roof));
  glow.push(box(0.38, 0.62, 0.12, 0, h * 0.66, r * 0.98, 0, 0xffffff));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  const glowMesh = new THREE.Mesh(mergeParts(glow), glowMaterial(0xffc46a));
  group.add(glowMesh);
  return { group, colliders: [{ x: 0, z: 0, hw: r, hd: r }] };
}

export function wallSegment(w: number, h: number, thick: number, stone: number): Part[] {
  const p: Part[] = [];
  p.push(box(w, h, thick, 0, h / 2, 0, 0, stone));
  p.push(box(w + 0.15, 0.28, thick + 0.18, 0, h - 0.15, 0, 0, stone));
  p.push(box(w + 0.08, 0.38, thick + 0.1, 0, 0.35, 0, 0, stone));
  const courses = Math.max(2, Math.floor(h / 1.5));
  for (let row = 0; row < courses; row++) {
    const y = 0.85 + row * 1.45;
    if (y > h - 0.3) break;
    const blocks = Math.max(2, Math.round(w / 1.7));
    for (let i = 0; i < blocks; i++) {
      if ((i + row) % 3 === 0) {
        p.push(box(w / blocks * 0.72, 0.12, thick + 0.035, -w / 2 + (i + 0.5) * (w / blocks), y, 0, 0, stone));
      }
    }
  }
  const merlons = Math.max(2, Math.round(w / 1.6));
  for (let i = 0; i < merlons; i++) {
    if (i % 2 === 0) p.push(box(w / merlons * 0.7, 0.9, thick * 1.08, -w / 2 + (i + 0.5) * (w / merlons), h + 0.45, 0, 0, stone));
  }
  return p;
}

export function marketStall(color: number, bakery = false): Built {
  const parts: Part[] = [];
  const wood = 0x6b4930;
  parts.push(box(2.7, 0.18, 1.45, 0, 1.08, 0, 0, wood));
  for (const x of [-1.12, 1.12]) for (const z of [-0.55, 0.55]) {
    parts.push(cyl(0.07, 0.09, 2.25, 5, x, 1.1, z, wood));
    parts.push(box(0.3, 0.08, 0.3, x, 0.04, z, 0, 0x4a3528));
  }
  // Tela a rayas con faldón y soportes.
  for (let i = 0; i < 6; i++) {
    const stripe = i % 2 ? color : 0xf1e2c4;
    parts.push({ geo: transform(new THREE.BoxGeometry(0.46, 0.08, 1.9), -1.16 + i * 0.46, 2.25 + (i % 2) * 0.015, 0, 0.14, 0, 0), color: stripe });
    parts.push(box(0.46, 0.22, 0.06, -1.16 + i * 0.46, 2.08, 0.93, 0, stripe));
  }
  if (bakery) {
    for (const shelf of [-0.63, 0.58]) {
      parts.push(box(0.93, 0.05, 0.71, shelf, 1.205, 0, 0, 0x563926));
      for (let index = 0; index < 5; index++) {
        const x = shelf + (index % 3 - 1) * 0.24;
        const z = index < 3 ? 0.15 : -0.17;
        parts.push({
          geo: transform(new THREE.SphereGeometry(1, 12, 7), x, 1.29, z, 0, (index % 3 - 1) * 0.18, 0, 0.105, 0.075, 0.147),
          color: index % 2 ? 0xc9843e : 0xa9612b,
        });
        for (const notch of [-1, 1]) {
          parts.push(box(0.13, 0.012, 0.012, x + 0.015, 1.351, z + notch * 0.042, 0.32, 0xe3ac65));
        }
      }
    }
  } else {
    parts.push(box(0.8, 0.52, 0.62, -0.68, 1.43, 0.1, 0, 0x8a6446));
    parts.push(box(0.62, 0.42, 0.5, 0.55, 1.38, -0.08, 0.18, 0x9a7048));
    parts.push(sph(0.16, -0.42, 1.36, 0.32, 0xe25c3f, 8));
    parts.push(sph(0.15, -0.1, 1.35, 0.35, 0xf0b83c, 8));
    parts.push(sph(0.14, 0.24, 1.34, 0.32, 0x68a85a, 8));
    parts.push(cyl(0.11, 0.14, 0.34, 7, 0.78, 1.42, 0.24, 0x6fa7c8));
    parts.push(cyl(0.09, 0.12, 0.3, 7, 1.03, 1.41, 0.12, 0xa96bc0));
  }
  parts.push(box(0.55, 0.38, 0.45, 0, 0.19, 0.22, 0.12, 0x745136));
  parts.push(box(0.45, 0.3, 0.38, -0.35, 0.15, -0.2, -0.2, 0x8b6543));
  parts.push(box(0.9, 0.5, 0.08, 0.76, 1.65, 0.55, 0, color));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  return { group, colliders: [{ x: 0, z: 0, hw: 1.35, hd: 0.8 }] };
}

export function lamp(glow = 0xffc46a): THREE.Group {
  const g = new THREE.Group();
  const parts: Part[] = [];
  parts.push(cyl(0.24, 0.32, 0.25, 8, 0, 0.12, 0, 0x3d3b42));
  parts.push(cyl(0.08, 0.12, 2.8, 7, 0, 1.52, 0, 0x34333b));
  parts.push(cyl(0.2, 0.2, 0.12, 8, 0, 2.8, 0, 0x514852));
  parts.push(box(0.46, 0.08, 0.46, 0, 3.25, 0, 0, 0x514852));
  for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) parts.push(box(0.055, 0.48, 0.055, x, 3.02, z, 0, 0x514852));
  parts.push(cone(0.34, 0.28, 6, 0, 3.46, 0, 0x514852));
  g.add(mergedMesh(parts, surfaceMaterial()));
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.42, 0.29), glowMaterial(glow));
  lantern.position.y = 3.02;
  lantern.castShadow = false;
  g.add(lantern);
  g.userData.emissive = true;
  g.userData.glow = lantern;
  return g;
}

export function fountain(stone = 0x9a9690): THREE.Group {
  const g = new THREE.Group();
  const parts: Part[] = [];
  parts.push(cyl(2.05, 2.28, 0.55, 12, 0, 0.28, 0, stone));
  parts.push(cyl(1.82, 1.82, 0.2, 12, 0, 0.55, 0, stone));
  parts.push(cyl(0.28, 0.42, 1.7, 8, 0, 1.38, 0, stone));
  parts.push(cyl(0.88, 0.38, 0.25, 10, 0, 2.15, 0, stone));
  parts.push(cyl(0.18, 0.24, 0.55, 8, 0, 2.48, 0, stone));
  parts.push(sph(0.3, 0, 2.85, 0, 0xbfe9f1, 8));
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    parts.push(box(0.22, 0.5, 0.22, Math.cos(a) * 1.95, 0.5, Math.sin(a) * 1.95, -a, stone));
  }
  g.add(mergedMesh(parts, surfaceMaterial()));

  const waterParts: Part[] = [];
  waterParts.push(cyl(1.72, 1.72, 0.08, 12, 0, 0.69, 0, 0x68cde8));
  waterParts.push(cyl(0.72, 0.72, 0.07, 10, 0, 2.29, 0, 0x8be0f2));
  const water = mergedMesh(waterParts, new THREE.MeshStandardMaterial({ color: 0x72d6ed, transparent: true, opacity: 0.82, roughness: 0.12, metalness: 0.12 }));
  water.castShadow = false;
  g.add(water);
  const droplets = new THREE.BufferGeometry();
  const vertices = new THREE.BufferAttribute(new Float32Array(36 * 3), 3);
  vertices.setUsage(THREE.DynamicDrawUsage);
  droplets.setAttribute('position', vertices);
  droplets.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.8, 0), 2.4);
  const jets = new THREE.Points(droplets, new THREE.PointsMaterial({
    color: 0xa2d9e8, size: 0.042, transparent: true, opacity: 0.82, depthWrite: false,
  }));
  jets.name = 'fountain-spray';
  g.add(jets);
  return g;
}

export function tent(color: number): Built {
  const parts: Part[] = [];
  const pole = 0x5f4632;
  const canvas = color;
  parts.push({ geo: transform(new THREE.ConeGeometry(1, 2.35, 4), 0, 1.18, 0, 0, Math.PI / 4, 0, 1.75, 1, 2.25), color: canvas });
  parts.push(box(0.9, 1.35, 0.08, 0, 0.7, 1.66, 0, 0x3b3028));
  parts.push(cyl(0.055, 0.07, 2.5, 5, 0, 1.25, 0, pole));
  for (const x of [-1.55, 1.55]) for (const z of [-1.95, 1.95]) {
    parts.push(cyl(0.045, 0.06, 1.5, 4, x, 0.55, z, pole));
  }
  parts.push(box(1.8, 0.05, 1.25, 0, 0.025, 1.75, 0, 0x8a4b4b));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  return { group, colliders: [{ x: 0, z: 0, hw: 1.7, hd: 2.2 }] };
}

export function shrine(stone: number, glow: number): THREE.Group {
  const g = new THREE.Group();
  const parts: Part[] = [];
  parts.push(cyl(1.85, 2.12, 0.4, 8, 0, 0.2, 0, stone));
  parts.push(cyl(0.92, 1.12, 0.3, 8, 0, 0.55, 0, stone));
  parts.push(box(1.5, 2.6, 0.5, 0, 1.7, 0, 0, stone));
  parts.push(box(1.9, 0.25, 0.7, 0, 3.1, 0, 0, stone));
  parts.push(box(0.24, 1.25, 0.24, -0.48, 1.35, 0.29, 0, 0xd3b56e));
  parts.push(box(0.24, 1.25, 0.24, 0.48, 1.35, 0.29, 0, 0xd3b56e));
  g.add(mergedMesh(parts, surfaceMaterial()));
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), glowMaterial(glow));
  orb.position.set(0, 3.5, 0);
  g.add(orb);
  g.userData.orb = orb;
  return g;
}

export function fireFlame(width: number, height: number, color = 0xff8738) {
  const sheets = [0, Math.PI / 3, Math.PI * 2 / 3].map(angle =>
    new THREE.PlaneGeometry(width, height, 2, 10).translate(0, height / 2, 0).rotateY(angle));
  const geometry = mergeGeometries(sheets)!;
  for (const sheet of sheets) sheet.dispose();
  const time = { value: 0 };
  const material = finishSurface(new THREE.MeshStandardMaterial({
    color: 0xff994c, emissive: color, emissiveIntensity: 1, roughness: 0.82,
    transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
  }), 'fabric');
  material.onBeforeCompile = shader => {
    shader.uniforms.flameTime = time;
    const uniforms = 'uniform float flameTime; varying vec2 flameUv;\n';
    shader.vertexShader = uniforms + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      flameUv = uv;
      float sway = uv.y * uv.y;
      transformed.x += sway * sin(flameTime * 6.0 + uv.y * 5.0) * 0.09;
      transformed.z += sway * sin(flameTime * 4.7 + uv.y * 6.0) * 0.07;
    `);
    shader.fragmentShader = uniforms + shader.fragmentShader.replace('#include <alphamap_fragment>', `
      #include <alphamap_fragment>
      float y = flameUv.y;
      float tongue = abs(flameUv.x - 0.5 + 0.13*y*sin(11.0*y-flameTime*7.0));
      float edge = mix(0.46, 0.035, pow(y, 0.85));
      diffuseColor.a *= (1.0-smoothstep(edge*0.42,edge,tongue))
        * smoothstep(0.0,0.12,y) * (1.0-smoothstep(0.64,1.0,y));
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance *= mix(vec3(1.38,1.8,2.5), vec3(0.63,0.34,0.16), flameUv.y);
    `);
  };
  material.customProgramCacheKey = () => 'folded-fire';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'flame';
  mesh.onBeforeRender = () => { time.value = performance.now() * 0.001; };
  return mesh;
}

export function campfire(): THREE.Group {
  const g = new THREE.Group();
  const parts: Part[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    parts.push({ geo: transform(new THREE.CylinderGeometry(0.08, 0.08, 1.1, 4), Math.cos(a) * 0.35, 0.28, Math.sin(a) * 0.35, 0.5, a, 0), color: 0x5a4030 });
  }
  parts.push(cyl(0.62, 0.7, 0.1, 8, 0, 0.03, 0, 0x3a3a3a));
  g.add(mergedMesh(parts, surfaceMaterial()));
  const flame = fireFlame(0.58, 0.86);
  flame.position.y = 0.18;
  g.add(flame);
  const l = new THREE.PointLight(0xff8a3a, 2.2, 10); l.position.y = 0.9; l.name = 'firelight'; g.add(l);
  return g;
}

export function bridge(length: number, width: number, wood: number): Part[] {
  const p: Part[] = [];
  const planks = Math.ceil(length / 0.5);
  for (let i = 0; i < planks; i++) {
    p.push(box(0.42, 0.1, width, -length / 2 + i * 0.5, 0, 0, 0, i % 2 ? wood : wood * 0.9));
  }
  for (const z of [-width / 2, width / 2]) {
    p.push(box(length, 0.14, 0.14, 0, 0.5, z, 0, wood * 0.8));
    for (let i = 0; i <= 4; i++) p.push(box(0.14, 0.7, 0.14, -length / 2 + i * (length / 4), 0.25, z, 0, wood * 0.8));
  }
  return p;
}

// ---------------------------------------------------------------- capital castles
export type CastleStyle = 'human' | 'dwarf' | 'demon' | 'snow' | 'elf' | 'port' | 'camp';

type CastlePalette = {
  stone: number; stoneDark: number; trim: number; roof: number; wood: number;
  metal: number; glow: number; banner: number; ground: number;
};

function castlePalette(style: CastleStyle): CastlePalette {
  switch (style) {
    case 'dwarf': return { stone: 0x45474a, stoneDark: 0x292b31, trim: 0xb47b3f, roof: 0x23252b, wood: 0x4b3528, metal: 0xb98546, glow: 0xffa53a, banner: 0x9c6438, ground: 0x555652 };
    case 'demon': return { stone: 0x211a25, stoneDark: 0x120e18, trim: 0xd33a48, roof: 0x671e2d, wood: 0x251b25, metal: 0x766473, glow: 0xff4a6a, banner: 0xc32442, ground: 0x2a202a };
    case 'snow': return { stone: 0x8fb3c4, stoneDark: 0x5d7f92, trim: 0xc9f3ff, roof: 0x465f78, wood: 0x5a473d, metal: 0x8fb7c9, glow: 0x9fe8ff, banner: 0x77c9e8, ground: 0xc8d8df };
    case 'elf': return { stone: 0x91a08c, stoneDark: 0x607767, trim: 0x79d3a0, roof: 0x3f8d67, wood: 0xb59262, metal: 0x789b80, glow: 0x9fe8ff, banner: 0x66c491, ground: 0x728267 };
    case 'port': return { stone: 0x8b6b4a, stoneDark: 0x5d4936, trim: 0x4da7a3, roof: 0x2f6f91, wood: 0x6e4b33, metal: 0x68767a, glow: 0xffd88a, banner: 0x3d9ca4, ground: 0x85887c };
    case 'camp': return { stone: 0x817867, stoneDark: 0x5f574d, trim: 0xc79a57, roof: 0x8b5b38, wood: 0x715035, metal: 0x655144, glow: 0xffc46a, banner: 0x9d5738, ground: 0x81755f };
    default: return { stone: 0x9a9790, stoneDark: 0x66645f, trim: 0xd3ad57, roof: 0x394d68, wood: 0x68442d, metal: 0x66513a, glow: 0xffd98a, banner: 0x9a3f39, ground: 0x817a70 };
  }
}

/**
 * Fortaleza capitalina: plataforma elevada, salon gotico, torreon, torres
 * conicas, portal de madera y patio de armas visible. Toda la arquitectura
 * estatica se fusiona en una malla, los vitrales en otra y las hojas del portal
 * en una tercera.
 */
export function castle(style: CastleStyle = 'human', scale = 1): Built {
  const p = castlePalette(style);
  const parts: Part[] = [];
  const glowParts: Part[] = [];

  // Plataforma amurallada y escalinata de acceso.
  parts.push(box(42, 0.62, 36, 0, 0.31, 0, 0, p.stoneDark));
  parts.push(box(41.2, 0.16, 35.2, 0, 0.68, 0, 0, p.stone));
  parts.push(box(40.7, 0.08, 34.7, 0, 0.8, 0, 0, p.ground));
  parts.push(box(5.4, 0.055, 31.5, 0, 0.86, 0, 0, p.stoneDark));
  for (let i = 0; i < 6; i++) {
    const h = 0.11 * (6 - i);
    parts.push(box(8.8 - i * 0.22, h, 1.5, 0, h / 2, 18 + i * 1.18, 0, i % 2 ? p.stone : p.stoneDark));
  }
  for (const x of [-5.1, 5.1]) {
    parts.push(box(0.28, 1.25, 0.28, x, 1.42, 14.8, 0, p.metal));
    parts.push(sph(0.24, x, 2.13, 14.8, p.trim, 8));
  }

  // Muralla baja del patio: deja libre el eje central y la entrada.
  parts.push(box(0.8, 3.25, 31.5, -18.2, 2.43, 0.25, 0, p.stone));
  parts.push(box(0.8, 3.25, 31.5, 18.2, 2.43, 0.25, 0, p.stone));
  parts.push(box(13.8, 3.25, 0.8, -11.2, 2.43, 16, 0, p.stone));
  parts.push(box(13.8, 3.25, 0.8, 11.2, 2.43, 16, 0, p.stone));
  parts.push(box(36.8, 2.35, 0.75, 0, 2, -15.7, 0, p.stoneDark));
  for (const x of [-18.2, 18.2]) for (const z of [-10, -2, 6, 14]) {
    parts.push(box(1.15, 0.55, 1.15, x, 4.23, z, 0, p.stoneDark));
  }

  // Salon principal con ventanas altas y vitrales emisivos.
  const hallX = -8.7, hallZ = -6.2, hallW = 12.2, hallD = 11.2, hallH = 8.4;
  parts.push(box(hallW + 0.8, 0.42, hallD + 0.8, hallX, 1.01, hallZ, 0, p.stoneDark));
  parts.push(box(hallW, hallH, hallD, hallX, 1.22 + hallH / 2, hallZ, 0, p.stone));
  for (const dx of [-hallW / 2, hallW / 2]) for (const dz of [-hallD / 2, hallD / 2]) {
    parts.push(box(0.7, hallH + 0.5, 0.7, hallX + dx, 1.22 + (hallH + 0.5) / 2, hallZ + dz, 0, p.stoneDark));
  }
  const hallRoofH = 4.1;
  const hallRun = hallW / 2 + 0.8;
  const hallSlope = Math.hypot(hallRun, hallRoofH);
  const hallAngle = Math.atan2(hallRoofH, hallRun);
  for (const side of [-1, 1]) {
    parts.push({ geo: transform(new THREE.BoxGeometry(hallSlope, 0.34, hallD + 1.5), hallX + side * hallRun / 2, hallH + 1.22 + hallRoofH / 2, hallZ, 0, 0, -side * hallAngle), color: p.roof });
  }
  parts.push(box(0.28, 0.25, hallD + 1.7, hallX, hallH + 1.25 + hallRoofH, hallZ, 0, p.trim));
  parts.push({ geo: transform(gableGeometry(hallW, hallRoofH, 0.22), hallX, hallH + 1.22, hallZ + hallD / 2 - 0.11), color: p.stoneDark });
  parts.push({ geo: transform(gableGeometry(hallW, hallRoofH, 0.22), hallX, hallH + 1.22, hallZ - hallD / 2 + 0.11), color: p.stoneDark });
  for (const x of [-3.9, 0, 3.9]) {
    parts.push(box(1.55, 3.25, 0.18, hallX + x, 5.55, hallZ + hallD / 2 + 0.08, 0, p.stoneDark));
    glowParts.push(box(1.15, 2.72, 0.08, hallX + x, 5.55, hallZ + hallD / 2 + 0.13, 0, 0xffffff));
    parts.push(box(0.12, 2.76, 0.12, hallX + x, 5.55, hallZ + hallD / 2 + 0.18, 0, p.trim));
    parts.push(box(1.18, 0.12, 0.12, hallX + x, 5.55, hallZ + hallD / 2 + 0.18, 0, p.trim));
  }
  for (const z of [-3.2, 3.2]) {
    glowParts.push(box(0.08, 2.2, 1.15, hallX - hallW / 2 - 0.07, 5.45, hallZ + z, 0, 0xffffff));
  }

  // Torreon central con almenas.
  const keepX = 5.8, keepZ = -9.1, keepW = 10.2, keepD = 10.2, keepH = 12.4;
  parts.push(box(keepW + 0.9, 0.55, keepD + 0.9, keepX, 1.08, keepZ, 0, p.stoneDark));
  parts.push(box(keepW, keepH, keepD, keepX, 1.36 + keepH / 2, keepZ, 0, p.stone));
  parts.push(box(keepW + 0.65, 0.55, keepD + 0.65, keepX, keepH + 1.55, keepZ, 0, p.trim));
  for (let i = 0; i < 6; i++) {
    const x = keepX - keepW / 2 + 0.55 + i * (keepW - 1.1) / 5;
    for (const z of [keepZ - keepD / 2, keepZ + keepD / 2]) parts.push(box(0.9, 1.2, 0.85, x, keepH + 2.35, z, 0, p.stoneDark));
  }
  for (let i = 0; i < 6; i++) {
    const z = keepZ - keepD / 2 + 0.55 + i * (keepD - 1.1) / 5;
    for (const x of [keepX - keepW / 2, keepX + keepW / 2]) parts.push(box(0.85, 1.2, 0.9, x, keepH + 2.35, z, 0, p.stoneDark));
  }
  for (const y of [5.2, 8.5]) {
    glowParts.push(box(0.8, 1.8, 0.08, keepX, y, keepZ + keepD / 2 + 0.08, 0, 0xffffff));
  }

  // Torre de vigilancia.
  const watchX = 13.7, watchZ = -7.4;
  parts.push(box(4.6, 15.4, 4.6, watchX, 8.5, watchZ, 0, p.stoneDark));
  parts.push(box(5.05, 0.55, 5.05, watchX, 16.35, watchZ, 0, p.trim));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(box(0.9, 1.25, 0.9, watchX + sx * 2.05, 17.15, watchZ + sz * 2.05, 0, p.stone));
  }
  parts.push(cone(3.45, 4.4, 8, watchX, 19.1, watchZ, p.roof));
  glowParts.push(box(0.85, 1.35, 0.08, watchX, 13.6, watchZ + 2.34, 0, 0xffffff));

  // Dos torres laterales con tejado conico y ventanas.
  for (const x of [-16.2, 16.2]) {
    parts.push(cyl(2.35, 2.8, 8.3, 12, x, 4.95, 4.8, p.stone));
    parts.push(cyl(2.85, 2.85, 0.42, 12, x, 9.3, 4.8, p.trim));
    parts.push(cone(3.05, 4.2, 12, x, 11.55, 4.8, p.roof));
    glowParts.push(box(0.75, 1.15, 0.08, x, 6.1, 7.62, 0, 0xffffff));
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      parts.push(box(0.34, 0.85, 0.34, x + Math.cos(a) * 2.35, 9.75, 4.8 + Math.sin(a) * 2.35, -a, p.stoneDark));
    }
  }

  // Portalon de madera con herrajes y dos torres de guardia.
  for (const x of [-3.7, 3.7]) parts.push(box(1.25, 6.8, 1.65, x, 4.2, 15.75, 0, p.stone));
  parts.push(box(9.4, 1.2, 1.85, 0, 7.25, 15.75, 0, p.stoneDark));
  parts.push(box(9.9, 0.28, 2.1, 0, 7.98, 15.75, 0, p.trim));
  for (const x of [-5.25, 5.25]) {
    parts.push(cyl(2.05, 2.35, 7.1, 12, x, 4.35, 15.5, p.stone));
    parts.push(cyl(2.45, 2.45, 0.4, 12, x, 8.05, 15.5, p.trim));
    parts.push(cone(2.75, 3.35, 12, x, 9.9, 15.5, p.roof));
    glowParts.push(box(0.65, 1.05, 0.08, x, 5.3, 17.82, 0, 0xffffff));
  }
  for (let i = -3; i <= 3; i++) parts.push(box(0.11, 2.0, 0.12, i * 0.82, 6.1, 15.75, 0, p.metal));

  // Patio de armas: estandartes, picas, carros y pozo, dejando libre el acceso.
  for (const x of [-10.5, 10.5]) {
    parts.push(cyl(0.09, 0.12, 5.4, 6, x, 3.5, 7.2, p.metal));
    parts.push(box(1.35, 2.45, 0.09, x + 0.62, 4.55, 7.2, 0, p.banner));
    parts.push(box(0.08, 2.45, 0.12, x + 0.62, 4.55, 7.28, 0, p.trim));
  }
  for (let i = 0; i < 7; i++) {
    const x = -4.7 + i * 0.48;
    parts.push(cyl(0.055, 0.065, 3.5, 5, x, 2.55, 10.8, p.wood));
    parts.push(cone(0.18, 0.52, 5, x, 4.55, 10.8, p.metal));
  }
  parts.push(box(0.5, 0.22, 0.18, 0, 4.65, 10.8, 0, p.trim));
  parts.push(box(0.5, 0.22, 0.18, 0, 3.65, 10.8, 0, p.trim));

  // Carro de armas.
  parts.push(box(2.9, 0.42, 1.45, 10.4, 2.05, 5.7, 0, p.wood));
  parts.push(box(0.18, 0.85, 1.5, 9.05, 2.45, 5.7, 0, p.wood));
  for (const z of [4.95, 6.45]) {
    parts.push({ geo: transform(new THREE.TorusGeometry(0.62, 0.13, 5, 12), 11.25, 1.62, z, 0, Math.PI / 2, 0), color: p.metal });
  }
  parts.push(cyl(0.07, 0.09, 2.8, 6, 10.4, 2.45, 6.85, p.wood, 0));

  // Pozo del patio.
  parts.push(cyl(1.05, 1.18, 0.8, 12, -3.8, 1.25, 5.2, p.stoneDark));
  parts.push(cyl(0.78, 0.78, 0.1, 12, -3.8, 1.7, 5.2, p.stone));
  for (const x of [-4.35, -3.25]) parts.push(cyl(0.08, 0.1, 2.8, 6, x, 2.85, 5.2, p.wood));
  parts.push(box(2.3, 0.16, 0.16, -3.8, 4.18, 5.2, 0, p.wood));
  parts.push(cyl(0.3, 0.3, 0.4, 8, -3.8, 3.72, 5.2, p.metal));

  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  const glow = new THREE.Mesh(mergeParts(glowParts), glowMaterial(p.glow));
  glow.castShadow = false; glow.receiveShadow = false;
  group.add(glow);

  // Bisagras independientes para las dos hojas del portalón.
  const door = new DoorPanel();
  for (const side of [-1, 1] as const) {
    const width = 2.65;
    const center = -side * width / 2;
    const leaf = [box(width, 4.65, 0.3, center, 2.325, 0, 0, p.wood)];
    for (const y of [0.655, 1.855, 3.055, 3.955]) {
      leaf.push(box(2.62, 0.16, 0.38, center, y, 0, 0, p.metal));
      for (const dx of [-1.05, 0, 1.05]) leaf.push(sph(0.08, center + dx, y, 0.21, p.trim, 6));
    }
    door.addLeaf(side * (1.38 + width / 2), side, mergedMesh(leaf, doorSurface()));
  }
  door.position.set(0, 0.8, 15.72);
  group.add(door);
  group.scale.setScalar(scale);

  const s = scale;
  return {
    group,
    door,
    colliders: [
      { x: hallX * s, z: hallZ * s, hw: (hallW / 2 + 0.4) * s, hd: (hallD / 2 + 0.4) * s },
      { x: keepX * s, z: keepZ * s, hw: (keepW / 2 + 0.45) * s, hd: (keepD / 2 + 0.45) * s },
      { x: watchX * s, z: watchZ * s, hw: 2.4 * s, hd: 2.4 * s },
      { x: -16.2 * s, z: 4.8 * s, hw: 2.55 * s, hd: 2.55 * s },
      { x: 16.2 * s, z: 4.8 * s, hw: 2.55 * s, hd: 2.55 * s },
      { x: -5.25 * s, z: 15.5 * s, hw: 2.2 * s, hd: 2.2 * s },
      { x: 5.25 * s, z: 15.5 * s, hw: 2.2 * s, hd: 2.2 * s },
      { x: -18.2 * s, z: 0.25 * s, hw: 0.7 * s, hd: 15.75 * s },
      { x: 18.2 * s, z: 0.25 * s, hw: 0.7 * s, hd: 15.75 * s },
      { x: -11.2 * s, z: 16 * s, hw: 6.9 * s, hd: 0.7 * s },
      { x: 11.2 * s, z: 16 * s, hw: 6.9 * s, hd: 0.7 * s },
      { x: 10.4 * s, z: 5.7 * s, hw: 1.5 * s, hd: 0.8 * s },
      { x: -3.8 * s, z: 5.2 * s, hw: 1.15 * s, hd: 1.15 * s },
    ],
  };
}

// ---------------------------------------------------------------- animated mills
export function windmill(stone: number, roof: number, wood: number): Built {
  const group = new THREE.Group();
  const parts: Part[] = [];
  parts.push(cyl(2.15, 3.05, 8.2, 10, 0, 4.1, 0, stone));
  parts.push(cyl(2.45, 2.45, 0.35, 10, 0, 8.25, 0, roof));
  parts.push(cone(2.7, 3.2, 10, 0, 9.95, 0, roof));
  parts.push(box(1.15, 2.05, 0.25, 0, 1.05, 2.82, 0, wood));
  parts.push(box(0.42, 2.35, 0.32, 0, 1.16, 2.68, 0, roof));
  for (const y of [3.2, 5.1, 6.9]) parts.push(box(4.4, 0.16, 0.16, 0, y, 2.65, 0, wood));
  group.add(mergedMesh(parts, surfaceMaterial()));

  const rotor = new THREE.Group();
  rotor.position.set(0, 7.05, 2.82);
  const blades: Part[] = [];
  blades.push({ geo: transform(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 8), 0, 0, 0, Math.PI / 2, 0, 0), color: wood });
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    const arm = box(0.22, 4.9, 0.16, 0, 2.45, 0, 0, wood);
    arm.geo.applyMatrix4(new THREE.Matrix4().makeRotationZ(a));
    blades.push(arm);
    const sail = box(0.82, 3.35, 0.08, 0.63, 3.05, 0.1, 0, i % 2 ? roof : 0xe8ddc4);
    sail.geo.applyMatrix4(new THREE.Matrix4().makeRotationZ(a));
    blades.push(sail);
  }
  const bladeMesh = mergedMesh(blades, surfaceMaterial());
  rotor.add(bladeMesh);
  group.add(rotor);
  rotor.name = 'windmill-rotor';
  return { group, colliders: [{ x: 0, z: 0, hw: 2.9, hd: 2.9 }] };
}

export function watermill(stone: number, roof: number, wood: number): Built {
  const group = new THREE.Group();
  const parts: Part[] = [];
  parts.push(box(6.8, 4.8, 5.8, 0, 2.4, 0, 0, stone));
  const run = 4.1, rh = 2.5, slope = Math.hypot(run, rh), angle = Math.atan2(rh, run);
  for (const side of [-1, 1]) {
    parts.push({ geo: transform(new THREE.BoxGeometry(slope, 0.28, 6.5), side * run / 2, 4.8 + rh / 2, 0, 0, 0, -side * angle), color: roof });
  }
  parts.push(box(0.24, 0.22, 6.7, 0, 7.3, 0, 0, wood));
  parts.push(box(1.3, 2.2, 0.2, 0, 1.1, 2.95, 0, wood));
  group.add(mergedMesh(parts, surfaceMaterial()));

  const wheel = new THREE.Group();
  wheel.position.set(3.75, 1.65, 0);
  const wheelParts: Part[] = [];
  wheelParts.push({ geo: transform(new THREE.TorusGeometry(1.65, 0.16, 6, 16), 0, 0, 0, 0, Math.PI / 2, 0), color: wood });
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    const paddle = box(0.75, 0.18, 0.92, 0, 1.65, 0, 0, i % 2 ? wood : roof);
    paddle.geo.applyMatrix4(new THREE.Matrix4().makeRotationX(a));
    wheelParts.push(paddle);
  }
  const wheelMesh = mergedMesh(wheelParts, surfaceMaterial());
  wheel.add(wheelMesh);
  group.add(wheel);
  wheel.name = 'watermill-wheel';
  return { group, colliders: [{ x: 0, z: 0, hw: 3.4, hd: 2.9 }] };
}

// ---------------------------------------------------------------- civic services
export function chapel(w: number, d: number, h: number, stone: number, roof: number, trim: number, glow = 0xffd98a): Built {
  const parts: Part[] = [];
  const glowParts: Part[] = [];
  parts.push(box(w + 1.1, 0.38, d + 1.1, 0, 0.19, 0, 0, stone));
  parts.push(box(w, h * 0.72, d, 0, 0.38 + h * 0.36, 0, 0, stone));
  const rh = Math.max(2.4, w * 0.48), run = w / 2 + 0.7;
  const slope = Math.hypot(run, rh), angle = Math.atan2(rh, run);
  for (const side of [-1, 1]) {
    parts.push({ geo: transform(new THREE.BoxGeometry(slope, 0.28, d + 1.2), side * run / 2, h * 0.72 + 0.38 + rh / 2, 0, 0, 0, -side * angle), color: roof });
  }
  parts.push({ geo: transform(gableGeometry(w, rh, 0.18), 0, h * 0.72 + 0.38, d / 2 - 0.09), color: stone });
  parts.push({ geo: transform(gableGeometry(w, rh, 0.18), 0, h * 0.72 + 0.38, -d / 2 + 0.09), color: stone });
  for (const x of [-w * 0.28, 0, w * 0.28]) {
    parts.push(box(0.9, h * 0.36, 0.16, x, h * 0.5, d / 2 + 0.07, 0, trim));
    glowParts.push(box(0.58, h * 0.27, 0.08, x, h * 0.5, d / 2 + 0.12, 0, 0xffffff));
  }
  parts.push(box(1.35, 2.25, 0.2, 0, 1.2, d / 2 + 0.09, 0, roof));
  const towerX = -w / 2 - 0.9;
  parts.push(box(2.8, h + 2.2, 2.8, towerX, (h + 2.2) / 2, 0, 0, stone));
  parts.push(cone(2.25, 3.4, 8, towerX, h + 3.8, 0, roof));
  parts.push(box(0.12, 1.4, 0.12, towerX, h + 5.9, 0, 0, trim));
  parts.push(box(0.85, 0.12, 0.12, towerX, h + 6.2, 0, 0, trim));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  const glowMesh = new THREE.Mesh(mergeParts(glowParts), glowMaterial(glow));
  glowMesh.castShadow = false;
  group.add(glowMesh);
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2 + 0.5, hd: d / 2 + 0.1 }, { x: towerX, z: 0, hw: 1.5, hd: 1.5 }] };
}

export function barn(w: number, d: number, h: number, wood: number, roof: number, trim: number): Built {
  const parts: Part[] = [];
  parts.push(box(w + 0.55, 0.38, d + 0.55, 0, 0.19, 0, 0, trim));
  parts.push(box(w, h, d, 0, 0.38 + h / 2, 0, 0, wood));
  const rh = Math.max(2.2, w * 0.4), run = w / 2 + 0.65;
  const slope = Math.hypot(run, rh), angle = Math.atan2(rh, run);
  for (const side of [-1, 1]) {
    parts.push({ geo: transform(new THREE.BoxGeometry(slope, 0.28, d + 1.2), side * run / 2, 0.38 + h + rh / 2, 0, 0, 0, -side * angle), color: roof });
  }
  parts.push({ geo: transform(gableGeometry(w, rh, 0.16), 0, 0.38 + h, d / 2 - 0.08), color: wood });
  parts.push({ geo: transform(gableGeometry(w, rh, 0.16), 0, 0.38 + h, -d / 2 + 0.08), color: wood });
  parts.push(box(2.8, 3.2, 0.22, 0, 1.98, d / 2 + 0.08, 0, trim));
  parts.push(box(0.16, 3.25, 0.28, 0, 2, d / 2 + 0.12, 0, roof));
  parts.push(box(3.3, 0.2, 0.4, 0, 3.72, d / 2 + 0.12, 0, trim));
  parts.push(box(1.2, 1.2, 1.0, w * 0.28, 0.98, d / 2 + 0.9, 0.2, 0xb68b4a));
  parts.push(cyl(0.48, 0.56, 1.45, 8, -w * 0.28, 1.1, d / 2 + 0.9, 0xb68b4a));
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2 + 0.35, hd: d / 2 + 0.1 }] };
}

export function trainingHall(w: number, d: number, h: number, stone: number, roof: number, timber: number): Built {
  const parts: Part[] = [];
  parts.push(box(w + 0.8, 0.42, d + 0.8, 0, 0.21, 0, 0, stone));
  parts.push(box(w, h, d, 0, 0.42 + h / 2, 0, 0, 0x806b50));
  const rise = Math.max(2.0, w * 0.32), run = w / 2 + 0.5;
  const slope = Math.hypot(run, rise), angle = Math.atan2(rise, run);
  for (const side of [-1, 1]) {
    parts.push({ geo: transform(new THREE.BoxGeometry(slope, 0.3, d + 1.1), side * run / 2, h + 0.42 + rise / 2, 0, 0, 0, -side * angle), color: roof });
  }
  for (const z of [-d / 2 + 0.2, d / 2 - 0.2]) {
    parts.push({ geo: transform(gableGeometry(w, rise, 0.18), 0, h + 0.42, z), color: stone });
  }
  // Wide central entrance, martial banner, and timber braces distinguish the hall from a barn.
  parts.push(box(2.4, 3.0, 0.24, 0, 1.92, d / 2 + 0.13, 0, 0x3b2c24));
  for (const x of [-1.55, 1.55]) {
    parts.push(box(0.32, 3.7, 0.4, x, 2.0, d / 2 + 0.18, 0, timber));
    parts.push(box(0.48, 0.28, 0.46, x, 3.92, d / 2 + 0.18, 0, stone));
  }
  parts.push(box(1.25, 1.8, 0.12, 0, h + 2.1, d / 2 + 0.2, 0, 0x8b352e));
  parts.push(cone(0.16, 0.42, 4, 0, h + 3.15, d / 2 + 0.2, 0xc8a65c));
  // Practice posts and target discs on both sides of the entrance.
  for (const side of [-1, 1]) {
    const x = side * (w / 2 + 2.0);
    parts.push(cyl(0.14, 0.2, 2.3, 8, x, 1.15, d / 2 + 2.2, timber));
    parts.push(cyl(0.72, 0.72, 0.16, 10, x, 1.9, d / 2 + 2.2, 0xb08b54));
    parts.push(cyl(0.42, 0.42, 0.18, 10, x, 1.9, d / 2 + 2.2, 0x842f2b));
  }
  const group = new THREE.Group();
  group.add(mergedMesh(parts, surfaceMaterial()));
  return { group, colliders: [{ x: 0, z: 0, hw: w / 2 + 0.45, hd: d / 2 + 0.15 }] };
}

/** Backward-compatible entry point for the themed physical dungeon landmark. */
export function getEntranceAsset(kind: string, name: string): THREE.Group {
  return dungeonEntrance(name, name, kind);
}




// ============================================================================
// River, Lake, Bridge, Tree Clusters
// ============================================================================

const waterMaterials = new Map<number, THREE.MeshStandardMaterial>();
let waterRipples: THREE.Texture | undefined;
const waterClock = { value: 0 };
const waterCover = { value: 0.2 };

function waterGeometry(geometry: THREE.BufferGeometry, circular: boolean) {
  const shape = new Float32Array(geometry.getAttribute('position').count).fill(circular ? 1 : 0);
  geometry.setAttribute('waterShape', new THREE.BufferAttribute(shape, 1));
  geometry.setAttribute('waterDepth', new THREE.BufferAttribute(new Float32Array(shape.length).fill(0.6), 1));
  return geometry;
}

function waterMaterial(color: number) {
  let material = waterMaterials.get(color);
  if (material) return material;
  waterRipples ??= getDetailTexture('water');
  material = new THREE.MeshStandardMaterial({
    color, normalMap: waterRipples, normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.24, transparent: true, opacity: 0.84, depthWrite: false,
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.waterClock = waterClock;
    shader.uniforms.waterCover = waterCover;
    shader.uniforms.waterSun = { value: skyWeather.direction };
    shader.vertexShader = `uniform float waterClock, waterCover;
      attribute float waterShape, waterDepth;
      varying float riverbedDepth;
      varying vec2 waterUV;
      varying float circularWater;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      waterUV = uv;
      circularWater = waterShape;
      riverbedDepth = waterDepth;
      float travelWave=(sin(position.x*1.24 + waterClock*1.4) + sin((position.z+position.y)*2.1-waterClock*0.7))
        * (0.014 + waterCover*0.04);
      transformed.y += travelWave * (1.0-circularWater);
      transformed.z += travelWave * circularWater;
    `);
    shader.fragmentShader = `uniform float waterClock, waterCover;
      uniform vec3 waterSun;
      varying float riverbedDepth;
      varying vec2 waterUV;
      varying float circularWater;
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #ifdef USE_NORMALMAP_TANGENTSPACE
        vec2 flow=vec2(waterClock*0.025,waterClock*0.017);
        vec3 ripA=texture2D(normalMap, vNormalMapUv*3.1+flow).xyz*2.0-1.0;
        vec3 ripB=texture2D(normalMap, vNormalMapUv*6.7-flow.yx*0.75).xyz*2.0-1.0;
        vec3 ripples=normalize(vec3((ripA.xy+ripB.xy*0.6)*normalScale.xy*(0.6+waterCover),1.0));
        normal=normalize(tbn*ripples);
      #else
        #include <normal_fragment_maps>
      #endif
    `).replace('#include <opaque_fragment>', `
      float bank=mix(min(waterUV.x,1.0-waterUV.x)*2.0,1.0-length(waterUV*2.0-1.0),circularWater);
      float wave=sin(waterUV.x*84.0+waterUV.y*131.0+waterClock*2.8)*0.5+0.5;
      float shallows = 1.0-smoothstep(0.035,0.62,riverbedDepth);
      float foam=max(shallows*0.68,(1.0-smoothstep(0.0,0.092,bank)))*smoothstep(0.41,0.98,wave);
      float fresnel=pow(1.0-max(0.0,dot(normal,normalize(vViewPosition))),5.0);
      float glint=pow(max(0.0,dot(reflect(-normalize((viewMatrix*vec4(waterSun,0.0)).xyz),normal),
        normalize(vViewPosition))),105.0) * step(0.0,waterSun.y);
      outgoingLight += vec3(1.0,0.76,0.42)*glint*(1.1-waterCover*0.7);
      outgoingLight = mix(outgoingLight,vec3(0.63,0.75,0.73),foam*0.72);
      diffuseColor.a=mix(0.50+0.22*smoothstep(0.075,1.75,riverbedDepth),0.93,max(fresnel,foam));
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'flowing-water-v2';
  finishSurface(material, 'water');
  waterMaterials.set(color, material);
  return material;
}

export function animateWater(seconds: number) {
  waterClock.value = seconds;
  waterCover.value = skyWeather.cover;
}

export function riverSegment(
  x: number, z: number, dx: number, dz: number, length: number,
  width: number, waterColor: number
): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(width, length, 8, Math.max(1, Math.ceil(length / 22)));
  geometry.rotateX(-Math.PI / 2);
  geometry.rotateY(Math.atan2(dx, dz));
  geometry.translate(x + dx / 2, 0, z + dz / 2);
  return new THREE.Mesh(waterGeometry(geometry, false), waterMaterial(waterColor));
}

export function waterPlane(size: number, color: number): THREE.Mesh {
  return new THREE.Mesh(waterGeometry(new THREE.CircleGeometry(size / 2, 48), true), waterMaterial(color));
}

/** Bridge with railings */
export function bridgeGroup(length: number, width: number, style: 'wood' | 'stone' | 'rope' = 'wood'): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: style === 'stone' ? 0x7a7a7a : style === 'rope' ? 0x5a4a3a : 0x5a4030,
    roughness: style === 'stone' ? 0.8 : 0.7,
    metalness: 0.1,
    normalMap: style === 'stone' ? getDetailTexture('stone') : getDetailTexture('wood'),
  });

  finishSurface(mat, style === 'stone' ? 'stone' : 'wood');
  const deckGeo = new THREE.BoxGeometry(width, 0.5, length);
  const deck = new THREE.Mesh(deckGeo, mat);
  deck.position.set(0, 0.25, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  const supportCount = Math.ceil(length / 8);
  for (let i = 0; i <= supportCount; i++) {
    const supportGeo = new THREE.BoxGeometry(width + 1, 5, 0.5);
    const support = new THREE.Mesh(supportGeo, mat);
    support.position.set(0, -2.25, -length / 2 + i * (length / supportCount));
    support.castShadow = true;
    group.add(support);
  }

  const railingMat = finishSurface(new THREE.MeshStandardMaterial({ color: 0x3a2c27, roughness: 0.8 }), 'wood');
  const postGeo = new THREE.CylinderGeometry(0.15, 0.15, 1.2, 6);
  const railGeo = new THREE.BoxGeometry(0.18, 0.12, length);
  for (let side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, railingMat);
    rail.position.set(side * (width / 2), 1.55, 0);
    rail.castShadow = true;
    group.add(rail);
    for (let i = 0; i <= length; i += 2) {
      const post = new THREE.Mesh(postGeo, railingMat);
      post.position.set(side * (width / 2), 1.02, -length / 2 + i);
      post.castShadow = true;
      group.add(post);
    }
  }

  return group;
}

/** Tree cluster for forests */
export function treeCluster(count: number, biome: string, rng: () => number = mulberry32(hash(`cluster_${biome}_${count}`)), detailed = false): Part[] {
  const parts: Part[] = [];
  
  for (let i = 0; i < count; i++) {
    const h = 5 + rng() * 8;
    const offsetX = (rng() - 0.5) * 6;
    const offsetZ = (rng() - 0.5) * 6;
    const detailRng = mulberry32(hash(`cluster:${offsetX}:${offsetZ}`));
    
    if (biome === 'forest' || biome === 'temperate') {
      const trees = rng() < 0.6 ? pineTree(h, rng() < 0.5 ? 0x2f643e : 0x36503a, 0x5a4030, detailed, detailRng) : broadTree(h, 0x527943, 0x6a4a34, detailed, detailRng);
      for (const t of trees) { t.geo.translate(offsetX, 0, offsetZ); parts.push(t); }
    } else if (biome === 'mountain' || biome === 'snow') {
      const trees = pineTree(h, biome === 'snow' ? 0x6b8790 : 0x365047, 0x5a4030, detailed, detailRng);
      for (const t of trees) { t.geo.translate(offsetX, 0, offsetZ); parts.push(t); }
    } else if (biome === 'swamp') {
      const trees = deadTree(4 + rng() * 3, 0x403b37);
      for (const t of trees) { t.geo.translate(offsetX, 0, offsetZ); parts.push(t); }
    }
  }
  return parts;
}

export const Build = {
  prep,
  mergeParts,
  transform,
  box,
  cyl,
  cone,
  sph,
  mergedMesh,
  surfaceMaterial,
  glowMaterial,
  gableGeometry,
  pineTree,
  broadTree,
  deadTree,
  cactus,
  rock,
  grassTuft,
  flower,
  mushroom,
  house,
  stWood,
  stWoodDark,
  tower,
  wallSegment,
  marketStall,
  lamp,
  fountain,
  tent,
  shrine,
  campfire,
  bridge,
  bridgeGroup,
  watermill,
  windmill,
  chapel,
  barn,
  dungeonEntrance,
  getEntranceAsset,
  riverSegment,
  waterPlane,
  treeCluster,
};
