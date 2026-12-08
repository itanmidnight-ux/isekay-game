import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Self-authored, deterministic game meshes. The gameplay rigs remain the fallback.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(result => { this.result = `data:application/octet-stream;base64,${Buffer.from(result).toString('base64')}`; this.onloadend?.(); }); }
};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'assets/Creatures/exports');
await mkdir(outDir, { recursive: true });
const mat = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const sphereGeo = new THREE.SphereGeometry(1, 16, 12);
const coneGeo = new THREE.ConeGeometry(1, 1, 8);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

function addMesh(parent, name, geometry, material, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function between(parent, name, a, b, radius, material) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const axis = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.76, radius, axis.length(), 8), material);
  mesh.name = name;
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function humanoid(kind) {
  const scene = new THREE.Group(); scene.name = `${kind}_creature`;
  const skin = mat(kind === 'goblin' ? 0x759947 : kind === 'orc' ? 0x687c42 : kind === 'demon' ? 0x8d3f49 : kind === 'elf' ? 0xd6bb9c : kind === 'dwarf' ? 0xb88766 : 0xd8ceb3, 0.92);
  const cloth = mat(kind === 'goblin' ? 0x493c30 : kind === 'orc' ? 0x403238 : kind === 'elf' ? 0x29473d : kind === 'dwarf' ? 0x563a2a : kind === 'demon' ? 0x321f34 : 0x4b4c54, 0.9);
  const leather = mat(0x4b3022, 0.88);
  const metal = mat(kind === 'skeleton' ? 0x928b7c : 0x68747c, 0.48, 0.55);
  const accent = mat(kind === 'skeleton' ? 0x922f42 : kind === 'elf' ? 0x76b59a : kind === 'demon' ? 0xc4424c : 0x9b7044, 0.55, 0.28);
  const eye = mat(kind === 'skeleton' || kind === 'demon' ? 0xff5c35 : 0xd8a83c, 0.35, 0.05);
  const dwarf = kind === 'dwarf';
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = dwarf ? 0.84 : kind === 'orc' ? 1.02 : 0.94; scene.add(body);
  addMesh(body, 'Torso', new THREE.CapsuleGeometry(kind === 'orc' || dwarf ? 0.39 : 0.31, kind === 'orc' || dwarf ? 0.68 : 0.60, 5, 10), cloth, [0, 0.28, 0], [kind === 'orc' || dwarf ? 1.2 : 1, 1, 0.8]);
  addMesh(body, 'Chest armor', new THREE.BoxGeometry(0.62, 0.48, 0.12), metal, [0, 0.34, 0.245], [1, 1, 0.48]);
  addMesh(body, 'Waist belt', new THREE.CylinderGeometry(0.27, 0.31, 0.16, 10), leather, [0, -0.16, 0]);
  addMesh(body, 'Belt clasp', boxGeo, accent, [0, -0.16, 0.28], [0.12, 0.12, 0.035]);

  const head = new THREE.Group(); head.name = 'Head'; head.position.set(0, dwarf ? 0.78 : 0.91, 0.03); body.add(head);
  addMesh(head, 'Skull', sphereGeo, kind === 'skeleton' ? skin : skin, [0, 0, 0], [0.32, 0.36, 0.29]);
  addMesh(head, 'Brow', boxGeo, cloth, [0, 0.12, 0.23], [0.54, 0.12, 0.12]);
  for (const side of [-1, 1]) {
    addMesh(head, 'Eye glow', sphereGeo, eye, [side * 0.12, 0.04, 0.265], [0.052, 0.048, 0.035]);
    if (kind !== 'skeleton') {
      const earLength = kind === 'elf' ? 0.78 : kind === 'orc' ? 0.62 : 0.48;
      addMesh(head, 'Ear', coneGeo, skin, [side * 0.39, 0.08, -0.005], [kind === 'orc' ? 0.13 : 0.1, earLength, 0.1], [0, 0, -side * (kind === 'elf' ? 1.52 : 1.25)]);
    }
    if (kind === 'orc') addMesh(head, 'Tusk', coneGeo, mat(0xe5d9bd), [side * 0.19, -0.2, 0.23], [0.085, 0.31, 0.08], [0.12, 0, side * -0.16]);
  }
  if (kind === 'skeleton') {
    addMesh(head, 'Jaw', boxGeo, accent, [0, -0.22, 0.22], [0.36, 0.11, 0.13]);
    for (let tooth = 0; tooth < 5; tooth++) addMesh(head, 'Tooth', boxGeo, skin, [-0.13 + tooth * 0.065, -0.23, 0.3], [0.035, 0.09, 0.035]);
  }
  if (dwarf) {
    addMesh(head, 'Braided beard', new THREE.ConeGeometry(0.22, 0.53, 8), leather, [0, -0.34, 0.19], [1, 1, 0.72]);
    for (const side of [-1, 1]) addMesh(head, 'Beard braid', new THREE.TorusGeometry(0.08, 0.025, 6, 10), accent, [side * 0.1, -0.47, 0.23], [1, 1.3, 1]);
    addMesh(body, 'Forge pauldron', new THREE.SphereGeometry(0.22, 10, 8), metal, [-0.37, 0.59, 0.02], [1.4, 0.72, 1]);
  }
  if (kind === 'demon') {
    for (const side of [-1, 1]) {
      addMesh(head, 'Crown horn', coneGeo, accent, [side * 0.22, 0.37, -0.03], [0.12, 0.62, 0.12], [0, 0, side * -0.38]);
    }
    for (const side of [-1, 1]) {
      const wing = new THREE.Group(); wing.name = side < 0 ? 'WingL' : 'WingR'; wing.position.set(side * 0.27, 0.51, -0.2); body.add(wing);
      const membrane = new THREE.BufferGeometry();
      membrane.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, side*0.88,0.28,0, side*0.69,-0.64,0, side*0.26,-0.34,0], 3));
      membrane.setIndex([0,1,2,0,2,3]); membrane.computeVertexNormals();
      addMesh(wing, 'Wing membrane', membrane, accent);
      between(wing, 'Wing strut', [0,0,0], [side*0.73,-0.55,0.01], 0.035, leather);
    }
  }

  const limbs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.name = side < 0 ? 'ArmL' : 'ArmR'; arm.position.set(side * 0.39, 0.60, 0); body.add(arm); limbs.push(arm);
    addMesh(arm, 'Upper arm', new THREE.CapsuleGeometry(0.105, 0.33, 4, 8), skin, [0, -0.22, 0]);
    addMesh(arm, 'Bracer', new THREE.CylinderGeometry(0.11, 0.13, 0.25, 8), metal, [0, -0.47, 0]);
    const leg = new THREE.Group(); leg.name = side < 0 ? 'LegL' : 'LegR'; leg.position.set(side * 0.17, dwarf ? 0.31 : 0.38, 0); scene.add(leg); limbs.push(leg);
    addMesh(leg, 'Thigh', new THREE.CapsuleGeometry(0.13, 0.34, 4, 8), cloth, [0, -0.19, 0]);
    addMesh(leg, 'Boot', boxGeo, leather, [0, -0.42, 0.075], [0.25, 0.18, 0.36]);
  }
  // The held weapon is attached to the animated right arm pivot.
  if (kind === 'skeleton') {
    between(limbs[1], 'Sword handle', [0, -0.47, 0], [0, -0.69, 0], 0.045, leather);
    between(limbs[1], 'Sword blade', [0, -0.69, 0], [0, -1.27, 0], 0.055, metal);
    addMesh(limbs[1], 'Sword guard', boxGeo, accent, [0, -0.68, 0], [0.32, 0.06, 0.07]);
  } else {
    between(limbs[1], 'Club grip', [0, -0.43, 0], [0, -0.79, 0], 0.06, leather);
    addMesh(limbs[1], 'Iron club head', sphereGeo, accent, [0.02, -0.91, 0], [0.18, 0.22, 0.18]);
    for (const s of [-1, 1]) addMesh(limbs[1], 'Club spike', coneGeo, metal, [s * 0.12, -0.92, 0], [0.07, 0.25, 0.07], [0, 0, s * Math.PI / 2]);
  }
  scene.scale.setScalar(0.7);
  scene.position.y = 0.525;
  return { scene, body, limbs, scale: kind === 'orc' ? 1.12 : 1 };
}

