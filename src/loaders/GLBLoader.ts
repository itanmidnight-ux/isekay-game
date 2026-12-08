/// <reference types="vite/client" />
import { finishSurface } from '../render/TextureGen';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getDetailTexture } from '../render/Materials';

export interface LoadedGLB {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  mixer: THREE.AnimationMixer | null;
  originalSkeleton: THREE.Skeleton | null;
}

export interface GLBAssetConfig {
  path: string;
  scale?: number;
  tint?: THREE.ColorRepresentation;
  tintStrength?: number;
  animationMap?: Record<string, string>; // internal name -> clip name
  defaultAnimation?: string;
  castingShadows?: boolean;
  receivingShadows?: boolean;
}

const gltfLoader = new GLTFLoader();
// Vite embeds these URLs in the standalone build. Android's file origin and
// offline browsers can load them without fetching from the filesystem.
const modelUrls = import.meta.env ? import.meta.glob<string>('/assets/*/exports/*.glb', {
  eager: true, query: '?inline', import: 'default',
}) : {};

const cache = new Map<string, LoadedGLB>();
const pending = new Map<string, Promise<LoadedGLB>>();

export async function loadGLB(config: GLBAssetConfig): Promise<LoadedGLB> {
  const cacheKey = config.path;
  if (cache.has(cacheKey)) {
    const cached = cache.get(cacheKey)!;
    return cloneGLB(cached, config);
  }
  let task = pending.get(cacheKey);
  if (!task) {
    task = gltfLoader.loadAsync(modelUrls[`/${config.path}`] ?? config.path).then(gltf => {
      const scene = gltf.scene;
      scene.traverse(node => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = config.castingShadows ?? true;
        mesh.receiveShadow = config.receivingShadows ?? true;
        if (Array.isArray(mesh.material)) mesh.material.forEach(configureAssetMaterial);
        else if (mesh.material) configureAssetMaterial(mesh.material);
      });
      const animations = gltf.animations || [];
      const mixer = animations.length > 0 ? new THREE.AnimationMixer(scene) : null;
      let originalSkeleton: THREE.Skeleton | null = null;
      scene.traverse(node => {
        const skinned = node as THREE.SkinnedMesh;
        if (skinned.isSkinnedMesh && skinned.skeleton) originalSkeleton = skinned.skeleton;
      });
      const loaded: LoadedGLB = { scene, animations, mixer, originalSkeleton };
      cache.set(cacheKey, loaded);
      return loaded;
    }).finally(() => pending.delete(cacheKey));
    pending.set(cacheKey, task);
  }
  const loaded = await task;
  return cloneGLB(loaded, config);
}

function configureAssetMaterial(material: THREE.Material) {
  material.side = THREE.DoubleSide;
  if (material instanceof THREE.MeshStandardMaterial) {
    const name = material.name.toLowerCase();
    const detail = /fur|muzzle/.test(name) ? 'fur'
      : /skin/.test(name) ? 'skin'
        : /leather/.test(name) ? 'leather'
          : /steel|metal|gold|brass|blue/.test(name) ? 'metal'
            : /wood|oak|walnut/.test(name) ? 'wood'
              : /plume|fabric|cloth/.test(name) ? 'fabric'
                : /stone|limestone|terracotta|tile/.test(name) ? 'stone' : undefined;
    if (detail && !material.normalMap) {
      material.normalMap = getDetailTexture(detail);
      material.normalScale.set(0.16, 0.16);
    }
    finishSurface(material, detail ?? 'leather');
  }
  material.needsUpdate = true;
}

function cloneGLB(source: LoadedGLB, config: GLBAssetConfig): LoadedGLB {
  const clonedScene = cloneSkeleton(source.scene) as THREE.Group;
  if (config.scale) clonedScene.scale.setScalar(config.scale);
  if (config.tint !== undefined) tintGLBModel(clonedScene, config.tint, config.tintStrength);
  const clonedAnimations = source.animations.map(clip => clip.clone());
  const clonedMixer = source.mixer ? new THREE.AnimationMixer(clonedScene) : null;

  let clonedSkeleton: THREE.Skeleton | null = null;
  clonedScene.traverse((node) => {
    const skinned = node as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh && skinned.skeleton) {
      clonedSkeleton = skinned.skeleton;
    }
  });

  return { scene: clonedScene, animations: clonedAnimations, mixer: clonedMixer, originalSkeleton: clonedSkeleton };
}

