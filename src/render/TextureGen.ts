import * as THREE from 'three';

export type SurfaceKind = 'skin' | 'fabric' | 'leather' | 'metal' | 'stone' | 'wood' | 'fur' | 'scales' | 'terrain' | 'water';
const finishes: Record<SurfaceKind, [number, number, number]> = {
  skin: [0.68, 0.12, 0.8], fabric: [0.91, 0.23, 1.3], leather: [0.71, 0.25, 0.9],
  metal: [0.45, 0.18, 0.46], stone: [0.88, 0.4, 1.1], wood: [0.73, 0.28, 0.85],
  fur: [0.85, 0.16, 1.1], scales: [0.61, 0.34, 1.2], terrain: [0.93, 0.38, 1.2],
  water: [0.47, 0.14, 0.2],
};

function hash(x: number, y: number, seed: number) {
  let n = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ seed) | 0;
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  return ((n ^ n >>> 15) >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number, cells: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let tx = x - ix, ty = y - iy;
  tx = tx * tx * (3 - 2 * tx);
  ty = ty * ty * (3 - 2 * ty);
  const a = hash(ix % cells, iy % cells, seed), b = hash((ix + 1) % cells, iy % cells, seed);
  const c = hash(ix % cells, (iy + 1) % cells, seed), d = hash((ix + 1) % cells, (iy + 1) % cells, seed);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, tx), THREE.MathUtils.lerp(c, d, tx), ty);
}

export function generateSurfaceMaps(kind: SurfaceKind, size = 128) {
  const [roughness, poreDepth, strength] = finishes[kind];
  const seed = [...kind].reduce((sum, char) => Math.imul(sum, 31) + char.charCodeAt(0), 0);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let elevation = 0;
    for (let octave = 0; octave < 5; octave++) {
      const cells = 4 * 2 ** octave;
      elevation += valueNoise(x * cells / size, y * cells / size, cells, seed + octave) * 0.55 ** octave;
    }
    const fine = hash(x, y, seed);
    const fibers = Math.sin((kind === 'wood' || kind === 'fabric' || kind === 'fur'
      ? x : y) * Math.PI * 64 / size + elevation * 5);
    height[y * size + x] = elevation + fibers * poreDepth * 0.19 + fine * poreDepth * 0.23;
  }
  const albedo = new Uint8Array(size * size * 4), normals = new Uint8Array(albedo.length);
  // R = ambient visibility, G = microfacet roughness. Both are sampled in linear space.
  const packed = new Uint8Array(albedo.length);
  const at = (x: number, y: number) => height[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const index = (y * size + x) * 4;
    const h = at(x, y);
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength * 4;
    const dy = (at(x, y - 1) - at(x, y + 1)) * strength * 4;
    const curvature = Math.max(0, (at(x-2,y) + at(x+2,y) + at(x,y-2) + at(x,y+2)) * 0.25 - h);
    const length = 127.5 / Math.hypot(dx, dy, 1);
    const color = THREE.MathUtils.clamp(177 + h * 59 - curvature * 28, 0, 255);
    albedo.set([color, color * (kind === 'wood' ? 0.92 : 0.99), color * (kind === 'wood' ? 0.81 : 0.96), 255], index);
    normals.set([127.5 + dx * length, 127.5 + dy * length, 127.5 + length, 255], index);
    packed.set([255 * Math.max(0.52, 1 - curvature * 2.7), 255 * THREE.MathUtils.clamp(roughness + (1-h)*0.19, 0.17, 1), 0, 255], index);
  }
  return { albedo, normals, packed, size };
}

const cached = new Map<SurfaceKind, [THREE.DataTexture, THREE.DataTexture, THREE.DataTexture]>();

export function finishSurface<T extends THREE.MeshStandardMaterial>(material: T, kind: SurfaceKind): T {
  let maps = cached.get(kind);
  if (!maps) {
    const { albedo, normals, packed, size } = generateSurfaceMaps(kind);
    maps = [albedo, normals, packed].map((bytes, index) => {
      const texture = new THREE.DataTexture(bytes, size, size);
      texture.colorSpace = index === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      return texture;
    }) as [THREE.DataTexture, THREE.DataTexture, THREE.DataTexture];
    cached.set(kind, maps);
  }
  material.map ??= maps[0];
  material.normalMap ??= maps[1];
  material.aoMap ??= maps[2];
  material.roughnessMap ??= maps[2];
  return material;
}