function slime() {
  const scene = new THREE.Group(); scene.name = 'verdant_slime';
  const gel = new THREE.MeshPhysicalMaterial({ color: 0x62d8a8, roughness: 0.18, metalness: 0, transmission: 0.12, thickness: 0.6, transparent: true, opacity: 0.88 });
  const core = mat(0xc6ffad, 0.25, 0.05), dark = mat(0x163b44, 0.32), glint = mat(0xf4fff0, 0.12);
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = 0.43; scene.add(body);
  addMesh(body, 'Gel mantle', new THREE.SphereGeometry(0.42, 20, 16), gel, [0, 0, 0], [1, 0.9, 1]);
  addMesh(body, 'Luminous core', new THREE.SphereGeometry(0.2, 14, 10), core, [0, -0.1, 0], [1, 0.82, 0.88]);
  addMesh(body, 'Lower gel rim', new THREE.TorusGeometry(0.31, 0.045, 7, 20), gel, [0, -0.26, 0], [1, 0.7, 1]);
  for (const side of [-1, 1]) {
    addMesh(body, 'Eye', sphereGeo, dark, [side * 0.13, 0.09, 0.335], [0.047, 0.067, 0.035]);
    addMesh(body, 'Eye glint', sphereGeo, glint, [side * 0.14, 0.12, 0.365], [0.018, 0.023, 0.012]);
  }
  addMesh(body, 'Mouth', new THREE.TorusGeometry(0.055, 0.012, 5, 12, Math.PI), dark, [0, -0.005, 0.352], [1, 0.7, 1], [0, 0, Math.PI]);
  const limbs = [];
  for (const side of [-1, 1]) {
    const tendril = new THREE.Group(); tendril.name = side < 0 ? 'ArmL' : 'ArmR'; tendril.position.set(side * 0.32, -0.12, 0); body.add(tendril); limbs.push(tendril);
    addMesh(tendril, 'Gel tendril', new THREE.CapsuleGeometry(0.055, 0.17, 4, 7), gel, [side * 0.055, -0.08, 0]);
    addMesh(tendril, 'Gel bead', sphereGeo, core, [side * 0.09, -0.19, 0], [0.07, 0.065, 0.07]);
  }
  return { scene, body, limbs, scale: 1 };
}

