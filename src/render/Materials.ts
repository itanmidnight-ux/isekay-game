import { finishSurface, type SurfaceKind } from './TextureGen';
import * as THREE from 'three';

let gradient: THREE.DataTexture | null = null;
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  // Enhanced 16-step toon gradient for anime look
  const data = new Uint8Array(16 * 4);
  for (let i = 0; i < 16; i++) {
    const v = Math.round(20 + i * 14);
    data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v; data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, 16, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  gradient = tex;
  return tex;
}

/** Enhanced procedural detail texture with multiple layers: grain, pores, micro-scratches */
let detailTex: THREE.CanvasTexture | null = null;
export function surfaceDetail(): THREE.CanvasTexture {
  if (detailTex) return detailTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const image = g.createImageData(256, 256);
  let seed = 918273;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4;
    // Multi-octave noise for realistic surface
    const n1 = (rnd() - 0.5) * 18;
    const n2 = (rnd() - 0.5) * 8;
    const pore = rnd() > 0.992 ? -35 : 0;
    const scratch = rnd() > 0.998 ? (rnd() > 0.5 ? 25 : -25) : 0;
    const v = Math.max(180, Math.min(255, Math.round(240 + n1 + n2 + pore + scratch)));
    image.data[i] = v; image.data[i + 1] = v; image.data[i + 2] = v; image.data[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  detailTex = new THREE.CanvasTexture(c);
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.repeat.set(4, 4);
  detailTex.anisotropy = 4;
  detailTex.colorSpace = THREE.SRGBColorSpace;
  return detailTex;
}

/** Tileable tangent-space normal maps for common materials. */
const detailCache = new Map<string, THREE.CanvasTexture>();
export function getDetailTexture(type: 'skin' | 'fabric' | 'leather' | 'metal' | 'stone' | 'wood' | 'fur' | 'scales' | 'terrain' | 'water'): THREE.CanvasTexture {
  if (detailCache.has(type)) return detailCache.get(type)!;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const height = new Float32Array(256 * 256);
  let seed = type.split('').reduce((a, b) => a * 31 + b.charCodeAt(0), 12345);
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const grain = (rnd() - 0.5) * 0.14;
    const pores = rnd() > 0.995 ? -0.4 : 0;
    let pattern = 0;
    if (type === 'wood') pattern = Math.sin(y * 0.16 + Math.sin(x * 0.035) * 2.2) * 0.42;
    else if (type === 'stone') {
      const mortar = Math.min(x % 64, 63 - (x % 64), y % 48, 47 - (y % 48));
      pattern = (mortar < 2.5 ? -0.55 : Math.sin(x * 0.19) * Math.sin(y * 0.17) * 0.12);
    } else if (type === 'fabric') pattern = (Math.sin(x * 0.78) * Math.cos(y * 0.78)) * 0.2;
    else if (type === 'fur') pattern = Math.sin(x * 0.12 + Math.sin(y * 0.035) * 3) * 0.28;
    else if (type === 'scales') pattern = Math.max(0, Math.cos(x * 0.24) * Math.cos(y * 0.24)) * 0.3;
    else if (type === 'leather') pattern = Math.sin(x * 0.08) * Math.sin(y * 0.07) * 0.14;
    else if (type === 'skin') pattern = Math.sin(x * 0.055) * Math.cos(y * 0.05) * 0.06;
    else if (type === 'metal') pattern = Math.sin(x * 0.05 + y * 0.013) * 0.18;
    else if (type === 'water') {
      const u = x * Math.PI * 2 / 256, v = y * Math.PI * 2 / 256;
      pattern = Math.sin(3 * u + 8 * v + 1.6 * Math.sin(2 * u - 3 * v)) * 0.36
        + Math.sin(7 * u - 5 * v) * 0.19;
    } else if (type === 'terrain') pattern = Math.sin(x * 0.09 + Math.sin(y * 0.035) * 2) * 0.11 + Math.cos(y * 0.075 + Math.sin(x * 0.04) * 2) * 0.10;
    height[y * 256 + x] = pattern + grain + pores;
  }
  const image = g.createImageData(256, 256);
  const strength = type === 'stone' || type === 'scales' ? 0.95 : type === 'terrain' ? 0.28 : 0.58;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4;
    const hL = height[y * 256 + ((x + 255) & 255)], hR = height[y * 256 + ((x + 1) & 255)];
    const hD = height[((y + 255) & 255) * 256 + x], hU = height[((y + 1) & 255) * 256 + x];
    const nx = (hL - hR) * strength, ny = (hD - hU) * strength;
    const inv = 1 / Math.hypot(nx, ny, 1);
    image.data[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
    image.data[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
    image.data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
    image.data[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(type === 'wood' ? 2 : 4, type === 'wood' ? 5 : 4);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  detailCache.set(type, tex);
  return tex;
}

const matCache = new Map<string, THREE.Material>();

export function toon(color: number, opts: { emissive?: number; transparent?: boolean; opacity?: number; side?: THREE.Side; flat?: boolean } = {}): THREE.MeshToonMaterial {
  const key = 't' + color + JSON.stringify(opts);
  if (matCache.has(key)) return matCache.get(key) as THREE.MeshToonMaterial;
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
    emissive: opts.emissive ?? 0x000000,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
  if ('flatShading' in m) (m as THREE.MeshToonMaterial & { flatShading: boolean }).flatShading = !!opts.flat;
  if (opts.transparent) m.depthWrite = false;
  matCache.set(key, m);
  return m;
}

export function standard(color: number, opts: THREE.MeshStandardMaterialParameters = {}) {
  return finishSurface(new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...opts }), 'terrain');
}

export function outlineMaterial(color = 0x0d0a14, thickness = 0.03) {
  return new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
}

/** Radial soft sprite used for particles, glow and decals. */
let softTex: THREE.Texture | null = null;
export function softCircle(): THREE.Texture {
  if (softTex) return softTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  return softTex;
}

let sparkTex: THREE.Texture | null = null;
export function spark(): THREE.Texture {
  if (sparkTex) return sparkTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.translate(32, 32);
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    g.moveTo(0, 0); g.lineTo(6, 6); g.lineTo(0, 30); g.lineTo(-6, 6);
    g.closePath();
  }
  g.fill();
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, 22);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(0, 0, 22, 0, Math.PI * 2); g.fill();
  sparkTex = new THREE.CanvasTexture(c);
  return sparkTex;
}

