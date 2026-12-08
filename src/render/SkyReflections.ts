import * as THREE from 'three';

/** Filtered sky and ground lighting for the existing PBR materials. */
export function buildSkyReflections(renderer: THREE.WebGLRenderer) {
  const width = 128, height = 64;
  const pixels = new Uint8Array(width * height * 4);
  const sky = new THREE.Color(0x96b9d3);
  const horizon = new THREE.Color(0xdbc3a2);
  const ground = new THREE.Color(0x403f38);
  const color = new THREE.Color();
  for (let y = 0; y < height; y++) {
    const elevation = Math.cos((y + 0.5) * Math.PI / height);
    for (let x = 0; x < width; x++) {
      if (elevation > 0) color.copy(horizon).lerp(sky, Math.sqrt(elevation));
      else color.copy(horizon).lerp(ground, Math.sqrt(-elevation));
      const index = ((height - 1 - y) * width + x) * 4;
      pixels.set([color.r * 255, color.g * 255, color.b * 255, 255], index);
    }
  }
  const panorama = new THREE.DataTexture(pixels, width, height);
  panorama.mapping = THREE.EquirectangularReflectionMapping;
  panorama.minFilter = panorama.magFilter = THREE.LinearFilter;
  panorama.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  try { return generator.fromEquirectangular(panorama); }
  finally { panorama.dispose(); generator.dispose(); }
}
