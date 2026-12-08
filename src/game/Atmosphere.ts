import { proceduralSky, skyWeather } from '../render/SkyReflections';
import * as THREE from 'three';
import type { RegionDef } from '../data/types';
import { hash, mulberry32, clamp } from '../core/MathUtils';
import type { AudioSystem } from '../systems/Audio';

export const REAL_SECONDS_PER_GAME_HOUR = (15 * 60) / 12;
export const REAL_SECONDS_PER_WORLD_DAY = REAL_SECONDS_PER_GAME_HOUR * 24;
export const WEATHER_SLOT_SECONDS = 240;

export function advanceWorldClock(hour: number, dt: number) {
  const total = Math.max(0, hour) + Math.max(0, dt) / REAL_SECONDS_PER_GAME_HOUR;
  return { hour: total % 24, days: Math.floor(total / 24) };
}

export function solarLightState(hour: number) {
  const normalized = ((hour % 24) + 24) % 24;
  const angle = (normalized - 6) / 12 * Math.PI;
  const elevation = Math.sin(angle);
  const smooth = (v: number) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
  const daylight = smooth((elevation + 0.04) / 0.48);
  const night = 1 - smooth((elevation + 0.22) / 0.42);
  const horizon = 1 - smooth((elevation + 0.05) / 0.55);
  return {
    angle, elevation, daylight, night, horizon,
    sunIntensity: elevation > 0 ? 2.7 * smooth(elevation / 0.34) : 0,
    moonIntensity: 0.22 * night,
  };
}

function weatherWeight(key: string) {
  return key === 'clear' ? 44 : key === 'rain' ? 25 : key === 'storm' ? 11
    : key === 'fog' ? 13 : key === 'snow' ? 20 : key === 'magic_storm' ? 8 : 10;
}

function weatherForSlot(region: RegionDef, slot: number): string {
  const choices = region.weather.length ? region.weather : ['clear'];
  const available = choices.filter(key => typeof key === 'string');
  const total = available.reduce((sum, key) => sum + weatherWeight(key), 0);
  let roll = hash(`${region.id}:weather:${slot}`) % Math.max(1, total);
  for (const key of available) {
    roll -= weatherWeight(key);
    if (roll < 0) return key;
  }
  return available[0] ?? 'clear';
}

export function weatherAt(region: RegionDef, elapsedSeconds: number) {
  const safeTime = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  const slot = Math.floor(safeTime / WEATHER_SLOT_SECONDS);
  const key = weatherForSlot(region, slot);
  const previous = slot > 0 ? weatherForSlot(region, slot - 1) : key;
  const transition = slot === 0 ? 1 : clamp((safeTime - slot * WEATHER_SLOT_SECONDS) / 24, 0, 1);
  return { key, previous, transition, slot };
}

function rainAmount(key: string) {
  return key === 'rain' ? 0.66 : key === 'storm' ? 1 : key === 'magic_storm' ? 0.82 : key === 'snow' ? 0.55 : 0;
}

function cloudAmount(key: string) {
  return key === 'clear' ? 0.27 : key === 'rain' ? 0.78 : key === 'storm' ? 0.96
    : key === 'magic_storm' ? 0.98 : key === 'snow' ? 0.86 : key === 'fog' ? 0.76 : 0.55;
}

interface CloudPuff { x: number; z: number; y: number; sx: number; sy: number; sz: number; phase: number; }
interface AtmosphereUpdate {
  dt: number;
  hour: number;
  elapsed: number;
  region: RegionDef;
  player: THREE.Vector3;
  indoors?: boolean;
  dungeon?: { background: number; fog: number; density: number };
}