function spider() {
  const scene = new THREE.Group(); scene.name = 'cave_spider';
  const chitin = mat(0x22232a, 0.48, 0.12), abdomenMat = mat(0x36252a, 0.68), marking = mat(0x726658, 0.72), eye = mat(0xb73728, 0.22);
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = 0.38; scene.add(body);
  addMesh(body, 'Abdomen', new THREE.SphereGeometry(0.34, 16, 12), abdomenMat, [0, 0, -0.27], [1.08, 0.92, 1.25]);
  addMesh(body, 'Abdomen marking', new THREE.ConeGeometry(0.14, 0.31, 6), marking, [0, 0.12, -0.35], [1, 0.48, 1], [Math.PI / 2, 0, 0]);
  addMesh(body, 'Carapace', new THREE.SphereGeometry(0.25, 14, 10), chitin, [0, 0.04, 0.2], [1.1, 0.72, 1.05]);
  const head = new THREE.Group(); head.name = 'Head'; head.position.set(0, 0.02, 0.4); body.add(head);
  addMesh(head, 'Head plate', new THREE.SphereGeometry(0.18, 12, 10), chitin, [0, 0.04, 0.04], [0.92, 0.85, 0.8]);
  const fangs = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 2; row++) addMesh(head, 'Ocellus', sphereGeo, eye, [side * (0.07 + row * 0.055), 0.07 - row * 0.045, 0.18], [0.034 - row * 0.007, 0.04 - row * 0.008, 0.025]);
    const fang = new THREE.Group(); fang.name = side < 0 ? 'ArmL' : 'ArmR'; fang.position.set(side * 0.085, -0.09, 0.16); head.add(fang);
    fangs.push(fang);
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(side * 0.032, -0.036, 0.10),
      new THREE.Vector3(side * 0.011, -0.119, 0.142), new THREE.Vector3(-side * 0.042, -0.154, 0.126),
    ]);
    const hook = new THREE.TubeGeometry(path, 8, 0.035, 6, false);
    const position = hook.getAttribute('position');
    for (let section = 0; section <= 8; section++) {
      const center = path.getPointAt(section / 8);
      const thickness = 1 - 0.97 * (section / 8) ** 1.45;
      for (let sample = 0; sample <= 6; sample++) {
        const i = section * 7 + sample;
        position.setXYZ(i, THREE.MathUtils.lerp(center.x, position.getX(i), thickness),
          THREE.MathUtils.lerp(center.y, position.getY(i), thickness), THREE.MathUtils.lerp(center.z, position.getZ(i), thickness));
      }
    }
    hook.computeVertexNormals();
    addMesh(fang, 'Tapered fang', hook, marking, [0, 0, 0]);
  }
  const limbs = [];
  for (const side of [-1, 1]) for (let index = 0; index < 4; index++) {
    const leg = new THREE.Group(); leg.name = `Leg${side < 0 ? 'L' : 'R'}${index}`;
    leg.position.set(side * 0.15, 0.02, 0.19 - index * 0.15); body.add(leg); limbs.push(leg);
    const forward = index < 2 ? 1 : -1;
    const knee = [side * 0.34, 0.18, forward * 0.22];
    const foot = [side * (0.59 - index * 0.035), -0.26, forward * 0.46];
    between(leg, 'Femur', [0, 0, 0], knee, 0.055, chitin);
    between(leg, 'Tibia', knee, foot, 0.038, marking);
    addMesh(leg, 'Foot hook', new THREE.ConeGeometry(0.03, 0.13, 6), chitin, [foot[0] * 1.04, foot[1] - 0.04, foot[2] + forward * 0.035], [1, 1, 0.8], [forward * 0.3, 0, side * -0.25]);
  }
  return { scene, body, head, limbs, fangs, scale: 1 };
}

function stoneGolem() {
  const scene = new THREE.Group(); scene.name = 'basalt_golem';
  const stone = mat(0x625b52, 0.94), dark = mat(0x373a3b, 0.88), iron = mat(0x806444, 0.53, 0.42);
  const rune = new THREE.MeshStandardMaterial({ color: 0xd37a32, emissive: 0xa84112, emissiveIntensity: 1.8, roughness: 0.28 });
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = 1.15; scene.add(body);
  addMesh(body, 'Core torso', new THREE.DodecahedronGeometry(0.62, 1), stone, [0, 0.08, 0], [1.05, 1.2, 0.82]);
  addMesh(body, 'Chest slab', boxGeo, dark, [0, 0.23, 0.46], [0.78, 0.54, 0.14]);
  addMesh(body, 'Runic heart', new THREE.OctahedronGeometry(0.19, 1), rune, [0, 0.2, 0.58], [1, 1.3, 0.48]);
  const head = new THREE.Group(); head.name = 'Head'; head.position.set(0, 0.83, 0.04); body.add(head);
  addMesh(head, 'Crown stone', new THREE.DodecahedronGeometry(0.37, 1), stone, [0, 0, 0], [0.94, 0.86, 0.82]);
  for (const side of [-1, 1]) {
    addMesh(head, 'Molten eye', new THREE.SphereGeometry(0.066, 10, 8), rune, [side * 0.14, 0, 0.32], [1, 0.72, 0.48]);
    addMesh(head, 'Temple plate', new THREE.DodecahedronGeometry(0.18, 0), iron, [side * 0.32, -0.03, 0], [0.8, 1, 0.85]);
  }
  const limbs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.name = side < 0 ? 'ArmL' : 'ArmR'; arm.position.set(side * 0.62, 0.44, 0.02); body.add(arm); limbs.push(arm);
    addMesh(arm, 'Shoulder', new THREE.DodecahedronGeometry(0.34, 1), stone, [0, 0, 0], [1.15, 1.1, 0.95]);
    addMesh(arm, 'Forearm', new THREE.DodecahedronGeometry(0.27, 1), dark, [side * 0.12, -0.46, 0.06], [1.1, 1.35, 1]);
    addMesh(arm, 'Knuckles', boxGeo, iron, [side * 0.16, -0.76, 0.1], [0.42, 0.24, 0.34]);
    const leg = new THREE.Group(); leg.name = side < 0 ? 'LegL' : 'LegR'; leg.position.set(side * 0.29, 0.32, 0); scene.add(leg); limbs.push(leg);
    addMesh(leg, 'Stone thigh', new THREE.DodecahedronGeometry(0.27, 1), stone, [0, -0.19, 0], [1.2, 1.4, 1]);
    addMesh(leg, 'Wide foot', boxGeo, dark, [0, -0.51, 0.14], [0.43, 0.25, 0.56]);
  }
  for (let i = 0; i < 3; i++) addMesh(body, 'Back ridge', coneGeo, dark, [0, 0.5 - i * 0.28, -0.48], [0.13, 0.37, 0.13], [-0.4, 0, 0]);
  return { scene, body, limbs, scale: 1 };
}

