import * as THREE from 'three';

export const skyWeather = {
  direction: new THREE.Vector3(0.35, 0.8, 0.45).normalize(),
  horizon: new THREE.Color(0xdbc3a2),
  zenith: new THREE.Color(0x548ac0),
  cover: 0.2,
  daylight: 1,
  elapsed: 0,
};

export function proceduralSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      sunDirection: { value: skyWeather.direction }, horizon: { value: skyWeather.horizon },
      zenith: { value: skyWeather.zenith }, cover: { value: 0.2 }, daylight: { value: 1 },
      time: { value: 0 },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 sunDirection;
      uniform vec3 horizon;
      uniform vec3 zenith;
      uniform float cover, daylight, time;
      varying vec3 direction;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        vec2 u=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.0),u.x),u.y);
      }
      float fbm(vec2 p) {
        float sum=0.0, a=0.5;
        for(int i=0; i<4; i++) { sum += noise(p)*a; p=p*2.03+vec2(12.0,4.0); a*=0.5; }
        return sum;
      }
      void main() {
        vec3 ray = normalize(direction);
        float height = max(0.0, ray.y);
        float sun = max(0.0, dot(ray, sunDirection));
        float scattering = (0.55+0.45*sun*sun)*exp(-height*4.0);
        vec3 color=mix(horizon, zenith, sqrt(height));
        color += horizon * scattering * daylight * 0.28;
        vec2 spherical=vec2(atan(ray.z,ray.x)*0.15915+0.5, asin(clamp(ray.y,-1.0,1.0))*0.31831+0.5);
        vec2 stars=spherical*vec2(850.0,430.0);
        float rank=hash(floor(stars));
        vec2 point=vec2(hash(floor(stars)+3.0),hash(floor(stars)+13.0))*0.66+0.17;
        float stellar=(1.0-smoothstep(0.015,0.15,length(fract(stars)-point)))*step(0.985,rank);
        float band=exp(-abs(ray.y*0.73+ray.z*0.62-ray.x*0.27)*18.0)*fbm(spherical*40.0);
        color += (stellar*(0.65+0.30*sin(time*1.6+rank*1400.0)) + band*0.19)
          * vec3(0.59,0.68,0.87) * (1.0-daylight) * smoothstep(0.01,0.11,height);
        vec2 clouds=ray.xz / max(0.14, height + 0.16) * 2.65 + vec2(time*0.009, time*0.004);
        float density=smoothstep(0.61-cover*0.34,0.76-cover*0.24,fbm(clouds))*smoothstep(0.01,0.13,height);
        vec3 cloudColor=mix(vec3(0.055,0.076,0.125),mix(vec3(0.53,0.56,0.59),vec3(0.94,0.90,0.82),sun),daylight);
        color=mix(color, cloudColor, density*0.84);
        color+=vec3(1.0,0.72,0.41)*(pow(sun,75.0)*0.31+smoothstep(0.9995,0.99992,sun)*8.0)
          * daylight * (1.0-density*0.85) * step(0.0,sunDirection.y);
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(410, 24, 16), material);
  sky.name = 'procedural-atmosphere';
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  return sky;
}


/** Filtered sky and ground lighting for the existing PBR materials. */
export function buildSkyReflections(renderer: THREE.WebGLRenderer) {
  const width = 128, height = 64;
  const pixels = new Uint8Array(width * height * 4);
  const sky = skyWeather.zenith;
  const horizon = skyWeather.horizon;
  const ground = new THREE.Color(0x403f38);
  const color = new THREE.Color();
  const bright = new THREE.Color(1, 0.76, 0.48);
  for (let y = 0; y < height; y++) {
    const elevation = Math.cos((y + 0.5) * Math.PI / height);
    for (let x = 0; x < width; x++) {
      if (elevation > 0) color.copy(horizon).lerp(sky, Math.sqrt(elevation));
      else color.copy(horizon).lerp(ground, Math.sqrt(-elevation));
      const index = ((height - 1 - y) * width + x) * 4;
      const azimuth = ((x + 0.5) / width - 0.5) * Math.PI * 2;
      const horizontal = Math.sqrt(1 - elevation * elevation);
      const cosine = horizontal * (Math.cos(azimuth) * skyWeather.direction.x +
        Math.sin(azimuth) * skyWeather.direction.z) + elevation * skyWeather.direction.y;
      const light = Math.max(0, cosine) ** 96 * skyWeather.daylight * (1 - skyWeather.cover * 0.75);
      color.r += bright.r * light;
      color.g += bright.g * light;
      color.b += bright.b * light;
      pixels.set([Math.min(1, color.r) * 255, Math.min(1, color.g) * 255, Math.min(1, color.b) * 255, 255], index);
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