/** Tint one cloned model without mutating cached GLTF materials or other instances. */
export function tintGLBModel(scene: THREE.Object3D, tint: THREE.ColorRepresentation, strength = 0.2) {
  const mix = THREE.MathUtils.clamp(strength, 0, 1);
  if (mix === 0) return;
  const color = new THREE.Color(tint);
  const clonedMaterials = new Map<THREE.Material, THREE.Material>();
  scene.traverse(node => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const tintMaterial = (material: THREE.Material) => {
      let copy = clonedMaterials.get(material);
      if (!copy) {
        copy = material.clone();
        const colored = copy as THREE.Material & { color?: THREE.Color };
        colored.color?.lerp(color, mix);
        copy.needsUpdate = true;
        clonedMaterials.set(material, copy);
      }
      return copy;
    };
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(tintMaterial)
      : tintMaterial(mesh.material);
  });
  scene.userData.isolatedAssetMaterials = [...clonedMaterials.values()];
}

/** Releases per-instance palette copies while retaining shared GLTF geometry/materials. */
export function disposeTintedGLBMaterials(scene: THREE.Object3D) {
  const materials = scene.userData.isolatedAssetMaterials;
  if (!Array.isArray(materials)) return;
  for (const material of materials) if (material instanceof THREE.Material) material.dispose();
  delete scene.userData.isolatedAssetMaterials;
}

export function playAnimation(mixer: THREE.AnimationMixer | null, animations: THREE.AnimationClip[], name: string, loop: THREE.AnimationActionLoopStyles = THREE.LoopRepeat, crossfade = 0.15): THREE.AnimationAction | null {
  if (!mixer || animations.length === 0) return null;
  const clip = animations.find(a => a.name === name) || animations[0];
  const action = mixer.clipAction(clip);
  action.setLoop(loop, Infinity);
  action.clampWhenFinished = loop === THREE.LoopOnce;
  // AnimationMixer doesn't have existingAction; track current action externally
  action.fadeIn(crossfade).play();
  return action;
}

export function stopAnimation(mixer: THREE.AnimationMixer | null, action: THREE.AnimationAction | null, fadeOut = 0.1) {
  if (!mixer || !action) return;
  action.fadeOut(fadeOut);
}

export function updateMixers(delta: number, ...mixers: (THREE.AnimationMixer | null)[]) {
  for (const mixer of mixers) if (mixer) mixer.update(delta);
}

export function disposeGLB(glb: LoadedGLB) {
  glb.scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach(m => m.dispose());
      } else {
        mesh.material?.dispose();
      }
    }
  });
}

export const GLB_ASSETS = {
  guildGuard: { path: 'assets/CH_GuildGuard/exports/CH_GuildGuard.glb', scale: 0.78, animationMap: { idle: 'Idle', walk: 'Walk', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  direWolf: { path: 'assets/CR_DireWolf/exports/CR_DireWolf.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  goblinRaider: { path: 'assets/Creatures/exports/GoblinRaider.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  orcWarrior: { path: 'assets/Creatures/exports/OrcWarrior.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  skeletonWarrior: { path: 'assets/Creatures/exports/SkeletonWarrior.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  elfRanger: { path: 'assets/Creatures/exports/ElfRanger.glb', scale: 1.15, animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  dwarfSmith: { path: 'assets/Creatures/exports/DwarfSmith.glb', scale: 0.9, animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  demonKnight: { path: 'assets/Creatures/exports/DemonKnight.glb', scale: 1.1, animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  greenSlime: { path: 'assets/Creatures/exports/SlimeGreen.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  caveSpider: { path: 'assets/Creatures/exports/CaveSpider.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  stoneGolem: { path: 'assets/Creatures/exports/StoneGolem.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  youngDragon: { path: 'assets/Creatures/exports/YoungDragon.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  demonLord: { path: 'assets/Creatures/exports/DemonLord.glb', scale: 0.5, animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  wildBoar: { path: 'assets/Creatures/exports/WildBoar.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  stormEagle: { path: 'assets/Creatures/exports/StormEagle.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  caveBear: { path: 'assets/Creatures/exports/CaveBear.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  nightPanther: { path: 'assets/Creatures/exports/NightPanther.glb', animationMap: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Attack', hit: 'Hit', death: 'Death' } },
  guildHouse: { path: 'assets/AR_GuildHouse/exports/AR_GuildHouse.glb', scale: 1.0, castingShadows: true, receivingShadows: true },
} as const;