function dragon() {
  const scene = new THREE.Group(); scene.name = 'ember_dragon';
  const scale = mat(0x873d2f, 0.68, 0.08), plate = mat(0x462c2a, 0.56, 0.12), belly = mat(0xc48658, 0.76), horn = mat(0xd9c59a, 0.48);
  const membrane = new THREE.MeshStandardMaterial({ color: 0x582c35, roughness: 0.72, side: THREE.DoubleSide });
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = 1.08; scene.add(body);
  addMesh(body, 'Armored torso', new THREE.CapsuleGeometry(0.48, 0.72, 6, 12), scale, [0, 0.02, -0.02], [1.12, 1.08, 1.26], [Math.PI / 2, 0, 0]);
  addMesh(body, 'Segmented belly', new THREE.CapsuleGeometry(0.32, 0.55, 5, 10), belly, [0, -0.16, 0.04], [1, 0.9, 0.78], [Math.PI / 2, 0, 0]);
  const neck = new THREE.Group(); neck.name = 'Neck'; neck.position.set(0, 0.24, 0.54); body.add(neck);
  addMesh(neck, 'Neck', new THREE.CapsuleGeometry(0.23, 0.57, 5, 10), scale, [0, 0.13, 0.25], [1.08, 1.1, 0.92], [-0.5, 0, 0]);
  const head = new THREE.Group(); head.name = 'Head'; head.position.set(0, 0.4, 0.55); neck.add(head);
  addMesh(head, 'Skull', new THREE.DodecahedronGeometry(0.29, 1), scale, [0, 0, 0.08], [1.08, 0.9, 1.18]);
  addMesh(head, 'Muzzle', new THREE.CapsuleGeometry(0.14, 0.31, 4, 8), plate, [0, -0.09, 0.34], [0.9, 0.72, 1], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    addMesh(head, 'Eye', new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffb63d, emissive: 0xf14b14, emissiveIntensity: 1.4 }), [side * 0.2, 0.05, 0.25], [1, 0.8, 0.55]);
    addMesh(head, 'Horn', coneGeo, horn, [side * 0.18, 0.25, -0.08], [0.12, 0.54, 0.12], [0, 0, side * -0.38]);
  }
  const limbs = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group(); wing.name = side < 0 ? 'WingL' : 'WingR'; wing.position.set(side * 0.42, 0.35, -0.1); body.add(wing); limbs.push(wing);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, side*.86,.52,-.03, side*1.02,-.12,-.02, side*.72,-.72,0, side*.28,-.3,.01], 3));
    geo.setIndex([0,1,2,0,2,3,0,3,4]); geo.computeVertexNormals(); addMesh(wing, 'Wing membrane', geo, membrane);
    for (const tip of [[side*.86,.52,-.03],[side*1.02,-.12,-.02],[side*.72,-.72,0]]) between(wing, 'Wing spar', [0,0,0], tip, 0.04, plate);
  }
  for (const side of [-1, 1]) for (const z of [-0.35, 0.3]) {
    const leg = new THREE.Group(); leg.name = `Leg${side < 0 ? 'L' : 'R'}${z < 0 ? 'B' : 'F'}`; leg.position.set(side * 0.3, -0.1, z); body.add(leg); limbs.push(leg);
    addMesh(leg, 'Haunch', new THREE.CapsuleGeometry(0.17, 0.38, 4, 8), scale, [0, -0.2, 0], [1.12, 1.14, 1]);
    addMesh(leg, 'Clawed foot', boxGeo, plate, [0, -0.48, 0.1], [0.27, 0.17, 0.35]);
    for (const toe of [-1, 0, 1]) addMesh(leg, 'Claw', new THREE.ConeGeometry(0.035, 0.14, 5), horn, [toe * 0.075, -0.55, 0.24], [0.8, 1, 0.8]);
  }
  let parent = body;
  for (let i = 0; i < 4; i++) {
    const tail = new THREE.Group(); tail.name = `Tail${i}`; tail.position.set(0, -0.03, i ? -0.31 : -0.56); parent.add(tail); limbs.push(tail);
    addMesh(tail, 'Tail segment', new THREE.CapsuleGeometry(0.16 - i * 0.025, 0.28, 4, 8), scale, [0, 0, -0.12], [1, 1, 1.15], [Math.PI / 2, 0, 0]);
    if (i < 3) addMesh(tail, 'Tail spine', coneGeo, plate, [0, 0.1, -0.19], [0.07, 0.2, 0.07]);
    parent = tail;
  }
  addMesh(parent, 'Tail blade', new THREE.ConeGeometry(0.15, 0.44, 5), plate, [0, 0, -0.28], [1, 1, 0.58], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 6; i++) addMesh(body, 'Back spike', coneGeo, plate, [0, 0.48, 0.44 - i * 0.2], [0.1, 0.31, 0.075], [-0.3, 0, 0]);
  return { scene, body, limbs, scale: 1 };
}