export async function exportSurfaceWebP(kind: SurfaceKind, size: 1024 | 2048) {
  const maps = generateSurfaceMaps(kind, size);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D no disponible.');
  const encode = (pixels: Uint8Array) => new Promise<Blob>((resolve, reject) => {
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels), size, size), 0, 0);
    canvas.toBlob(blob => blob && blob.type === 'image/webp' ? resolve(blob) : reject(new Error('WebP no disponible.')), 'image/webp', 0.94);
  });
  return { albedo: await encode(maps.albedo), normal: await encode(maps.normals), aoRoughness: await encode(maps.packed) };
}

export const terrainWetness = { value: 0 };

let landscapeNormals: THREE.DataTexture | undefined;
function landscapeAtlas() {
  if (landscapeNormals) return landscapeNormals;
  const size = 128;
  const atlas = new Uint8Array(size * size * 16);
  const kinds = ['fur', 'terrain', 'stone', 'fabric'] as const;
  kinds.forEach((kind, tile) => {
    const source = generateSurfaceMaps(kind, size).normals;
    for (let y = 0; y < size; y++) {
      const row = (Math.floor(tile / 2) * size + y) * size * 2 + tile % 2 * size;
      atlas.set(source.subarray(y * size * 4, (y + 1) * size * 4), row * 4);
    }
  });
  landscapeNormals = new THREE.DataTexture(atlas, size * 2, size * 2);
  landscapeNormals.generateMipmaps = true;
  landscapeNormals.minFilter = THREE.LinearMipmapLinearFilter;
  landscapeNormals.magFilter = THREE.LinearFilter;
  landscapeNormals.needsUpdate = true;
  return landscapeNormals;
}

export function blendTerrainLayers(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = shader => {
    shader.uniforms.landscapeNormals = { value: landscapeAtlas() };
    shader.uniforms.terrainWetness = terrainWetness;
    shader.vertexShader = 'varying vec3 surfacePosition; varying vec4 landscapeLayers;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        surfacePosition = position;
        float grade = 1.0 - abs(normal.y);
        float rock = smoothstep(0.095, 0.47, grade);
        float snow = smoothstep(189.0, 198.0, position.y) * (1.0-rock*0.74);
        float soil = (1.0-rock)*(1.0-snow)*smoothstep(0.28,0.78,
          sin(position.x*0.087)*cos(position.z*0.104)*0.5+0.5);
        landscapeLayers = vec4(max(0.0,1.0-rock-snow-soil), soil, rock, snow);
        landscapeLayers /= max(0.001,dot(landscapeLayers,vec4(1.0)));
      `);
    shader.fragmentShader = `uniform sampler2D landscapeNormals;
      uniform float terrainWetness;
      varying vec3 surfacePosition;
      varying vec4 landscapeLayers;
      vec3 layerNormal(vec2 uv,vec2 tile) {
        return texture2D(landscapeNormals,0.5*(tile+mix(vec2(0.012),vec2(0.988),fract(uv)))).xyz*2.0-1.0;
      }
      float surfaceSoak(vec2 p) {
        float pool=sin(p.x*0.29+cos(p.y*0.38))*sin(p.y*0.27);
        return terrainWetness*smoothstep(0.48,0.87,pool)*landscapeLayers.y;
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 layerColor = vec3(0.88,0.94,0.79) * landscapeLayers.x + vec3(0.83,0.72,0.60)*landscapeLayers.y +
        vec3(0.88,0.86,0.85)*landscapeLayers.z + vec3(1.06,1.08,1.13)*landscapeLayers.w;
      diffuseColor.rgb *= layerColor*(1.0-surfaceSoak(surfacePosition.xz)*0.23);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor,0.19,surfaceSoak(surfacePosition.xz)*0.86);
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      #ifdef USE_NORMALMAP_TANGENTSPACE
        vec2 tileUV=surfacePosition.xz*0.27;
        vec3 blend=layerNormal(tileUV,vec2(0,0))*landscapeLayers.x
          +layerNormal(tileUV,vec2(1,0))*landscapeLayers.y
          +layerNormal(tileUV,vec2(0,1))*landscapeLayers.z
          +layerNormal(tileUV,vec2(1,1))*landscapeLayers.w;
        normal=normalize(normal+0.27*(tbn*vec3(blend.xy,0.0)));
      #endif
    `);
  };
  material.customProgramCacheKey = () => 'terrain-layers-pbr-v1';
}
