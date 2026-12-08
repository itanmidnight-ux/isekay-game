import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import { box, cyl, mergedMesh, transform, type Part } from './Build';
import { getDetailTexture, oakPlanks } from '../render/Materials';

const leather = 0x38241a;
const iron = 0x46494a;
const brass = 0xb68b48;
const up = new THREE.Vector3(0, 1, 0);

function oval(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt = 0): Part {
  return { geo: transform(new THREE.SphereGeometry(1, 14, 10), x, y, z, tilt, 0, 0, w, h, d), color };
}

function bar(from: number[], to: number[], a: number, b: number, color: number, sides = 8): Part {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const direction = end.clone().sub(start);
  const geo = new THREE.CylinderGeometry(b, a, direction.length(), sides);
  const rotation = new THREE.Quaternion().setFromUnitVectors(up, direction.normalize());
  geo.applyQuaternion(rotation).translate(...start.lerp(end, 0.5).toArray());
  return { geo, color };
}

function surface(detail: 'wood' | 'fabric' | 'fur' | 'metal') {
  return finishSurface(new THREE.MeshStandardMaterial({
    vertexColors: true, map: detail === 'wood' ? oakPlanks() : null,
    normalMap: getDetailTexture(detail), normalScale: new THREE.Vector2(0.17, 0.17),
    roughness: detail === 'metal' ? 0.57 : 0.87, metalness: detail === 'metal' ? 0.35 : 0,
  }), detail);
}

export function buildWagon(food: boolean, driver?: THREE.Group) {
  const cart = new THREE.Group();
  cart.rotation.order = 'YXZ';
  const wood = surface('wood');
  const gang = food ? 0x596746 : 0x756142;
  const frame: Part[] = [
    box(1.78, 0.12, 2.86, 0, 0.82, 0, 0, 0xebc28e),
    box(1.83, 0.14, 0.75, 0, 1.15, 1, 0, 0xdab683),
    box(1.72, 0.11, 0.51, 0, 0.94, 1.52, 0, 0xdab683),
    box(1.62, 0.2, 0.14, 0, 1.44, 0.66, 0, gang),
    box(1.75, 0.37, 0.085, 0, 1.02, -1.43, 0, gang),
  ];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) frame.push(box(0.075, 0.107, 2.02, side * 0.88, 0.92 + i * 0.121, -0.39, 0, gang));
    for (const z of [-1.42, -0.41, 0.62]) frame.push(box(0.12, 0.5, 0.12, side * 0.91, 1.03, z, 0, 0xb18b57));
    frame.push(
      bar([side * 0.56, 0.61, 1.1], [side * 0.19, 1.02, 2.45], 0.075, 0.05, 0xab835a),
      box(0.17, 0.14, 2.8, side * 0.64, 0.7, 0, 0, 0xa98156),
    );
  }
  frame.push(bar([-0.95, 1.01, 2.43], [0.95, 1.01, 2.43], 0.055, 0.055, 0xa98156));
  cart.add(mergedMesh(frame, wood));
  const fittings = surface('metal');
  const wheels = [-1, 1].flatMap(side => [-0.99, 0.85].map(z => {
    const radius = z < 0 ? 0.61 : 0.48;
    const wheel = new THREE.Group();
    const rim = new THREE.TorusGeometry(radius - 0.034, 0.039, 7, 28);
    const tire = new THREE.TorusGeometry(radius - 0.01, 0.017, 6, 28);
    const spokes: Part[] = [{ geo: rim, color: 0xb08b5a }];
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      spokes.push(bar([0, 0, 0], [Math.sin(angle) * (radius - 0.044), Math.cos(angle) * (radius - 0.044), 0], 0.028, 0.021, 0xa47a4a, 5));
    }
    wheel.add(mergedMesh(spokes, wood), mergedMesh([
      { geo: tire, color: iron }, bar([0, 0, -0.13], [0, 0, 0.13], 0.095, 0.095, iron),
      oval(0, 0, side * 0.155, 0.05, 0.05, 0.035, brass),
    ], fittings));
    const axle = new THREE.Group();
    axle.rotation.y = Math.PI / 2;
    axle.position.set(side * 1.02, radius, z);
    axle.add(wheel);
    cart.add(axle);
    return { axle, wheel, radius };
  }));
  const goods: Part[] = [];
  for (const x of [-0.51, 0, 0.51]) {
    goods.push(oval(x, 1.07, -1.02, 0.25, 0.22, 0.39, 0xac9361, 0.11));
    goods.push(oval(x, 1.22, -1.31, 0.082, 0.052, 0.074, 0xc8aa74));
  }
  goods.push(oval(0.48, 1.12, -0.19, 0.26, 0.24, 0.26, 0x6c4930));
  const colors = [0xbe432b, 0xd19f44, 0x758743, 0xd08133];
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.4;
    const r = i < 6 ? 0.16 : 0.09;
    goods.push(oval(0.48 + Math.cos(angle) * r, i < 6 ? 1.31 : 1.37,
      -0.19 + Math.sin(angle) * r, 0.066, 0.059, 0.066, colors[i % colors.length]));
  }
  {
    goods.push(oval(-0.42, 1.08, -0.21, 0.23, 0.115, 0.35, 0xcf9850, -0.1));
    for (const z of [-0.43, -0.25, -0.08]) goods.push(box(0.17, 0.012, 0.033, -0.43, 1.187, z, -0.47, 0xe2ba7e));
  }
  if (!food) {
    goods.push(box(0.58, 0.28, 0.55, -0.45, 1, -0.15, 0.08, 0x906c43));
    goods.push(bar([-0.65, 1.16, -0.44], [-0.27, 1.32, 0.15], 0.035, 0.025, 0x63422c),
      box(0.33, 0.07, 0.075, -0.27, 1.33, 0.15, -0.46, 0x777778));
  }
  cart.add(mergedMesh(goods, surface('fabric')));
  const head = driver?.getObjectByName('npc-head');
  if (driver) {
    const body = driver.children[0];
    driver.position.set(-0.15, 0.49, 1.04);
    driver.rotation.set(0, 0, 0);
    // Both thighs rest along the bench and the hands face the reins.
    for (let i = 0; i < 4; i++) {
      const limb = body.getObjectByName('npc-limb-' + i);
      if (limb) {
        limb.rotation.set(i % 2 ? -0.94 : -1.21, 0, i === 1 ? 0.19 : i === 3 ? -0.19 : 0);
        if (i % 2 === 0) limb.scale.y = 0.84;
      }
    }
    cart.add(driver);
  }
  return { cart, wheels, head };
}