function demonLord() {
  const scene = new THREE.Group(); scene.name = 'malakar_demon_lord';
  const armor = mat(0x29202f, 0.42, 0.5), edge = mat(0x6e2938, 0.38, 0.48), leather = mat(0x26151f, 0.88), gold = mat(0xb88945, 0.35, 0.7);
  const ember = new THREE.MeshStandardMaterial({ color: 0xff4a36, emissive: 0xa91526, emissiveIntensity: 1.9, roughness: 0.25 });
  const membrane = new THREE.MeshStandardMaterial({ color: 0x3f172f, roughness: 0.78, side: THREE.DoubleSide });
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = 1.08; scene.add(body);
  addMesh(body, 'Cuirass', new THREE.CapsuleGeometry(0.39, 0.68, 6, 12), armor, [0, 0.24, 0], [1.2, 1.08, 0.84]);
  addMesh(body, 'Infernal breastplate', new THREE.DodecahedronGeometry(0.39, 1), edge, [0, 0.37, 0.31], [1.18, 0.88, 0.45]);
  addMesh(body, 'Soul furnace', new THREE.OctahedronGeometry(0.17, 1), ember, [0, 0.31, 0.51], [1, 1.25, 0.5]);
  addMesh(body, 'War belt', new THREE.CylinderGeometry(0.31, 0.37, 0.18, 12), leather, [0, -0.18, 0]);
  for (const side of [-1, 1]) addMesh(body, 'Gold sigil', new THREE.BoxGeometry(0.055, 0.54, 0.025), gold, [side * 0.16, 0.14, 0.48], [1, 1, 1], [0, 0, side * 0.28]);
  const head = new THREE.Group(); head.name = 'Head'; head.position.set(0, 0.91, 0.04); body.add(head);
  addMesh(head, 'Crowned helm', new THREE.DodecahedronGeometry(0.34, 1), armor, [0, 0, 0], [1, 1.1, 0.86]);
  addMesh(head, 'Visor', new THREE.BoxGeometry(0.42, 0.09, 0.1), leather, [0, -0.02, 0.27]);
  for (const side of [-1, 1]) {
    addMesh(head, 'Demon eye', new THREE.SphereGeometry(0.052, 10, 8), ember, [side * 0.12, 0, 0.33], [1, 0.7, 0.48]);
    addMesh(head, 'Crown horn', coneGeo, gold, [side * 0.23, 0.28, -0.01], [0.14, 0.68, 0.13], [0, 0, side * -0.32]);
  }
  addMesh(head, 'Central crown spike', coneGeo, edge, [0, 0.37, -0.08], [0.14, 0.58, 0.14]);
  const limbs = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group(); arm.name = side < 0 ? 'ArmL' : 'ArmR'; arm.position.set(side * 0.46, 0.58, 0); body.add(arm); limbs.push(arm);
    addMesh(arm, 'Shoulder shell', new THREE.DodecahedronGeometry(0.3, 1), armor, [side * 0.06, 0.03, 0], [1.2, 0.9, 1]);
    addMesh(arm, 'Bracer', new THREE.CylinderGeometry(0.14, 0.17, 0.42, 9), edge, [0, -0.39, 0]);
    addMesh(arm, 'Gauntlet', new THREE.BoxGeometry(0.26, 0.25, 0.25), armor, [0, -0.68, 0.07]);
    for (let spike = 0; spike < 3; spike++) addMesh(arm, 'Shoulder thorn', coneGeo, gold, [side * (0.2 + spike * 0.07), 0.16, -0.04], [0.075, 0.34, 0.075], [0, 0, side * -0.48]);
    const leg = new THREE.Group(); leg.name = side < 0 ? 'LegL' : 'LegR'; leg.position.set(side * 0.17, 0.37, 0); scene.add(leg); limbs.push(leg);
    addMesh(leg, 'Greave', new THREE.CapsuleGeometry(0.15, 0.38, 4, 9), armor, [0, -0.2, 0]);
    addMesh(leg, 'Sabatons', new THREE.BoxGeometry(0.28, 0.18, 0.4), edge, [0, -0.45, 0.11]);
  }
  const blade = new THREE.Group(); blade.name = 'DemonKingBlade'; blade.position.set(0.03, -0.72, 0.08); limbs[1].add(blade);
  between(blade, 'Wrapped grip', [0, 0, 0], [0, -0.35, 0], 0.055, leather);
  addMesh(blade, 'Crossguard', boxGeo, gold, [0, -0.36, 0], [0.34, 0.07, 0.08]);
  addMesh(blade, 'Runeblade', new THREE.BoxGeometry(0.19, 1.02, 0.075), edge, [0, -0.86, 0], [1, 1, 0.5]);
  addMesh(blade, 'Blade core', new THREE.BoxGeometry(0.045, 0.8, 0.025), ember, [0, -0.84, 0.026]);
  for (const side of [-1, 1]) {
    const wing = new THREE.Group(); wing.name = side < 0 ? 'WingL' : 'WingR'; wing.position.set(side * 0.34, 0.52, -0.24); body.add(wing); limbs.push(wing);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0,side*.76,.43,0,side*.9,-.18,0,side*.57,-.68,0,side*.2,-.32,0],3));
    geo.setIndex([0,1,2,0,2,3,0,3,4]); geo.computeVertexNormals(); addMesh(wing, 'Bat membrane', geo, membrane);
    for (const tip of [[side*.76,.43,0],[side*.9,-.18,0],[side*.57,-.68,0]]) between(wing, 'Wing spar', [0,0,0], tip, 0.035, edge);
  }
  const phase2 = new THREE.Group(); phase2.name = 'Phase2_Awakened'; body.add(phase2);
  addMesh(phase2, 'Awakened chest halo', new THREE.TorusGeometry(0.35, 0.045, 7, 20), ember, [0, 0.3, 0.47], [1, 1.12, 0.38]);
  for (const side of [-1, 1]) addMesh(phase2, 'Awakened shoulder spike', coneGeo, edge, [side * 0.66, 0.75, -0.03], [0.12, 0.62, 0.12], [0, 0, side * -0.54]);
  phase2.visible = true; // exporter must include dormant geometry; runtime toggles it by boss phase
  const phase3 = new THREE.Group(); phase3.name = 'Phase3_Ascended'; body.add(phase3);
  for (const side of [-1, 1]) {
    addMesh(phase3, 'Ascended horn', coneGeo, ember, [side * 0.31, 1.35, -0.03], [0.12, 0.72, 0.12], [0, 0, side * -0.25]);
    const wing = new THREE.Group(); wing.name = side < 0 ? 'AscendedWingL' : 'AscendedWingR'; wing.position.set(side * 0.37, 0.49, -0.25); phase3.add(wing); limbs.push(wing);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0,side*1.12,.66,0,side*1.38,-.12,0,side*.95,-.93,0,side*.25,-.4,0],3));
    geo.setIndex([0,1,2,0,2,3,0,3,4]); geo.computeVertexNormals(); addMesh(wing, 'Ascended membrane', geo, membrane);
    for (const tip of [[side*1.12,.66,0],[side*1.38,-.12,0],[side*.95,-.93,0]]) between(wing, 'Ascended wing spar', [0,0,0], tip, 0.045, ember);
  }
  phase3.visible = true;
  return { scene, body, limbs, scale: 1 };
}

