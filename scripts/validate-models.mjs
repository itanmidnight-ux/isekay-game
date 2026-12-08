import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';

const assets = [
  { name: 'guild house', path: 'assets/AR_GuildHouse/exports/AR_GuildHouse.glb', minHeight: 5, maxHeight: 10, maxTriangles: 19000, requiredNodes: ['GuildDoorHinge'] },
  { name: 'guild guard', path: 'assets/CH_GuildGuard/exports/CH_GuildGuard.glb', scale: 0.78, minHeight: 1.8, maxHeight: 1.9, minAnimations: 3 },
  { name: 'dire wolf', path: 'assets/CR_DireWolf/exports/CR_DireWolf.glb', minHeight: 0.8, maxHeight: 3, minAnimations: 2 },
  { name: 'goblin raider', path: 'assets/Creatures/exports/GoblinRaider.glb', minHeight: 1.8, maxHeight: 2.4, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 6000, maxMeshes: 20, ground: true },
  { name: 'orc warrior', path: 'assets/Creatures/exports/OrcWarrior.glb', minHeight: 2.0, maxHeight: 2.8, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 7000, maxMeshes: 20, ground: true },
  { name: 'skeleton warrior', path: 'assets/Creatures/exports/SkeletonWarrior.glb', minHeight: 1.8, maxHeight: 2.4, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 6000, maxMeshes: 20, ground: true },
  { name: 'elf ranger', path: 'assets/Creatures/exports/ElfRanger.glb', scale: 1.15, minHeight: 1.7, maxHeight: 2.5, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 7000, maxMeshes: 20, ground: true },
  { name: 'dwarf smith', path: 'assets/Creatures/exports/DwarfSmith.glb', scale: 0.9, minHeight: 1.35, maxHeight: 2.1, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 7000, maxMeshes: 20, ground: true },
  { name: 'demon knight', path: 'assets/Creatures/exports/DemonKnight.glb', scale: 1.1, minHeight: 1.7, maxHeight: 2.6, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 8000, maxMeshes: 22, ground: true },
  { name: 'demon lord', path: 'assets/Creatures/exports/DemonLord.glb', scale: 0.5, minHeight: 2.1, maxHeight: 2.4, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 16000, maxMeshes: 60, ground: true, requiredNodes: ['Phase2_Awakened', 'Phase3_Ascended'] },
  { name: 'green slime', path: 'assets/Creatures/exports/SlimeGreen.glb', minHeight: 0.65, maxHeight: 1.1, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 5000, maxMeshes: 16, ground: true },
  { name: 'cave spider', path: 'assets/Creatures/exports/CaveSpider.glb', minHeight: 0.55, maxHeight: 1.5, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 7000, maxMeshes: 32, ground: true },
  { name: 'stone golem', path: 'assets/Creatures/exports/StoneGolem.glb', minHeight: 1.8, maxHeight: 3.2, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 10000, maxMeshes: 28, ground: true },
  { name: 'young dragon', path: 'assets/Creatures/exports/YoungDragon.glb', minHeight: 1.7, maxHeight: 4.2, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 12000, maxMeshes: 40, ground: true },
  { name: 'wild boar', path: 'assets/Creatures/exports/WildBoar.glb', minHeight: 1.2, maxHeight: 2.1, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 6000, maxMeshes: 20, ground: true },
  { name: 'storm eagle', path: 'assets/Creatures/exports/StormEagle.glb', minHeight: 1.0, maxHeight: 2.2, minAnimations: 6, maxAnimations: ['Idle', 'Walk', 'Run', 'Attack', 'Hit', 'Death'], maxTriangles: 7000, maxMeshes: 20, ground: true },
  { name: 'cave bear', path: 'assets/Creatures/exports/CaveBear.glb', minHeight: 1.4, maxHeight: 2.0, maxTriangles: 5200, maxMeshes: 28, minAnimations: 6, ground: true, requiredNodes: ['Head', 'Tail'] },
  { name: 'night panther', path: 'assets/Creatures/exports/NightPanther.glb', minHeight: 0.9, maxHeight: 1.5, maxTriangles: 5200, maxMeshes: 28, minAnimations: 6, ground: true, requiredNodes: ['Head', 'Tail'] },
];
const loader = new GLTFLoader();