export function buildDraftHorse(coat: number, mane: number) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const fur = surface('fur');
  body.add(mergedMesh([
    oval(0, 1.32, -0.14, 0.38, 0.43, 0.79, coat, -0.03),
    oval(0, 1.31, -0.72, 0.4, 0.43, 0.46, coat),
    oval(0, 1.33, 0.59, 0.36, 0.45, 0.41, coat),
    oval(0, 1.69, 0.78, 0.23, 0.61, 0.30, coat, 0.47),
    oval(0, 1.78, 0.64, 0.16, 0.64, 0.16, mane, 0.50),
    oval(0, 1.09, -1.08, 0.087, 0.52, 0.108, mane, -0.21),
    oval(0, 1.49, 0.71, 0.362, 0.22, 0.079, leather, -0.19),
    bar([-0.37, 1.22, -0.49], [-0.29, 1.47, 0.74], 0.039, 0.039, leather),
    bar([0.37, 1.22, -0.49], [0.29, 1.47, 0.74], 0.039, 0.039, leather),
  ], fur));
  const head = new THREE.Group();
  head.position.set(0, 2.06, 1.08);
  const face: Part[] = [
    oval(0, 0, 0.12, 0.212, 0.239, 0.34, coat, -0.28),
    oval(0, -0.16, 0.35, 0.15, 0.163, 0.29, coat, 0.58),
    oval(0, -0.28, 0.55, 0.159, 0.143, 0.147, 0x5d4136),
    oval(0, 0.12, 0.23, 0.075, 0.15, 0.12, mane, 0.55),
    oval(0, -0.205, 0.47, 0.157, 0.04, 0.10, leather, 0.38),
  ];
  for (const side of [-1, 1]) face.push(
    oval(side * 0.136, 0.253, 0.01, 0.052, 0.172, 0.059, coat, -0.22),
    oval(side * 0.137, 0.271, 0.047, 0.027, 0.101, 0.026, 0x795349),
    oval(side * 0.195, 0.025, 0.255, 0.027, 0.036, 0.054, 0x2a1a14),
    oval(side * 0.215, 0.032, 0.274, 0.009, 0.011, 0.014, 0xd5bc9f),
    oval(side * 0.123, -0.226, 0.647, 0.025, 0.029, 0.009, 0x382b26),
    bar([side * 0.161, 0.14, 0.1], [side * 0.155, -0.205, 0.46], 0.024, 0.019, leather),
    oval(side * 0.17, -0.207, 0.46, 0.023, 0.042, 0.043, brass),
  );
  head.add(mergedMesh(face, fur));
  body.add(head);
  const legs = [-1, 1].flatMap((side, i) => [-0.71, 0.64].map((z, j) => {
    const hip = new THREE.Group();
    const knee = new THREE.Group();
    const rear = j === 0;
    hip.position.set(side * 0.253, 1.24, z);
    knee.position.set(0, -0.57, rear ? -0.10 : 0.02);
    hip.add(mergedMesh([
      oval(0, -0.13, 0, rear ? 0.137 : 0.108, 0.32, rear ? 0.175 : 0.112, coat, rear ? -0.14 : 0),
      bar([0, -0.15, 0], [0, -0.57, knee.position.z], 0.091, 0.062, coat),
    ], fur));
    knee.add(mergedMesh([
      oval(0, 0, 0, 0.074, 0.085, 0.073, coat),
      bar([0, 0, 0], [0, -0.55, rear ? 0.045 : 0.015], 0.062, 0.041, mane),
      oval(0, -0.584, 0.036, 0.073, 0.069, 0.095, 0x443830),
    ], fur));
    hip.add(knee);
    root.add(hip);
    return { hip, knee, phase: (i + j) % 2 ? Math.PI : 0, rear };
  }));
  return { root, head, body, legs };
}