function boar() {
  const scene = new THREE.Group(); scene.name = 'wild_boar';
  const fur = mat(0x594138, 0.96), dark = mat(0x322622), tusk = mat(0xe5d8bd), hoof = mat(0x292829), eye = mat(0xe6a843, 0.35);
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = 0.77; scene.add(body);
  addMesh(body, 'Barrel body', new THREE.CapsuleGeometry(0.48, 0.74, 6, 12), fur, [0, 0, -0.05], [1.05, 0.88, 1.05], [Math.PI / 2, 0, 0]);
  addMesh(body, 'Shoulder mane', sphereGeo, dark, [0, 0.13, 0.25], [0.49, 0.52, 0.46]);
  const head = new THREE.Group(); head.name = 'Head'; head.position.set(0, 0.03, 0.7); body.add(head);
  addMesh(head, 'Head mass', sphereGeo, fur, [0, 0, 0.13], [0.4, 0.37, 0.46]);
  addMesh(head, 'Snout', new THREE.CylinderGeometry(0.16, 0.22, 0.4, 12), dark, [0, -0.08, 0.48], [1, 1, 0.8], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) {
    addMesh(head, 'Eye', sphereGeo, eye, [side * 0.28, 0.11, 0.32], [0.055, 0.05, 0.04]);
    addMesh(head, 'Curved tusk', new THREE.TorusGeometry(0.13, 0.045, 6, 12, Math.PI * 0.9), tusk, [side * 0.23, -0.12, 0.34], [1, 1, 1], [Math.PI, 0, side * 0.35]);
    addMesh(head, 'Ear', coneGeo, dark, [side * 0.31, 0.31, -0.03], [0.1, 0.32, 0.08], [0, 0, -side * 0.65]);
  }
  for (const side of [-1, 1]) for (const z of [-0.47, 0.43]) {
    const leg = new THREE.Group(); leg.name = `Leg${side < 0 ? 'L' : 'R'}${z < 0 ? 'B' : 'F'}`;
    leg.position.set(side * 0.3, -0.31, z); body.add(leg);
    addMesh(leg, 'Leg muscle', new THREE.CylinderGeometry(0.11, 0.085, 0.42, 8), fur, [0, -0.2, 0]);
    addMesh(leg, 'Cloven hoof', boxGeo, hoof, [0, -0.43, 0.035], [0.19, 0.12, 0.22]);
  }
  return { scene, body, limbs: body.children.filter(c => c.name.startsWith('Leg')), scale: 1 };
}

function eagle() {
  const scene = new THREE.Group(); scene.name = 'storm_eagle';
  const feather = mat(0x433b33, 0.9), light = mat(0xa88b5d, 0.86), beak = mat(0xe0a73c, 0.55, 0.05), eye = mat(0xffd753, 0.3), claw = mat(0x3c2c25);
  const body = new THREE.Group(); body.name = 'Body'; body.position.y = 1.15; scene.add(body);
  addMesh(body, 'Torso plumage', new THREE.CapsuleGeometry(0.34, 0.75, 6, 12), feather, [0, 0, 0], [0.9, 1.15, 0.78], [Math.PI / 2, 0, 0]);
  addMesh(body, 'Breast', sphereGeo, light, [0, -0.02, 0.19], [0.27, 0.39, 0.34]);
  const head = new THREE.Group(); head.name = 'Head'; head.position.set(0, 0.43, 0.42); body.add(head);
  addMesh(head, 'Head feathers', sphereGeo, light, [0, 0, 0], [0.25, 0.28, 0.25]);
  addMesh(head, 'Hook beak', coneGeo, beak, [0, -0.1, 0.26], [0.14, 0.34, 0.15], [Math.PI / 2.5, 0, 0]);
  for (const side of [-1, 1]) addMesh(head, 'Eye', sphereGeo, eye, [side * 0.17, 0.04, 0.17], [0.06, 0.07, 0.04]);
  const wings = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group(); wing.name = side < 0 ? 'WingL' : 'WingR'; wing.position.set(side * 0.2, 0.18, -0.02); body.add(wing); wings.push(wing);
    addMesh(wing, 'Wing bone', new THREE.CapsuleGeometry(0.12, 0.83, 4, 8), feather, [side * 0.47, 0, 0], [1, 0.72, 1], [0, 0, side * 1.0]);
    for (let i = 0; i < 6; i++) addMesh(wing, 'Flight feather', coneGeo, i % 2 ? feather : light,
      [side * (0.36 + i * 0.13), -0.14 - i * 0.025, -0.02], [0.09, 0.58 - i * 0.025, 0.045], [0, 0, side * 0.9]);
    const leg = new THREE.Group(); leg.name = side < 0 ? 'LegL' : 'LegR'; leg.position.set(side * 0.16, -0.30, 0.08); body.add(leg);
    addMesh(leg, 'Tarsus', new THREE.CylinderGeometry(0.055, 0.045, 0.31, 7), beak, [0, -0.13, 0]);
    for (let toe = -1; toe <= 1; toe++) between(leg, 'Talon', [toe * 0.06, -0.27, 0.02], [toe * 0.09, -0.39, 0.16], 0.035, claw);
  }
  return { scene, body, limbs: wings, scale: 1 };
}