for (const asset of assets) {
  const bytes = await readFile(asset.path);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const gltf = await new Promise((resolve, reject) => loader.parse(buffer, '', resolve, reject));
  gltf.scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(gltf.scene);
  const size = bounds.getSize(new THREE.Vector3());
  let meshes = 0;
  let triangles = 0;
  gltf.scene.traverse(node => {
    if (!node.isMesh) return;
    meshes++;
    const geometry = node.geometry;
    triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  });
  assert.ok(meshes > 0, `${asset.name} must contain renderable meshes`);
  for (const name of asset.requiredNodes ?? []) assert.ok(gltf.scene.getObjectByName(name), `${asset.name} is missing model node ${name}`);
  if (asset.maxMeshes) assert.ok(meshes <= asset.maxMeshes, `${asset.name} exceeds its nearby-model draw-call target: ${meshes} meshes`);
  const runtimeHeight = size.y * (asset.scale ?? 1);
  assert.ok(Number.isFinite(runtimeHeight) && runtimeHeight >= asset.minHeight && runtimeHeight <= asset.maxHeight,
    `${asset.name} runtime height ${runtimeHeight.toFixed(2)} m is outside its expected world scale`);
  if (asset.minAnimations) assert.ok(gltf.animations.length >= asset.minAnimations, `${asset.name} is missing expected animation clips`);
  if (asset.maxAnimations) {
    assert.deepEqual(gltf.animations.map(clip => clip.name).sort(), [...asset.maxAnimations].sort(), `${asset.name} animation set changed`);
    assert.ok(gltf.animations.every(clip => clip.tracks.length > 0), `${asset.name} has a clip with no animation tracks`);
    if (asset.name === 'cave spider') {
      const bite = gltf.animations.find(clip => clip.name === 'Attack');
      for (const joint of ['ArmL', 'ArmR', 'Head']) {
        assert.ok(bite.tracks.some(track => track.name === `${joint}.quaternion` && track.times.length === 5),
          `cave spider must articulate ${joint} from windup through recovery`);
      }
    }
    const walk = gltf.animations.find(clip => clip.name === 'Walk');
    const animatedPivots = walk.tracks.map(track => gltf.scene.getObjectByName(track.name.split('.')[0])).filter(Boolean);
    assert.ok(animatedPivots.length > 0, `${asset.name} is missing an animated gameplay pivot`);
    const before = animatedPivots.map(pivot => pivot.quaternion.clone());
    const mixer = new THREE.AnimationMixer(gltf.scene);
    mixer.clipAction(walk).play();
    mixer.update(0.2);
    assert.ok(animatedPivots.some((pivot, index) => before[index].angleTo(pivot.quaternion) > 0.02), `${asset.name} walk clip does not move a gameplay pivot`);
  }
  if (asset.ground) assert.ok(bounds.min.y >= -0.03 && bounds.min.y <= 0.08, `${asset.name} foot baseline ${bounds.min.y.toFixed(3)} m is not grounded`);
  if (asset.maxTriangles) assert.ok(triangles <= asset.maxTriangles, `${asset.name} exceeds its mobile triangle budget: ${triangles}`);
  console.log(`${asset.name}: ${meshes} meshes, ${Math.round(triangles)} triangles, ${runtimeHeight.toFixed(2)} m, ground ${bounds.min.y.toFixed(3)} m, ${gltf.animations.length} working clips`);
}

const wolfBytes = await readFile('assets/CR_DireWolf/exports/CR_DireWolf.glb');
const wolfBuffer = wolfBytes.buffer.slice(wolfBytes.byteOffset, wolfBytes.byteOffset + wolfBytes.byteLength);
const wolf = await new Promise((resolve, reject) => loader.parse(wolfBuffer, '', resolve, reject));
for (const name of ['tail001_WOLF_FUR_LOD0', 'tail002_WOLF_FUR_LOD0']) {
  const tail = wolf.scene.getObjectByName(name);
  assert.ok(tail?.isMesh && !tail.isSkinnedMesh, `${name} must remain in its exported bind pose to avoid the detached-tail deformation`);
}
console.log('Model validation passed: all featured GLBs parse, fit world scale, and retain expected animations.');