/** Lightweight mobile sky, weather, and sun/moon lighting. */
export class WorldAtmosphere {
  private readonly moon: THREE.DirectionalLight;
  private readonly sunDisc: THREE.Mesh;
  private readonly dome = proceduralSky();
  private readonly useDome: boolean;
  private readonly moonDisc: THREE.Mesh;
  private readonly lightning: THREE.PointLight;
  private readonly bolt: THREE.Line;
  private readonly boltAttribute: THREE.BufferAttribute;
  private readonly cloudLayer: THREE.InstancedMesh;
  private readonly cloudMaterial: THREE.MeshLambertMaterial;
  private readonly cloudPuffs: CloudPuff[] = [];
  private readonly rain: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly rainPositions: Float32Array;
  private readonly snow: THREE.Points;
  private readonly snowPositions: Float32Array;
  private readonly rainCount: number;
  private cloudCover = 0.27;
  private precipitation = 0;
  private lightningLife = 0;
  private thunderDelay = -1;
  private lastLightningSlot = -1;
  private lastElapsed = 0;
  private readonly scratch = new THREE.Object3D();
  private readonly skyColor = new THREE.Color();
  private readonly dawnColor = new THREE.Color(0xf2a078);
  private readonly dayColor = new THREE.Color(0x8db9df);
  private readonly nightColor = new THREE.Color(0x081126);
  private readonly fogColor = new THREE.Color();
  private readonly overcastColor = new THREE.Color(0x687588);
  private readonly sunDay = new THREE.Color(0xffefd0);
  private readonly sunDawn = new THREE.Color(0xff965b);
  private readonly wind = new THREE.Vector2(0.7, 0.3);