function predator(cat) {
  const shape = new THREE.SphereGeometry(1, 12, 8);
  const scene = new THREE.Group();
  scene.name = cat ? 'NightPanther' : 'CaveBear';
  const fur = mat(cat ? 0x26232d : 0x594334, 0.96);
  const muzzle = mat(cat ? 0x39343a : 0x80664f, 0.91);
  const dark = mat(0x201b1c, 0.79);
  const claws = mat(cat ? 0x847664 : 0xc1aa87, 0.74);
  const eye = mat(cat ? 0xc3b76c : 0x77512d, 0.42);
  fur.name = 'Fur'; muzzle.name = 'Muzzle';
  const body = new THREE.Group();
  body.name = 'Body';
  body.position.y = cat ? 0.83 : 1.13;
  scene.add(body);
  addMesh(body, 'Ribcage', shape, fur, [0, 0.025, 0.16], cat ? [0.25, 0.35, 0.62] : [0.55, 0.58, 0.82]);
  addMesh(body, 'Pelvis', shape, fur, [0, -0.02, -0.44], cat ? [0.25, 0.32, 0.45] : [0.49, 0.48, 0.54]);
  addMesh(body, 'Shoulders', shape, fur, [0, 0.14, 0.48], cat ? [0.25, 0.29, 0.30] : [0.56, 0.51, 0.43]);
  addMesh(body, 'Throat', shape, muzzle, [0, -0.09, 0.6], cat ? [0.19, 0.23, 0.34] : [0.34, 0.38, 0.51]);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, cat ? 0.13 : 0.10, cat ? 0.74 : 0.88);
  body.add(head);
  addMesh(head, 'Skull', shape, fur, [0, 0, 0.09], cat ? [0.245, 0.22, 0.23] : [0.37, 0.32, 0.36]);
  addMesh(head, 'Jaw', shape, muzzle, [0, -0.12, cat ? 0.225 : 0.36], cat ? [0.155, 0.075, 0.15] : [0.24, 0.105, 0.24]);
  addMesh(head, 'Nose', shape, dark, [0, -0.005, cat ? 0.333 : 0.54], cat ? [0.095, 0.05, 0.067] : [0.155, 0.085, 0.085]);
  for (const side of [-1, 1]) {
    addMesh(head, 'Ear fur', shape, fur, [side * (cat ? 0.163 : 0.275), cat ? 0.178 : 0.245, 0.05],
      cat ? [0.074, 0.092, 0.052] : [0.118, 0.131, 0.075], [0, 0, side * -0.32]);
    addMesh(head, 'Eye', shape, eye,
      [side * (cat ? 0.125 : 0.198), cat ? 0.063 : 0.085, cat ? 0.259 : 0.372],
      cat ? [0.047, 0.026, 0.020] : [0.038, 0.028, 0.022], [0, side * 0.3, 0]);
  }

  const limbs = [];
  for (const z of [0.43, -0.47]) for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.name = `Leg${z > 0 ? 'F' : 'B'}${side > 0 ? 'R' : 'L'}`;
    const x = side * (cat ? 0.17 : 0.34);
    leg.position.set(x, -0.075, z * (cat ? 1 : 1.3));
    body.add(leg);
    limbs.push(leg);
    const length = cat ? 0.34 : 0.45;
    addMesh(leg, 'Thigh', shape, fur, [0, -length * 0.43, -0.03], cat ? [0.115, 0.245, 0.14] : [0.22, 0.34, 0.24]);
    between(leg, 'Tapered shin', [0, -length * 0.64, -0.07], [0, -length * 1.88, 0.045], cat ? 0.082 : 0.156, fur);
    addMesh(leg, 'Broad paw', shape, fur, [0, -length * 1.99, 0.071], cat ? [0.101, 0.074, 0.156] : [0.177, 0.111, 0.231]);
    for (const toe of [-1, 0, 1]) {
      addMesh(leg, 'Claw', coneGeo, claws, [toe * (cat ? 0.048 : 0.078), -length * 2.02, cat ? 0.196 : 0.266],
        cat ? [0.02, 0.06, 0.02] : [0.038, 0.105, 0.038], [Math.PI / 2, 0, 0]);
    }
  }
  const tail = new THREE.Group(); tail.name = 'Tail'; tail.position.set(0, 0.05, cat ? -0.73 : -0.86); body.add(tail);
  between(tail, 'Tail base', [0, 0, 0], [0, -0.07, cat ? -0.47 : -0.25], cat ? 0.071 : 0.133, fur);
  if (cat) between(tail, 'Tail tip', [0, -0.07, -0.47], [0.17, 0.12, -0.93], 0.052, fur);
  return { scene, body, limbs, tail, head, cat, scale: 1 };
}

function animate(rig, name, duration, tracks) {
  const times = new Float32Array([0, duration * 0.5, duration]);
  const result = [];
  for (const [node, axis, amount] of tracks) {
    const start = node.rotation.clone();
    const peak = start.clone(); peak[axis] += amount;
    const values = [start, peak, start].flatMap(rotation => new THREE.Quaternion().setFromEuler(rotation).toArray());
    result.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, new Float32Array(values)));
  }
  return new THREE.AnimationClip(name, duration, result);
}