const paletteCache = new Map<string, THREE.Color>();
export function col(hex: number) {
  const k = '' + hex;
  let c = paletteCache.get(k);
  if (!c) { c = new THREE.Color(hex); paletteCache.set(k, c); }
  return c;
}

export function glowSprite(color: number, size = 1, opacity = 1): THREE.Sprite {
  const m = new THREE.SpriteMaterial({
    map: softCircle(), color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

export function makeTextTexture(text: string, color = '#ffffff', size = 64): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.font = `700 ${size}px "Trebuchet MS", system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.85)';
  g.strokeText(text, 256, 64);
  g.fillStyle = color;
  g.fillText(text, 256, 64);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

/** Add a simple inverted-hull outline to a mesh (anime style). */
export function addOutline(mesh: THREE.Mesh, thickness = 0.02, color = 0x120e1c) {
  const o = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
  o.scale.setScalar(1 + thickness);
  o.userData.isOutline = true;
  mesh.add(o);
  return o;
}

/** PBR Materials for realistic rendering */
export function createPBRMaterial(params: {
  color: number;
  roughness?: number;
  metalness?: number;
  normalMap?: THREE.Texture;
  aoMap?: THREE.Texture;
  emissive?: number;
  emissiveIntensity?: number;
  surfaceKind?: SurfaceKind;
  transparent?: boolean;
  opacity?: number;
}): THREE.MeshStandardMaterial {
  return finishSurface(new THREE.MeshStandardMaterial({
    color: params.color,
    roughness: params.roughness ?? 0.7,
    metalness: params.metalness ?? 0.1,
    normalMap: params.normalMap,
    aoMap: params.aoMap,
    emissive: new THREE.Color(params.emissive ?? 0x000000),
    emissiveIntensity: params.emissiveIntensity ?? 0,
    transparent: params.transparent ?? false,
    opacity: params.opacity ?? 1,
    envMapIntensity: 1.0,
  }), params.surfaceKind ?? 'terrain');
}

/** Material presets for common surface types */
export const PBRPresets = {
  skin: (color: number) => createPBRMaterial({ surfaceKind: 'skin', color, roughness: 0.85, metalness: 0.02, emissive: 0x110808, emissiveIntensity: 0.15 }),
  fabric: (color: number) => createPBRMaterial({ surfaceKind: 'fabric', color, roughness: 0.95, metalness: 0.0, normalMap: getDetailTexture('fabric') }),
  leather: (color: number) => createPBRMaterial({ surfaceKind: 'leather', color, roughness: 0.7, metalness: 0.05, normalMap: getDetailTexture('leather') }),
  metal: (color: number) => createPBRMaterial({ surfaceKind: 'metal', color, roughness: 0.3, metalness: 0.9, normalMap: getDetailTexture('metal') }),
  gold: (color: number) => createPBRMaterial({ color: 0xc08a4a, roughness: 0.2, metalness: 1.0, emissive: 0x332200, emissiveIntensity: 0.3 }),
  stone: (color: number) => createPBRMaterial({ surfaceKind: 'stone', color, roughness: 0.9, metalness: 0.05, normalMap: getDetailTexture('stone') }),
  wood: (color: number) => createPBRMaterial({ surfaceKind: 'wood', color, roughness: 0.85, metalness: 0.0, normalMap: getDetailTexture('wood') }),
  fur: (color: number) => createPBRMaterial({ color, roughness: 0.8, metalness: 0.0, normalMap: getDetailTexture('fur') }),
  scales: (color: number) => createPBRMaterial({ color, roughness: 0.5, metalness: 0.2, normalMap: getDetailTexture('scales') }),
  eye: (color: number) => createPBRMaterial({ color, roughness: 0.1, metalness: 0.0, emissive: color, emissiveIntensity: 2.0, transparent: true, opacity: 0.95 }),
  magic: (color: number) => createPBRMaterial({ color, roughness: 0.2, metalness: 0.5, emissive: color, emissiveIntensity: 1.5, transparent: true, opacity: 0.85 }),
} as const;

/** Enhanced outline with multi-pass support */
export function addAnimeOutline(mesh: THREE.Mesh, thickness = 0.025, color = 0x0d0814, intensity = 1.0) {
  const outlineGeom = mesh.geometry.clone();
  // Slightly push vertices along normals for thick outline
  const pos = outlineGeom.getAttribute('position');
  const norm = outlineGeom.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
    pos.setXYZ(i, pos.getX(i) + nx * thickness, pos.getY(i) + ny * thickness, pos.getZ(i) + nz * thickness);
  }
  const outlineMat = new THREE.MeshBasicMaterial({
    color, side: THREE.BackSide, transparent: true, opacity: intensity,
    depthWrite: false, depthTest: true,
  });
  const outline = new THREE.Mesh(outlineGeom, outlineMat);
  outline.userData.isAnimeOutline = true;
  mesh.add(outline);
  return outline;
}

/** Add subsurface scattering approximation for skin */
export function addSSS(mesh: THREE.Mesh, thickness = 0.05, scatterColor = 0xff8866) {
  const sssMat = new THREE.MeshStandardMaterial({
    color: scatterColor,
    roughness: 0.9,
    metalness: 0.0,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const sssGeom = mesh.geometry.clone();
  const pos = sssGeom.getAttribute('position');
  const norm = sssGeom.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
    pos.setXYZ(i, pos.getX(i) - nx * thickness, pos.getY(i) - ny * thickness, pos.getZ(i) - nz * thickness);
  }
  const sss = new THREE.Mesh(sssGeom, sssMat);
  sss.userData.isSSS = true;
  mesh.add(sss);
  return sss;
}

/** Create a weapon trail effect */
export function createWeaponTrail(color: number, length = 1.2): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(0.08, length, 1, 8);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const trail = new THREE.Mesh(geo, mat);
  trail.userData.isTrail = true;
  trail.userData.trailLength = length;
  return trail;
}

/** Seamless stone courses in world space. A tile covers two metres on each axis. */
export function masonryMaterial(color = 0xffffff, vertexColors = false) {
  if (!masonryMaps) masonryMaps = createMasonryMaps();
  return finishSurface(new THREE.MeshStandardMaterial({
    color, vertexColors, map: masonryMaps.color, normalMap: masonryMaps.normal,
    normalScale: new THREE.Vector2(0.65, 0.65), roughness: 0.92,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }), 'stone');
}

let masonryMaps: { color: THREE.DataTexture; normal: THREE.DataTexture } | undefined;

function createMasonryMaps() {
  const size = 256;
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(albedo.length);
  const noise = (x: number, y: number) => ((Math.imul(x + 371, 374761393) ^ Math.imul(y + 53, 668265263)) >>> 0) / 4294967295;
  for (let y = 0; y < size; y++) {
    const row = y >> 5;
    for (let x = 0; x < size; x++) {
      const shifted = (x + (row % 2) * 32) & 255;
      const column = shifted >> 6;
      const u = shifted % 64, v = y % 32;
      const wear = Math.sin(u / 6) * Math.cos(v / 7) + (noise(x, y) - 0.5) * 2;
      const edge = Math.min(u, 63 - u, v, 31 - v) + wear;
      const stone = THREE.MathUtils.smoothstep(edge, 0.5, 5);
      const shade = 158 + 42 * noise(column, row) + wear * 9;
      const index = y * size + x;
      height[index] = stone * 0.85 + wear * 0.032;
      albedo.set([92 + stone * (shade - 92), 88 + stone * (shade - 95), 83 + stone * (shade - 98), 255], index * 4);
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = height[y * size + ((x - 1) & 255)] - height[y * size + ((x + 1) & 255)];
    const dy = height[((y - 1) & 255) * size + x] - height[((y + 1) & 255) * size + x];
    const length = Math.hypot(dx, dy, 1);
    normal.set([128 + 127 * dx / length, 128 + 127 * dy / length, 128 + 127 / length, 255], (y * size + x) * 4);
  }
  function texture(bytes: Uint8Array, colorSpace: string) {
    const map = new THREE.DataTexture(bytes, size, size);
    map.colorSpace = colorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
  }
  return { color: texture(albedo, THREE.SRGBColorSpace), normal: texture(normal, THREE.NoColorSpace) };
}

/** Project UVs in metres using the dominant face axis. */
export function applyMasonryUV(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(normals.getX(i)), y = Math.abs(normals.getY(i)), z = Math.abs(normals.getZ(i));
    uv[i * 2] = (x > y && x > z ? position.getZ(i) : position.getX(i)) / 2;
    uv[i * 2 + 1] = (y >= x && y >= z ? -position.getZ(i) : position.getY(i)) / 2;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

let plankAlbedo: THREE.DataTexture | undefined;
/** Shared seamless oak boards. One tile spans two metres in world UVs. */
export function oakPlanks() {
  if (plankAlbedo) return plankAlbedo;
  const size = 128, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const board = x >> 4, seam = x % 16 === 0 || (y + board * 37) % 128 === 0;
    const grain = Math.sin(2 * Math.PI * (x * 0.09375 + 0.2 * Math.sin(y * Math.PI / 32))) * 7;
    const variation = (board * 17 % 19) - 9;
    const value = seam ? 57 : 160 + grain + variation;
    pixels.set([value, value * 0.82, value * 0.66, 255], (y * size + x) * 4);
  }
  plankAlbedo = new THREE.DataTexture(pixels, size, size);
  plankAlbedo.colorSpace = THREE.SRGBColorSpace;
  plankAlbedo.wrapS = plankAlbedo.wrapT = THREE.RepeatWrapping;
  plankAlbedo.magFilter = THREE.LinearFilter;
  plankAlbedo.minFilter = THREE.LinearMipmapLinearFilter;
  plankAlbedo.generateMipmaps = true;
  plankAlbedo.needsUpdate = true;
  return plankAlbedo;
}