  constructor(
    private readonly scene: THREE.Scene,
    private readonly sun: THREE.DirectionalLight,
    private readonly sky: THREE.HemisphereLight,
    private readonly audio: AudioSystem,
    quality: 'low' | 'medium' | 'high' | 'ultra',
  ) {
    this.useDome = quality !== 'low';
    const random = mulberry32(0x15a17);
    const clusters = quality === 'low' ? 7 : quality === 'medium' ? 10 : quality === 'ultra' ? 18 : 14;
    this.cloudMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
    this.cloudLayer = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), this.cloudMaterial, clusters * 3);
    this.cloudLayer.frustumCulled = false;
    this.cloudLayer.renderOrder = 2;
    this.scene.add(this.cloudLayer);
    for (let i = 0; i < clusters; i++) {
      const x = (random() - 0.5) * 420, z = (random() - 0.5) * 420;
      const width = 11 + random() * 15;
      for (let puff = 0; puff < 3; puff++) this.cloudPuffs.push({
        x: x + (puff - 1) * width * 0.58, z: z + (random() - 0.5) * 11,
        y: random() * 12, sx: width * (0.64 + random() * 0.5),
        sy: 2.2 + random() * 3.4, sz: 7 + random() * 9, phase: random() * Math.PI * 2,
      });
    }

    this.rainCount = quality === 'low' ? 100 : quality === 'medium' ? 220 : 360;
    this.rainPositions = new Float32Array(this.rainCount * 2 * 3);
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3).setUsage(THREE.DynamicDrawUsage));
    rainGeometry.setDrawRange(0, this.rainCount * 2);
    rainGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 20, 0), 60);
    this.rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0xc8e3ff, transparent: true, opacity: 0.42, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
    const rainRandom = mulberry32(0x6a1f);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainPositions[i * 6] = (rainRandom() - 0.5) * 38;
      this.rainPositions[i * 6 + 1] = rainRandom() * 42;
      this.rainPositions[i * 6 + 2] = (rainRandom() - 0.5) * 38;
    }

    this.snowPositions = new Float32Array(this.rainCount * 3);
    const snowGeometry = new THREE.BufferGeometry();
    snowGeometry.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3).setUsage(THREE.DynamicDrawUsage));
    snowGeometry.setDrawRange(0, this.rainCount);
    snowGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 20, 0), 60);
    this.snow = new THREE.Points(snowGeometry, new THREE.PointsMaterial({ color: 0xeaf8ff, size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
    const snowRandom = mulberry32(0x5a0f);
    for (let i = 0; i < this.rainCount; i++) {
      this.snowPositions[i * 3] = (snowRandom() - 0.5) * 38;
      this.snowPositions[i * 3 + 1] = snowRandom() * 42;
      this.snowPositions[i * 3 + 2] = (snowRandom() - 0.5) * 38;
    }

    this.moon = new THREE.DirectionalLight(0x9ebaff, 0);
    this.moon.castShadow = false;
    this.scene.add(this.moon, this.moon.target);
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe5a3, toneMapped: false }));
    this.moonDisc = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 8), new THREE.MeshBasicMaterial({ color: 0xdce6ff, toneMapped: false }));
    this.scene.add(this.dome, this.sunDisc, this.moonDisc);
    this.lightning = new THREE.PointLight(0xdceaff, 0, 150, 1.7);
    this.lightning.castShadow = false;
    this.scene.add(this.lightning);
    const boltPositions = new Float32Array(11 * 3);
    const boltGeometry = new THREE.BufferGeometry();
    this.boltAttribute = new THREE.BufferAttribute(boltPositions, 3);
    boltGeometry.setAttribute('position', this.boltAttribute);
    boltGeometry.computeBoundingSphere();
    this.bolt = new THREE.Line(boltGeometry, new THREE.LineBasicMaterial({ color: 0xd6eaff, transparent: true, opacity: 0.95, toneMapped: false }));
    this.bolt.visible = false;
    this.scene.add(this.bolt);
  }

  getWeather(region: RegionDef, elapsed: number) { return weatherAt(region, elapsed); }

  update(state: AtmosphereUpdate) {
    const { dt, hour, elapsed, region, player } = state;
    const solar = solarLightState(hour);
    const inDungeon = !!state.dungeon;
    const indoors = !!state.indoors || inDungeon;
    this.dome.visible = !indoors && this.useDome;
    this.scene.environmentIntensity = inDungeon ? 0.08 : indoors ? 0.18 : 0.12 + solar.daylight * 0.38;
    if (inDungeon) {
      this.sun.intensity = 0.35;
      this.sun.position.set(player.x + 25, player.y + 45, player.z + 30);
      this.sun.target.position.copy(player);
      this.sky.intensity = 0.68;
      this.scene.background instanceof THREE.Color && this.scene.background.setHex(state.dungeon!.background);
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.setHex(state.dungeon!.fog);
        this.scene.fog.density = state.dungeon!.density;
      }
      this.hideWeather();
      this.lastElapsed = elapsed;
      return;
    }

    const weather = weatherAt(region, elapsed);
    const targetCloud = THREE.MathUtils.lerp(cloudAmount(weather.previous), cloudAmount(weather.key), weather.transition);
    const targetRain = THREE.MathUtils.lerp(rainAmount(weather.previous), rainAmount(weather.key), weather.transition);
    const smooth = 1 - Math.exp(-Math.max(0, dt) * 0.12);
    this.cloudCover += (targetCloud - this.cloudCover) * smooth;
    this.precipitation += (targetRain - this.precipitation) * smooth;
    const weatherLight = 1 - this.cloudCover * 0.2;

    this.sun.visible = solar.sunIntensity > 0.01;
    this.sun.intensity = solar.sunIntensity * weatherLight;
    this.sun.position.set(
      player.x + Math.cos(solar.angle) * 105,
      player.y + solar.elevation * 125,
      player.z + 48,
    );
    this.sunDisc.visible = solar.elevation > 0;
    this.sunDisc.position.copy(this.sun.position);
    this.sun.target.position.copy(player);
    this.sun.color.copy(this.sunDay).lerp(this.sunDawn, solar.horizon);
    this.moon.visible = solar.moonIntensity > 0.01;
    this.moon.intensity = solar.moonIntensity;
    this.moon.position.set(player.x - Math.cos(solar.angle) * 100, player.y - solar.elevation * 120, player.z - 25);
    this.moonDisc.visible = solar.moonIntensity > 0.01;
    this.moonDisc.position.copy(this.moon.position);
    this.moon.target.position.copy(player);
    this.sky.intensity = 0.28 + solar.daylight * 1.16 - this.cloudCover * 0.17;
    this.sky.color.setHex(solar.night > 0.5 ? 0x8aa0da : 0xc9e3ff);
    this.sky.groundColor.setHex(solar.night > 0.5 ? 0x1b2336 : 0x4b4238);

    this.skyColor.copy(this.dayColor).lerp(this.dawnColor, solar.horizon).lerp(this.nightColor, solar.night);
    this.fogColor.copy(this.skyColor).lerp(this.overcastColor, this.cloudCover * 0.32);
    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(this.skyColor);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.fogColor);
      this.scene.fog.density = 0.0037 + this.cloudCover * 0.0021 + (weather.key === 'fog' ? 0.003 : 0);
    }

    this.dome.position.copy(player);
    skyWeather.direction.copy(this.sun.position).sub(player).normalize();
    skyWeather.horizon.copy(this.skyColor);
    skyWeather.zenith.setHex(0x3b7eb9).lerp(this.nightColor, solar.night);
    skyWeather.cover = this.cloudCover;
    skyWeather.daylight = solar.daylight;
    skyWeather.elapsed = elapsed;
    const atmosphere = this.dome.material.uniforms;
    atmosphere.cover.value = this.cloudCover;
    atmosphere.daylight.value = solar.daylight;
    atmosphere.time.value = elapsed;
    if (this.useDome) {
      this.sunDisc.visible = false;
      this.cloudLayer.visible = false;
    } else this.updateClouds(player, elapsed, indoors, region);
    this.updatePrecipitation(dt, elapsed, player, weather.key, indoors, region.id);
    this.updateLightning(dt, elapsed, weather.key, region.id, player, indoors);
    this.lastElapsed = elapsed;
  }

  private updateClouds(player: THREE.Vector3, elapsed: number, indoors: boolean, region: RegionDef) {
    this.cloudLayer.visible = !indoors;
    this.cloudMaterial.opacity = 0.2 + this.cloudCover * 0.62;
    this.cloudMaterial.color.setHex(this.cloudCover > 0.78 ? 0x8995a7 : 0xf2f4f6);
    const direction = hash(`${region.id}:wind`) / 0xffffffff * Math.PI * 2;
    const dx = Math.cos(direction), dz = Math.sin(direction);
    const windSpeed = 2.4 + (hash(`${region.id}:wind_speed`) % 45) / 10;
    const altitude = Math.max(96, player.y + 78);
    for (let i = 0; i < this.cloudPuffs.length; i++) {
      const puff = this.cloudPuffs[i];
      const drift = elapsed * windSpeed * 0.018;
      this.scratch.position.set(player.x + wrapCloud(puff.x + dx * drift), altitude + puff.y + Math.sin(elapsed * 0.08 + puff.phase) * 0.7, player.z + wrapCloud(puff.z + dz * drift));
      this.scratch.rotation.set(0, puff.phase, 0);
      this.scratch.scale.set(puff.sx, puff.sy, puff.sz);
      this.scratch.updateMatrix();
      this.cloudLayer.setMatrixAt(i, this.scratch.matrix);
    }
    this.cloudLayer.instanceMatrix.needsUpdate = true;
  }

  private updatePrecipitation(dt: number, elapsed: number, player: THREE.Vector3, key: string, indoors: boolean, regionId: string) {
    const rainActive = key === 'rain' || key === 'storm' || key === 'magic_storm';
    const snowActive = key === 'snow';
    this.rain.visible = rainActive && !indoors && this.precipitation > 0.04;
    this.snow.visible = snowActive && !indoors && this.precipitation > 0.04;
    if (!this.rain.visible && !this.snow.visible) return;
    this.rain.position.set(player.x, player.y, player.z);
    this.snow.position.set(player.x, player.y, player.z);
    const storm = key === 'storm' || key === 'magic_storm';
    const windHeading = hash(`${regionId}:wind`) / 0xffffffff * 2 * Math.PI;
    const windSpeed = storm ? 2.8 + 1.3 * Math.sin(elapsed * 0.73) : 0.6;
    this.wind.set(Math.cos(windHeading) * windSpeed, Math.sin(windHeading) * windSpeed);
    this.rain.material.opacity = this.precipitation * (storm ? 0.64 : 0.48);
    const rain = this.rainPositions;
    const fall = (26 + this.precipitation * 24) * Math.min(Math.max(dt, 0), 0.1);
    for (let i = 0; i < this.rainCount; i++) {
      const offset = i * 6;
      rain[offset + 1] -= fall;
      rain[offset] += this.wind.x * dt * 2.2;
      rain[offset + 2] += this.wind.y * dt * 2.2;
      if (rain[offset + 1] < -0.2) {
        const respawn = Math.floor(elapsed * 2);
        rain[offset] = (hash(`rain:${i}:${respawn}`) % 3800) / 100 - 19;
        rain[offset + 1] = 28 + (hash(`rain_y:${i}:${respawn}`) % 1200) / 100;
        rain[offset + 2] = (hash(`rain_z:${i}:${respawn}`) % 3800) / 100 - 19;
      }
      rain[offset + 3] = rain[offset] + this.wind.x * 0.045;
      rain[offset + 4] = rain[offset + 1] - 0.8;
      rain[offset + 5] = rain[offset + 2] + this.wind.y * 0.045;
    }
    (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    const snow = this.snowPositions;
    for (let i = 0; i < this.rainCount; i++) {
      const offset = i * 3;
      snow[offset + 1] -= Math.min(Math.max(dt, 0), 0.1) * 2.2;
      snow[offset] += Math.sin(i + elapsed * 0.7) * dt * 0.1;
      if (snow[offset + 1] < -0.2) {
        const respawn = Math.floor(elapsed / 4);
        snow[offset] = (hash(`snow_x:${i}:${respawn}`) % 3800) / 100 - 19;
        snow[offset + 1] = 28 + (hash(`snow:${i}:${respawn}`) % 1400) / 100;
        snow[offset + 2] = (hash(`snow_z:${i}:${respawn}`) % 3800) / 100 - 19;
      }
    }
    (this.snow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateLightning(dt: number, elapsed: number, key: string, regionId: string, player: THREE.Vector3, indoors: boolean) {
    const period = 48;
    const slot = Math.floor(elapsed / period);
    const slotStart = slot * period;
    const strikeAt = 7 + hash(`${regionId}:lightning:${slot}`) % 34;
    const canStrike = (key === 'storm' || key === 'magic_storm') && hash(`${regionId}:lightning-chance:${slot}`) % 100 < 48;
    if (!indoors && canStrike && this.lastLightningSlot !== slot && this.lastElapsed < slotStart + strikeAt && elapsed >= slotStart + strikeAt) {
      this.lastLightningSlot = slot;
      this.lightningLife = 0.24;
      this.thunderDelay = 0.72;
      const seed = hash(`${regionId}:bolt:${slot}`);
      const x = ((seed & 1023) / 1023 - 0.5) * 44;
      const z = (((seed >>> 10) & 1023) / 1023 - 0.5) * 44;
      this.bolt.position.set(player.x + x, player.y, player.z + z);
      const positions = this.boltAttribute.array as Float32Array;
      let drift = 0;
      for (let point = 0; point < 11; point++) {
        const t = point / 10;
        drift += ((hash(`bolt:${seed}:${point}`) % 200) / 100 - 1) * 1.8;
        positions[point * 3] = drift;
        positions[point * 3 + 1] = 115 * (1 - t);
        positions[point * 3 + 2] = Math.sin(point * 1.4 + seed) * 2.4;
      }
      this.boltAttribute.needsUpdate = true;
      this.bolt.geometry.computeBoundingSphere();
      this.lightning.position.set(player.x + x, player.y + 32, player.z + z);
    }
    if (this.lightningLife > 0) {
      this.lightningLife = Math.max(0, this.lightningLife - dt);
      const flash = Math.sin((this.lightningLife / 0.24) * Math.PI);
      this.lightning.intensity = 24 * Math.max(0, flash);
      this.bolt.visible = this.lightningLife > 0.015;
      (this.bolt.material as THREE.LineBasicMaterial).opacity = Math.max(0, flash);
    } else {
      this.lightning.intensity = 0;
      this.bolt.visible = false;
    }
    if (this.thunderDelay >= 0) {
      this.thunderDelay -= dt;
      if (this.thunderDelay < 0) this.audio.thunder();
    }
  }

  private hideWeather() {
    this.cloudLayer.visible = false;
    this.rain.visible = false;
    this.snow.visible = false;
    this.lightning.intensity = 0;
    this.bolt.visible = false;
  }

  dispose() {
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.scene.remove(this.dome, this.cloudLayer, this.rain, this.snow, this.moon, this.moon.target, this.sunDisc, this.moonDisc, this.lightning, this.bolt);
    this.cloudLayer.geometry.dispose(); this.cloudMaterial.dispose();
    this.rain.geometry.dispose(); (this.rain.material as THREE.Material).dispose();
    this.snow.geometry.dispose(); (this.snow.material as THREE.Material).dispose();
    this.moon.dispose(); this.lightning.dispose();
    this.sunDisc.geometry.dispose(); (this.sunDisc.material as THREE.Material).dispose();
    this.moonDisc.geometry.dispose(); (this.moonDisc.material as THREE.Material).dispose();
    this.bolt.geometry.dispose(); (this.bolt.material as THREE.Material).dispose();
  }
}

function wrapCloud(value: number, range = 210) {
  return ((value + range) % (range * 2) + range * 2) % (range * 2) - range;
}