function clips(rig) {
  const { scene, body, limbs } = rig;
  const moving = limbs.slice(0, limbs.length > 4 ? 8 : 4);
  if (rig.fangs) {
    const walk = (name, duration, swing) => {
      const time = [0, 0.25, 0.5, 0.75, 1].map(point => point * duration);
      return new THREE.AnimationClip(name, duration, moving.map((leg, i) => {
        const direction = (i + Math.floor(i / 4)) % 2 ? 1 : -1;
        const values = [0, swing, 0, -swing, 0].flatMap(angle =>
          new THREE.Quaternion().setFromEuler(new THREE.Euler(angle * direction, 0, angle * direction * 0.28)).toArray());
        return new THREE.QuaternionKeyframeTrack(`${leg.name}.quaternion`, time, values);
      }));
    };
    const duration = 0.8;
    const time = [0, 0.42, 0.68, 0.83, 1].map(point => point * duration);
    const strike = (node, poses) => new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, time,
      poses.flatMap(([x, y, z]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)).toArray()));
    const rest = [0, 0, 0];
    const fangs = rig.fangs.map((fang, index) => {
      const side = index ? 1 : -1;
      return strike(fang, [rest, [-0.24, side * 0.67, 0], [0.25, -side * 0.31, 0], [0.08, 0, 0], rest]);
    });
    return [
      animate(rig, 'Idle', 2.9, [[body, 'x', 0.024], [rig.head, 'y', 0.09]]),
      walk('Walk', 0.78, 0.27), walk('Run', 0.48, 0.42),
      new THREE.AnimationClip('Attack', duration, [
        strike(body, [rest, [-0.19, 0, 0], [0.21, 0, 0], [0.06, 0, 0], rest]),
        strike(rig.head, [rest, [-0.26, 0, 0], [0.18, 0, 0], rest, rest]),
        ...fangs, ...[moving[0], moving[4]].map((leg, i) =>
          strike(leg, [rest, [-0.28, 0, i ? 0.26 : -0.26], [0.2, 0, 0], rest, rest])),
      ]),
      animate(rig, 'Hit', 0.30, [[body, 'z', 0.15]]),
      animate(rig, 'Death', 0.95, [[scene, 'z', -Math.PI / 2]]),
    ];
  }
  if (rig.tail && rig.head) {
    const gait = (angle) => moving.map((node, i) => [node, 'x', i === 0 || i === 3 ? angle : -angle]);
    return [
      animate(rig, 'Idle', rig.cat ? 2.6 : 3.4, [[body, 'x', 0.022], [rig.head, 'y', 0.14], [rig.tail, 'y', 0.2]]),
      animate(rig, 'Walk', 0.89, [...gait(0.32), [rig.tail, 'y', 0.16]]),
      animate(rig, 'Run', rig.cat ? 0.46 : 0.61, [...gait(0.63), [body, 'x', 0.08]]),
      animate(rig, 'Attack', 0.72, [[rig.head, 'x', 0.28], [moving[0], 'x', -0.92], [body, 'x', -0.20]]),
      animate(rig, 'Hit', 0.32, [[body, 'z', -0.16], [rig.head, 'y', 0.18]]),
      animate(rig, 'Death', 0.95, [[scene, 'z', -Math.PI / 2]]),
    ];
  }
  return [
    animate(rig, 'Idle', 2.4, [[body, 'x', 0.025]]),
    animate(rig, 'Walk', 0.8, moving.map((node, i) => [node, 'x', i % 2 ? -0.38 : 0.38])),
    animate(rig, 'Run', 0.52, moving.map((node, i) => [node, 'x', i % 2 ? -0.62 : 0.62])),
    animate(rig, 'Attack', 0.64, [[limbs[2] ?? limbs[0] ?? body, 'x', -1.05], [body, 'z', 0.12]]),
    animate(rig, 'Hit', 0.34, [[body, 'z', -0.16]]),
    animate(rig, 'Death', 0.95, [[scene, 'z', -Math.PI / 2]]),
  ];
}

const specs = [
  ['GoblinRaider', humanoid('goblin'), 6000],
  ['OrcWarrior', humanoid('orc'), 7000],
  ['SkeletonWarrior', humanoid('skeleton'), 6000],
  ['ElfRanger', humanoid('elf'), 6000],
  ['DwarfSmith', humanoid('dwarf'), 6000],
  ['DemonKnight', humanoid('demon'), 7000],
  ['SlimeGreen', slime(), 5000],
  ['CaveSpider', spider(), 7000],
  ['StoneGolem', stoneGolem(), 10000],
  ['YoungDragon', dragon(), 12000],
  ['DemonLord', demonLord(), 16000],
  ['WildBoar', boar(), 6000],
  ['StormEagle', eagle(), 7000],
  ['CaveBear', predator(false), 5200],
  ['NightPanther', predator(true), 5200],
];
const exporter = new GLTFExporter();
const manifest = {
  collection: 'ISEKAI authored creature models',
  source: 'Generated from the checked-in scripts/build-creature-models.mjs using Three.js primitives and materials.',
  license: 'Original project-authored assets; no third-party model files or textures used.',
  units: 'metres',
  assets: [],
};
for (const [name, rig, triBudget] of specs) {
  rig.scene.traverse(parent => {
    const groups = new Map();
    for (const child of [...parent.children]) {
      if (!child.isMesh || Array.isArray(child.material)) continue;
      child.updateMatrix();
      const materialKey = child.material.uuid;
      if (!groups.has(materialKey)) groups.set(materialKey, { material: child.material, geometries: [], nodes: [] });
      const group = groups.get(materialKey);
      group.geometries.push(child.geometry.clone().applyMatrix4(child.matrix));
      group.nodes.push(child);
    }
    let index = 0;
    for (const group of groups.values()) {
      if (group.nodes.length < 2) { group.geometries.forEach(geometry => geometry.dispose()); continue; }
      const compatibleParts = group.geometries.map(part => part.index ? part.toNonIndexed() : part);
      const geometry = mergeGeometries(compatibleParts, false);
      compatibleParts.forEach((part, partIndex) => {
        if (part !== group.geometries[partIndex]) part.dispose();
        group.geometries[partIndex].dispose();
      });
      if (!geometry) continue;
      for (const node of group.nodes) parent.remove(node);
      const mesh = new THREE.Mesh(geometry, group.material);
      mesh.name = `Batched_${index++}`;
      mesh.castShadow = true;
      parent.add(mesh);
    }
  });
  rig.scene.updateMatrixWorld(true);
  const initialBounds = new THREE.Box3().setFromObject(rig.scene);
  rig.scene.position.y -= initialBounds.min.y;
  const buffer = await exporter.parseAsync(rig.scene, { binary: true, animations: clips(rig), onlyVisible: true });
  const path = resolve(outDir, `${name}.glb`);
  await writeFile(path, Buffer.from(buffer));
  let triangles = 0;
  rig.scene.traverse(object => {
    if (object.isMesh) triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
  });
  manifest.assets.push({ file: `${name}.glb`, triangles, triangleBudget: triBudget, animations: clips(rig).map(clip => clip.name) });
  console.log(`${name}: ${(buffer.byteLength / 1024).toFixed(1)} KB, ${triangles} triangles, ${clips(rig).length} clips -> ${path}`);
}
await writeFile(resolve(root, 'assets/Creatures/asset-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
