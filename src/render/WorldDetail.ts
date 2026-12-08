import * as THREE from 'three';

export type DetailQuality = 'low' | 'medium' | 'high' | 'ultra';

interface DetailSet {
  readonly id: string;
  readonly size: number;
  readonly materials: Set<THREE.MeshStandardMaterial>;
  textures?: [THREE.Texture, THREE.Texture];
}

const active = new Map<string, DetailSet>();
let loading = Promise.resolve();

function prepareTexture(image: HTMLImageElement, size: number, isColor: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(size, image.width, image.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Optional detail map unavailable: ' + url));
    image.src = url;
  });
}

function apply(material: THREE.MeshStandardMaterial, [albedo, normal]: [THREE.Texture, THREE.Texture]) {
  material.map = albedo;
  material.normalMap = normal;
  material.normalScale.set(0.46, 0.46);
  material.needsUpdate = true;
}

export function useWorldDetail(material: THREE.MeshStandardMaterial, id: string, quality: DetailQuality = 'high') {
  if (typeof Image === 'undefined') return;
  // Each live material only pins its own region. Decode map pairs serially to bound
  // startup memory, and resize on upload so the full masters stay on disk.
  const touch = navigator.maxTouchPoints > 0 || /Android/i.test(navigator.userAgent);
  const size = quality === 'low' ? 256 : quality === 'medium' ? 512 : touch && quality !== 'ultra' ? 1024 : 2048;
  const key = `${id}:${size}`;
  let set = active.get(key);
  if (!set) {
    const resource: DetailSet = { id, size, materials: new Set() };
    active.set(key, resource);
    set = resource;
    loading = loading.then(async () => {
      if (!resource.materials.size) return;
      const albedo = prepareTexture(await loadImage(`./world-detail/${resource.id}-albedo.webp`), resource.size, true);
      try {
        if (!resource.materials.size) { albedo.dispose(); return; }
        const normal = prepareTexture(await loadImage(`./world-detail/${resource.id}-normal.webp`), resource.size, false);
        if (!resource.materials.size) { normal.dispose(); albedo.dispose(); return; }
        resource.textures = [albedo, normal];
        for (const target of resource.materials) apply(target, resource.textures);
      } catch {
        albedo.dispose();
      }
    }).catch(() => { /* Keep the procedural maps if local assets are unavailable. */ });
  }

  const resource = set;
  resource.materials.add(material);
  if (resource.textures) apply(material, resource.textures);
  const release = () => {
    material.removeEventListener('dispose', release);
    resource.materials.delete(material);
    if (!resource.materials.size) {
      active.delete(key);
      for (const texture of resource.textures ?? []) texture.dispose();
    }
  };
  material.addEventListener('dispose', release);
}
