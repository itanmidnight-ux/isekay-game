import * as THREE from 'three';
import { REGIONS, POIS, regionAt, regionById, poiById } from '../data/regions';
import { Town, type TownBuilding, type TownInstance } from '../world/Town';
import { mergedMesh, pineTree, broadTree, deadTree, cactus, rock, grassTuft, flower, mushroom, Part, house, castle, lamp, fountain, shrine, wallSegment, bridge, bridgeGroup, waterPlane, riverSegment, treeCluster, dungeonEntrance } from '../world/Build';
import { mulberry32, fbm, ridged, clamp, hash, worldSectorRng } from '../core/MathUtils';
import { SpatialGrid } from '../core/SpatialGrid';
import { surfaceDetail, getDetailTexture } from '../render/Materials';
import { worldQualityProfile, worldSectorQueue, type SectorRequest } from './WorldStreaming';
import { nearestDungeonThreshold } from '../world/DungeonAccess';
import { VillageAftermath } from './VillageAftermath';

export interface WorldSector {
  id: string;
  x: number;
  z: number;
  size: number;
  group: THREE.Group;
  biome: string;
  regionId: string;
}

export interface TownPlacement {
  instance: TownInstance;
  center: THREE.Vector3;
  radius: number;
  regionId: string;
}

export interface WaterBody {
  id: string;
  type: 'river' | 'lake' | 'ocean';
  group: THREE.Group;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  flowDir?: THREE.Vector2;
}

export interface BridgeData {
  id: string;
  group: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  colliders: { x: number; z: number; hw: number; hd: number }[];
}

const TOWN_CENTERS = new Map<string, { x: number; z: number; radius: number; regionId: string; plateau?: number }>();
for (const r of REGIONS) {
  if (!r.town) continue;
  const spec = Town.specById(r.town);
  if (!spec) continue;
  TOWN_CENTERS.set(r.town, { x: r.center[0], z: r.center[1], radius: spec.radius, regionId: r.id });
}
for (const poi of POIS) {
  if (poi.kind !== 'town' || TOWN_CENTERS.has(poi.id)) continue;
  const spec = Town.specById(poi.id);
  if (spec) TOWN_CENTERS.set(poi.id, { x: poi.pos[0], z: poi.pos[1], radius: spec.radius, regionId: poi.region });
}

export class World {
  readonly group = new THREE.Group();
  readonly sectors = new Map<string, WorldSector>();
  readonly towns = new Map<string, TownPlacement>();
  readonly colliders: { x: number; z: number; hw: number; hd: number }[] = [];
  readonly waterBodies = new Map<string, WaterBody>();
  readonly bridges = new Map<string, BridgeData>();
  readonly gateColliders: { x: number; z: number; hw: number; hd: number; townId: string; gateId: number }[] = [];
  private readonly colliderGrid = new SpatialGrid<{ x: number; z: number; hw: number; hd: number }>();
  private readonly gateGrid = new SpatialGrid<{ x: number; z: number; hw: number; hd: number; townId: string; gateId: number }>();
  private gatesClosed = false;
  private guildGateAccess = false;

  private sectorSize = 120;
  private loadedRadius = 3;
  private lastSector = { cx: NaN, cz: NaN };
  private previousPosition = { x: NaN, z: NaN };
  private lastTownVisibility = { x: NaN, z: NaN };
  private townLights = new Map<string, THREE.PointLight[]>();
  private dungeonLandmarks = new Map<string, { group: THREE.Group; x: number; z: number }>();
  private roadSegments: { a: THREE.Vector2; b: THREE.Vector2 }[] = [];
  private loadQueue: SectorRequest[] = [];
  private terrainMat: THREE.MeshStandardMaterial;
  private readonly villageAftermath = new VillageAftermath();

  private readonly unloadMargin = 1.35;
  private readonly townVisibilityRange = 460;
  private readonly lightVisibilityRange = 150;

  private settings: { quality: 'low' | 'medium' | 'high' } = { quality: 'high' };

  constructor(scene: THREE.Scene, settings?: { quality: 'low' | 'medium' | 'high' }) {
    if (settings) {
      this.settings = settings;
      const profile = worldQualityProfile(settings.quality);
      this.loadedRadius = profile.loadedRadius;
      this.sectorSize = profile.sectorSize;
    }
    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true, map: surfaceDetail(), normalMap: getDetailTexture('terrain'),
      normalScale: new THREE.Vector2(0.1, 0.1), roughness: 0.97, metalness: 0,
    });
    scene.add(this.group);
    
    this.generateRiversAndLakes();
    this.buildRoads();
    this.buildBridges();
    
    for (const town of TOWN_CENTERS.values()) {
      town.plateau = this.plateauHeight(town.x, town.z, regionAt(town.x, town.z));
    }
    for (const spec of Town.specs()) {
      const place = TOWN_CENTERS.get(spec.id);
      const cx = place?.x ?? 0;
      const cz = place?.z ?? 0;
      const regionId = place?.regionId ?? 'aldoria';
      const groundY = (x: number, z: number) => this.height(x + cx, z + cz);
      const built = Town.build(spec, groundY);
      built.group.position.set(cx, 0, cz);
      built.group.visible = false;
      this.group.add(built.group);
      const lights: THREE.PointLight[] = [];
      built.group.traverse(o => { if (o instanceof THREE.PointLight) lights.push(o); });
      this.townLights.set(spec.id, lights);
      for (const c of built.instance.colliders) {
        const gate = c as typeof c & { isGate?: boolean; gateId?: number };
        if (gate.isGate) {
          this.gateColliders.push({ x: c.x + cx, z: c.z + cz, hw: c.hw, hd: c.hd, townId: spec.id, gateId: gate.gateId ?? 0 });
        } else {
          this.colliders.push({ x: c.x + cx, z: c.z + cz, hw: c.hw, hd: c.hd });
        }
      }
      const builtInstance: TownPlacement = {
        instance: built.instance,
        center: new THREE.Vector3(cx, this.height(cx, cz), cz),
        radius: spec.radius,
        regionId,
      };
      this.towns.set(spec.id, builtInstance);
    }
    for (const poi of POIS) {
      if (poi.kind !== 'dungeon' || !poi.dungeon) continue;
      const x = poi.pos[0], z = poi.pos[1];
      const region = regionById(poi.region);
      const landmark = dungeonEntrance(poi.dungeon, poi.name, region?.biome ?? 'temperate');
      landmark.name = `dungeon-entrance:${poi.id}`;
      landmark.position.set(x, this.height(x, z), z);
      landmark.visible = false;
      this.group.add(landmark);
      this.dungeonLandmarks.set(poi.id, { group: landmark, x, z });
      // Two stone piers make the ruin solid while keeping its central approach clear.
      for (const side of [-1, 1]) this.colliders.push({ x: x + side * 2.25, z: z - 0.85, hw: 0.52, hd: 0.52 });
    }
    for (const collider of this.colliders) this.colliderGrid.insert(collider);
    for (const collider of this.gateColliders) this.gateGrid.insert(collider);
  }

  private generateRiversAndLakes() {
    // Major rivers connecting regions
    const riverPaths = [
      // Main river from north mountains through forest to ocean
      { points: [[-800, -200], [-600, -100], [-400, 50], [-200, 200], [0, 400], [200, 600], [400, 800]], width: 25, name: 'rio_principal' },
      // River through elven lands
      { points: [[-640, -760], [-500, -600], [-300, -400], [-100, -200], [100, 0]], width: 18, name: 'rio_elfico' },
      // Desert river
      { points: [[400, -600], [500, -400], [600, -200], [700, 0], [800, 200]], width: 20, name: 'rio_desierto' },
      // Mountain stream
      { points: [[-200, 800], [0, 600], [200, 400], [400, 200]], width: 12, name: 'arroyo_montana' },
    ];

    for (const river of riverPaths) {
      this.createRiver(river.points as [number, number][], river.width, river.name);
    }

    // Lakes
    const lakes = [
      { center: [100, -800], radius: 120, name: 'lago_cristal', biome: 'temperate' },
      { center: [-500, -500], radius: 80, name: 'lago_espejo', biome: 'forest' },
      { center: [700, 400], radius: 150, name: 'lago_grande', biome: 'plains' },
      { center: [-800, 300], radius: 60, name: 'lago_montana', biome: 'mountain' },
      { center: [0, 0], radius: 40, name: 'lago_central', biome: 'temperate' },
    ];

    for (const lake of lakes) {
      this.createLake(lake.center[0], lake.center[1], lake.radius, lake.name, lake.biome);
    }
  }

  private createRiver(points: [number, number][], baseWidth: number, name: string) {
    const group = new THREE.Group();
    const rng = mulberry32(hash(`river_${name}`));
    const segments: THREE.Vector2[] = points.map(p => new THREE.Vector2(p[0], p[1]));
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

    for (let i = 0; i < segments.length - 1; i++) {
      const a = segments[i];
      const b = segments[i + 1];
      const dx = b.x - a.x;
      const dz = b.y - a.y;
      const len = Math.hypot(dx, dz);
      const segmentsCount = Math.max(3, Math.ceil(len / 20));
      
      const riverSeg = riverSegment(
        a.x, a.y, dx, dz, len,
        baseWidth * (0.8 + rng() * 0.4),
        this.getRiverBiomeColor(a.x, a.y)
      );
      riverSeg.position.set(0, 0, 0);
      group.add(riverSeg);

      minX = Math.min(minX, a.x, b.x);
      maxX = Math.max(maxX, a.x, b.x);
      minZ = Math.min(minZ, a.y, b.y);
      maxZ = Math.max(maxZ, a.y, b.y);
    }

    this.waterBodies.set(name, {
      id: name,
      type: 'river',
      group,
      bounds: { minX, maxX, minZ, maxZ },
      flowDir: new THREE.Vector2(
        segments[segments.length - 1].x - segments[0].x,
        segments[segments.length - 1].y - segments[0].y
      ).normalize(),
    });
    this.group.add(group);
  }

  private createLake(x: number, z: number, radius: number, name: string, biome: string) {
    const group = new THREE.Group();
    const lakeMesh = waterPlane(radius * 2, this.getWaterColor(biome));
    lakeMesh.position.set(0, 0.1, 0);
    lakeMesh.rotation.x = -Math.PI / 2;
    group.add(lakeMesh);

    // Add shore rocks and vegetation
    const shoreRng = mulberry32(hash(`lake_${name}`));
    for (let i = 0; i < 30; i++) {
      const angle = shoreRng() * Math.PI * 2;
      const r = radius + shoreRng() * 15;
      const sx = x + Math.cos(angle) * r;
      const sz = z + Math.sin(angle) * r;
      const sy = this.height(sx, sz);
      const rocks = rock(1 + shoreRng() * 2, 0x6b6f76, shoreRng);
      for (const r of rocks) {
        r.geo.translate(sx, sy, sz);
        group.add(mergedMesh([r], new THREE.MeshLambertMaterial({ vertexColors: true, map: getDetailTexture('stone') })));
      }
    }

    this.waterBodies.set(name, {
      id: name,
      type: 'lake',
      group,
      bounds: { minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius },
    });
    this.group.add(group);
  }

  private buildBridges() {
    const bridgeLocations = [
      { river: 'rio_principal', x: 0, z: 400, length: 30, name: 'puente_aldea' },
      { river: 'rio_elfico', x: -300, z: -400, length: 25, name: 'puente_elfico' },
      { river: 'rio_desierto', x: 500, z: -200, length: 28, name: 'puente_desierto' },
      { river: 'lago_central', x: -40, z: 0, length: 50, name: 'puente_central' },
      { river: 'rio_principal', x: -600, z: -100, length: 30, name: 'puente_norte' },
    ];

    for (const bl of bridgeLocations) {
      const waterBody = this.waterBodies.get(bl.river);
      if (!waterBody) continue;

      const bridgeMesh = bridgeGroup(bl.length, 6, this.getBridgeStyle(bl.river));
      const bridgeGroupObj = new THREE.Group();
      bridgeMesh.position.set(bl.x, 4, bl.z);
      bridgeGroupObj.add(bridgeMesh);

      // Add railings
      const railing = new THREE.Group();
      for (let i = 0; i <= bl.length; i += 3) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.15, 1.2, 6),
          new THREE.MeshStandardMaterial({ color: 0x3a2c27, roughness: 0.8, metalness: 0.1 })
        );
        post.position.set(-bl.length / 2 + i, 1.8, -3);
        post.castShadow = true;
        railing.add(post);
        const post2 = post.clone();
        post2.position.z = 3;
        railing.add(post2);
      }
      bridgeGroupObj.add(railing);

      // Colliders for bridge
      const colliders: { x: number; z: number; hw: number; hd: number }[] = [
        { x: bl.x, z: bl.z, hw: bl.length / 2, hd: 4 }
      ];

      this.bridges.set(bl.name, {
        id: bl.name,
        group: bridgeGroupObj,
        start: new THREE.Vector3(bl.x - bl.length / 2, 4, bl.z),
        end: new THREE.Vector3(bl.x + bl.length / 2, 4, bl.z),
        colliders,
      });
      this.group.add(bridgeGroupObj);
    }
  }

  private getRiverBiomeColor(x: number, z: number): number {
    const r = regionAt(x, z);
    const biomeColors: Record<string, number> = {
      forest: 0x1a3a5c,
      temperate: 0x2a4a6c,
      mountain: 0x1a2a3c,
      desert: 0x2a3a4c,
      snow: 0x2a4a5c,
      swamp: 0x1a2a2c,
      volcanic: 0x3a1a1c,
      plains: 0x2a5a6c,
    };
    return biomeColors[r.biome] || 0x2a4a6c;
  }

  private getWaterColor(biome: string): number {
    const colors: Record<string, number> = {
      forest: 0x0a1a2a,
      temperate: 0x1a2a3a,
      mountain: 0x0a1a2a,
      desert: 0x1a3a4a,
      snow: 0x0a1a3a,
      swamp: 0x0a1a1a,
      volcanic: 0x2a1a1a,
      plains: 0x1a3a4a,
    };
    return colors[biome] || 0x1a2a3a;
  }

  private getBridgeStyle(river: string): 'wood' | 'stone' | 'rope' {
    if (river.includes('elf')) return 'wood';
    if (river.includes('desert') || river.includes('mountain')) return 'stone';
    return 'wood';
  }

  private roadFactor(x: number, z: number) {
    let f = 0;
    for (const seg of this.roadSegments) {
      const ax = seg.a.x, az = seg.a.y, bx = seg.b.x, bz = seg.b.y;
      const dx = bx - ax, dz = bz - az;
      const len2 = dx * dx + dz * dz;
      if (len2 < 1) continue;
      let t = ((x - ax) * dx + (z - az) * dz) / len2;
      t = clamp(t, 0, 1);
      const px = ax + dx * t, pz = az + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < 9) f = Math.max(f, 1 - d / 9);
    }
    return f;
  }

  private buildRoads() {
    const nodes = [...TOWN_CENTERS.values()];
    const rng = mulberry32(hash('secondary_roads'));
    const connected = new Set<string>();
    for (const n of nodes) {
      let best: typeof n | undefined;
      let bd = Infinity;
      for (const m of nodes) {
        if (m === n) continue;
        const d = (m.x - n.x) ** 2 + (m.z - n.z) ** 2;
        if (d < bd) { bd = d; best = m; }
      }
      if (best && !connected.has(n.regionId)) {
        connected.add(n.regionId);
        this.roadSegments.push({
          a: new THREE.Vector2(n.x, n.z),
          b: new THREE.Vector2(best.x, best.z),
        });
      }
    }
    // Add secondary roads between nearby towns
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const d = (nodes[i].x - nodes[j].x) ** 2 + (nodes[i].z - nodes[j].z) ** 2;
        if (d < 200 * 200 && rng() < 0.3) {
          this.roadSegments.push({
            a: new THREE.Vector2(nodes[i].x, nodes[i].z),
            b: new THREE.Vector2(nodes[j].x, nodes[j].z),
          });
        }
      }
    }
  }

  setQuality(quality: 'low' | 'medium' | 'high') {
    const profile = worldQualityProfile(quality);
    if (this.settings.quality === quality && this.loadedRadius === profile.loadedRadius && this.sectorSize === profile.sectorSize) return;
    this.settings.quality = quality;
    this.loadedRadius = profile.loadedRadius;
    this.sectorSize = profile.sectorSize;
    this.lastSector = { cx: NaN, cz: NaN };
    this.lastTownVisibility = { x: NaN, z: NaN };
    this.loadQueue.length = 0;
    for (const sector of this.sectors.values()) this.disposeSector(sector);
    this.sectors.clear();
  }

  private disposeSector(sector: WorldSector) {
    this.group.remove(sector.group);
    sector.group.traverse((object: any) => {
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
      for (const material of materials) material.dispose();
      // Texture maps are shared with other live sectors; disposing one here
      // invalidates all their materials and can cause upload spikes.
    });
  }

  height(x: number, z: number) {
    const r = regionAt(x, z);
    const base = fbm(x * 0.006, z * 0.006, 4, 17) * 7;
    const detail = fbm(x * 0.028, z * 0.028, 3, 41) * 1.5;
    let h = base + detail;
    
    if (r.biome === 'mountain') h += this.mountainElevation(x, z, r.center[0], r.center[1], r.radius);
    if (r.biome === 'desert') h += fbm(x * 0.013, z * 0.013, 3, 90) * 8;
    if (r.biome === 'snow') h += Math.max(0, fbm(x * 0.01, z * 0.01, 4, 61)) * 16;
    if (r.biome === 'volcanic') h += Math.max(0, fbm(x * 0.011, z * 0.011, 4, 31)) * 19;
    if (r.biome === 'swamp') h -= 3;
    if (r.biome === 'sky') h += Math.max(0, fbm(x * 0.012, z * 0.012, 3, 5)) * 9;

    // Water level adjustments
    for (const wb of this.waterBodies.values()) {
      if (wb.type === 'lake' && x >= wb.bounds.minX && x <= wb.bounds.maxX && z >= wb.bounds.minZ && z <= wb.bounds.maxZ) {
        const dist = Math.hypot(x - (wb.bounds.minX + wb.bounds.maxX) / 2, z - (wb.bounds.minZ + wb.bounds.maxZ) / 2);
        if (dist < (wb.bounds.maxX - wb.bounds.minX) / 2) {
          h = Math.min(h, 0.5);
        }
      }
      if (wb.type === 'river') {
        const dx = x - wb.bounds.minX, dz = z - wb.bounds.minZ;
        // Simplified river check
        if (wb.flowDir) {
          const proj = dx * wb.flowDir.x + dz * wb.flowDir.y;
          if (proj > 0 && proj < (wb.bounds.maxX - wb.bounds.minX)) {
            const perp = Math.abs(dx * wb.flowDir.y - dz * wb.flowDir.x);
            if (perp < 15) h = Math.min(h, 0.3);
          }
        }
      }
    }

    // Town plateaus
    for (const town of TOWN_CENTERS.values()) {
      const dx = x - town.x, dz = z - town.z;
      const d = Math.hypot(dx, dz);
      if (d < town.radius + 14) {
        const t = 1 - clamp((d - town.radius * 0.55) / (town.radius * 0.7), 0, 1);
        if (town.plateau === undefined) {
          town.plateau = this.plateauHeight(town.x, town.z, regionAt(town.x, town.z));
        }
        h = THREE.MathUtils.lerp(h, town.plateau, t);
      }
    }
    return h;
  }

  private plateauHeight(x: number, z: number, r: ReturnType<typeof regionAt>) {
    let h = fbm(x * 0.006, z * 0.006, 4, 17) * 7;
    if (r.biome === 'mountain') h += this.mountainElevation(x, z, r.center[0], r.center[1], r.radius);
    if (r.biome === 'desert') h += fbm(x * 0.013, z * 0.013, 3, 90) * 8;
    if (r.biome === 'snow') h += Math.max(0, fbm(x * 0.01, z * 0.01, 4, 61)) * 16;
    if (r.biome === 'volcanic') h += Math.max(0, fbm(x * 0.011, z * 0.011, 4, 31)) * 19;
    return h;
  }

  private mountainElevation(x: number, z: number, cx: number, cz: number, radius: number) {
    const distance = Math.hypot(x - cx, z - cz);
    const influence = THREE.MathUtils.smoothstep(1.24 - distance / radius, 0, 0.52);
    if (influence <= 0) return 0;
    const broad = Math.max(0, fbm(x * 0.0022, z * 0.0022, 4, 182));
    const ridges = ridged(x * 0.0036, z * 0.0036, 5, 72);
    return influence * (18 + broad * 42 + ridges * 150);
  }

  update(playerX: number, playerZ: number) {
    this.updateTownVisibility(playerX, playerZ);
    const cx = Math.floor(playerX / this.sectorSize);
    const cz = Math.floor(playerZ / this.sectorSize);
    const dx = playerX - this.previousPosition.x, dz = playerZ - this.previousPosition.z;
    const length = Math.hypot(dx, dz);
    const travel = Number.isFinite(length) && length > 0.01 ? { x: dx / length, z: dz / length } : undefined;
    this.previousPosition = { x: playerX, z: playerZ };
    if (cx !== this.lastSector.cx || cz !== this.lastSector.cz) {
      this.lastSector = { cx, cz };
      const wanted = new Set<string>();
      for (let dz = -this.loadedRadius; dz <= this.loadedRadius; dz++) {
        for (let dx = -this.loadedRadius; dx <= this.loadedRadius; dx++) wanted.add(`${cx + dx}_${cz + dz}`);
      }
      for (const [id, sector] of [...this.sectors]) {
        if (!wanted.has(id)) {
          this.disposeSector(sector);
          this.sectors.delete(id);
        }
      }
      this.loadQueue = worldSectorQueue(cx, cz, this.loadedRadius, this.sectorSize, new Set(this.sectors.keys()), travel);
    }
    // Continue one sector per frame even when the player stays in this sector.
    const next = this.loadQueue.shift();
    if (next && !this.sectors.has(next.id)) this.loadSector(next.sx, next.sz);
    this.updateWaterBodies(playerX, playerZ);
  }

  private updateWaterBodies(playerX: number, playerZ: number) {
    for (const [id, wb] of this.waterBodies) {
      const dx = playerX - (wb.bounds.minX + wb.bounds.maxX) / 2;
      const dz = playerZ - (wb.bounds.minZ + wb.bounds.maxZ) / 2;
      const dist = Math.hypot(dx, dz);
      const maxDim = Math.max(wb.bounds.maxX - wb.bounds.minX, wb.bounds.maxZ - wb.bounds.minZ);
      wb.group.visible = dist < maxDim * 2 + 200;
    }
    for (const [id, bridge] of this.bridges) {
      const dx = playerX - (bridge.start.x + bridge.end.x) / 2;
      const dz = playerZ - (bridge.start.z + bridge.end.z) / 2;
      bridge.group.visible = Math.hypot(dx, dz) < 300;
    }
  }

  private updateTownVisibility(playerX: number, playerZ: number) {
    if (Math.abs(playerX - this.lastTownVisibility.x) < 10 && Math.abs(playerZ - this.lastTownVisibility.z) < 10) return;
    this.lastTownVisibility = { x: playerX, z: playerZ };
    for (const [id, place] of this.towns) {
      const dx = playerX - place.center.x;
      const dz = playerZ - place.center.z;
      const d2 = dx * dx + dz * dz;
      const visible = d2 < this.townVisibilityRange * this.townVisibilityRange * (this.settings.quality === 'high' ? 1 : 0.6);
      place.instance.group.visible = visible;
      const lit = visible && d2 < this.lightVisibilityRange * this.lightVisibilityRange;
      const lights = this.townLights.get(id);
      if (lights) for (const light of lights) light.visible = lit;
    }
    const visibility = this.settings.quality === 'low' ? 320 : this.settings.quality === 'medium' ? 460 : 560;
    const visibilitySq = visibility * visibility;
    for (const landmark of this.dungeonLandmarks.values()) {
      const dx = playerX - landmark.x, dz = playerZ - landmark.z;
      landmark.group.visible = dx * dx + dz * dz < visibilitySq;
    }
  }

  private loadSector(sx: number, sz: number) {
    const id = `${sx}_${sz}`;
    const size = this.sectorSize;
    const x0 = sx * size, z0 = sz * size;
    const px = this.previousPosition.x, pz = this.previousPosition.z;
    const nearestX = clamp(px, x0, x0 + size), nearestZ = clamp(pz, z0, z0 + size);
    const detailedTrees = this.settings.quality === 'high' && Number.isFinite(px + pz)
      && Math.hypot(px - nearestX, pz - nearestZ) <= 36;
    const region = regionAt(x0 + size / 2, z0 + size / 2);
    const group = new THREE.Group();
    group.position.set(0, 0, 0);
    const rng = worldSectorRng(sx, sz);

    const verts: number[] = [];
    const colors: number[] = [];
    const steps = region.biome === 'mountain'
      ? this.settings.quality === 'high' ? 28 : this.settings.quality === 'medium' ? 22 : 16
      : this.settings.quality === 'high' ? 20 : this.settings.quality === 'medium' ? 18 : 14;
    const heightStride = steps + 1;
    const sampledHeights = new Float64Array(heightStride * heightStride);
    for (let iz = 0; iz <= steps; iz++) {
      for (let ix = 0; ix <= steps; ix++) {
        sampledHeights[iz * heightStride + ix] = this.height(x0 + ix / steps * size, z0 + iz / steps * size);
      }
    }
    const col = new THREE.Color(region.color);
    const accent = new THREE.Color(region.accent);
    const rockCol = new THREE.Color(0x6b6f76);
    const roadCol = new THREE.Color(0x8a7a5c);
    const waterCol = new THREE.Color(0x1a3a5a);
    const tmp = new THREE.Color();

    for (let iz = 0; iz < steps; iz++) {
      for (let ix = 0; ix < steps; ix++) {
        const wx = x0 + ix / steps * size;
        const wz = z0 + iz / steps * size;
        const wx2 = x0 + (ix + 1) / steps * size;
        const wz2 = z0 + (iz + 1) / steps * size;
        const heightIndex = iz * heightStride + ix;
        const y = sampledHeights[heightIndex];
        const y2 = sampledHeights[heightIndex + 1];
        const y3 = sampledHeights[heightIndex + heightStride + 1];
        const y4 = sampledHeights[heightIndex + heightStride];
        verts.push(x0 + ix / steps * size, y, z0 + iz / steps * size);
        verts.push(x0 + (ix + 1) / steps * size, y2, z0 + iz / steps * size);
        verts.push(x0 + (ix + 1) / steps * size, y3, z0 + (iz + 1) / steps * size);
        verts.push(x0 + ix / steps * size, y, z0 + iz / steps * size);
        verts.push(x0 + (ix + 1) / steps * size, y3, z0 + (iz + 1) / steps * size);
        verts.push(x0 + ix / steps * size, y4, z0 + (iz + 1) / steps * size);

        const slope = Math.min(1, Math.abs(y - y3) / 6 + Math.abs(y - y4) / 6);
        const noise = fbm(wx * 0.05, wz * 0.05, 2, 91) * 0.5 + 0.5;
        const road = this.roadFactor(wx, wz);
        
        // Check if in water
        let inWater = false;
        for (const wb of this.waterBodies.values()) {
          if (wb.type === 'lake' && wx >= wb.bounds.minX && wx <= wb.bounds.maxX && wz >= wb.bounds.minZ && wz <= wb.bounds.maxZ) {
            inWater = true; break;
          }
        }
        if (!inWater) {
          for (const wb of this.waterBodies.values()) {
            if (wb.type === 'river' && wb.flowDir) {
              const dx = wx - wb.bounds.minX, dz = wz - wb.bounds.minZ;
              const proj = dx * wb.flowDir.x + dz * wb.flowDir.y;
              if (proj > 0 && proj < (wb.bounds.maxX - wb.bounds.minX)) {
                const perp = Math.abs(dx * wb.flowDir.y - dz * wb.flowDir.x);
                if (perp < 12) { inWater = true; break; }
              }
            }
          }
        }

        if (inWater) {
          tmp.set(waterCol);
        } else {
          tmp.copy(col).lerp(accent, clamp((y + 6) / 40, 0, 1) * 0.55);
          tmp.lerp(rockCol, clamp(slope * 1.3, 0, 0.75));
          tmp.offsetHSL(0, 0, (noise - 0.5) * 0.09);
          tmp.lerp(roadCol, road * 0.85);
        }
        for (let k = 0; k < 6; k++) colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    const geo = new THREE.BufferGeometry();
    const uvs: number[] = [];
    for (let i = 0; i < verts.length; i += 3) uvs.push(verts[i] * 0.075, verts[i + 2] * 0.075);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, this.terrainMat.clone());
    terrain.receiveShadow = true;
    group.add(terrain);

    // Props - vegetation, rocks, etc.
    const props: Part[] = [];
    const propCount = region.biome === 'temperate' ? 32 : region.biome === 'forest' ? 48 : 38;
    
    for (let i = 0; i < propCount; i++) {
      const px = x0 + rng() * size;
      const pz = z0 + rng() * size;
      const py = this.height(px, pz);
      
      // Skip if in town, road, or water
      let inTown = false;
      for (const town of TOWN_CENTERS.values()) {
        if (Math.hypot(px - town.x, pz - town.z) < town.radius * 0.9) { inTown = true; break; }
      }
      if (inTown || this.roadFactor(px, pz) > 0.35) continue;
      
      // Check water
      let inWater = false;
      for (const wb of this.waterBodies.values()) {
        if (wb.type === 'lake' && px >= wb.bounds.minX && px <= wb.bounds.maxX && pz >= wb.bounds.minZ && pz <= wb.bounds.maxZ) {
          inWater = true; break;
        }
      }
      if (inWater) continue;

      let pieces: Part[] = [];
      const r = rng();
      
      // Tree clusters for forests
      if (region.biome === 'forest' || region.biome === 'temperate') {
        if (r < 0.7) {
          const cluster = treeCluster(5 + rng() * 3, region.biome, rng, detailedTrees);
          for (const p of cluster) { p.geo.translate(px, py, pz); props.push(p); }
          continue;
        }
      }

      if (region.biome === 'forest' || region.biome === 'temperate' || region.biome === 'swamp') {
        pieces = r < 0.42
          ? pineTree(6 + rng() * 7, region.biome === 'swamp' ? 0x36503a : 0x2f643e, 0x5a4030, detailedTrees, rng)
          : broadTree(5 + rng() * 6, region.biome === 'swamp' ? 0x3b5138 : 0x527943, 0x6a4a34, detailedTrees, rng);
        if (region.biome === 'swamp' && rng() < 0.25) pieces = deadTree(4 + rng() * 5, 0x403b37);
      } else if (region.biome === 'mountain' || region.biome === 'snow') {
        pieces = rng() < 0.55
          ? pineTree(5 + rng() * 6, region.biome === 'snow' ? 0x6b8790 : 0x365047, 0x5a4030, detailedTrees, rng)
          : rock(0.8 + rng() * 2.4, region.biome === 'snow' ? 0xbccbd2 : 0x686b70, rng);
      } else if (region.biome === 'desert') {
        pieces = rng() < 0.3 ? cactus(2 + rng() * 2.5, 0x6a8a4a) : rock(0.7 + rng() * 2.2, 0xc0a878, rng);
      } else if (region.biome === 'volcanic') {
        pieces = rng() < 0.65 ? rock(1 + rng() * 3, 0x3b2b31, rng) : deadTree(4 + rng() * 5, 0x33272d);
      } else if (region.biome === 'sky') {
        pieces = rock(1 + rng() * 3, 0x8fa8bd, rng);
      } else {
        pieces = rng() < 0.4 ? broadTree(4 + rng() * 5, 0x6c7a42) : grassTuft(0x6e9c4b, rng);
      }
      for (const p of pieces) { p.geo.translate(px, py, pz); props.push(p); }
    }
    if (props.length) {
      const mesh = mergedMesh(props);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    // Flowers
    const flowers: Part[] = [];
    for (let i = 0; i < 12; i++) {
      const px = x0 + rng() * size, pz = z0 + rng() * size;
      const py = this.height(px, pz);
      // Skip water
      let inWater = false;
      for (const wb of this.waterBodies.values()) {
        if (wb.type === 'lake' && px >= wb.bounds.minX && px <= wb.bounds.maxX && pz >= wb.bounds.minZ && pz <= wb.bounds.maxZ) {
          inWater = true; break;
        }
      }
      if (inWater) continue;
      const f = flower([0xffd4e8, 0xffef8a, 0x9fe8ff][Math.floor(rng() * 3)]);
      for (const p of f) { p.geo.translate(px, py, pz); flowers.push(p); }
    }
    if (flowers.length) group.add(mergedMesh(flowers));

    this.group.add(group);
    this.sectors.set(id, { id, x: x0, z: z0, size, group, biome: region.biome, regionId: region.id });
  }

  collide(x: number, z: number, radius: number) {
    // Bridges are passable ground and must be checked before terrain blockers.
    for (const bridge of this.bridges.values()) {
      const c = bridge.colliders[0];
      const dx = x - c.x;
      const dz = z - c.z;
      if (Math.abs(dx) < c.hw + radius && Math.abs(dz) < c.hd + radius) return false;
    }
    // Gate state changes at runtime, so gates have a separate static index.
    if (this.gatesClosed && !this.guildGateAccess) {
      const blockedByGate = this.gateGrid.forEachNear(x, z, radius, g => {
        const dx = x - g.x;
        const dz = z - g.z;
        return Math.abs(dx) < g.hw + radius && Math.abs(dz) < g.hd + radius;
      });
      if (blockedByGate) return true;
    }
    return this.colliderGrid.forEachNear(x, z, radius, c => {
      const dx = x - c.x;
      const dz = z - c.z;
      return Math.abs(dx) < c.hw + radius && Math.abs(dz) < c.hd + radius;
    });
  }

  setGatesClosed(closed: boolean) {
    this.gatesClosed = closed;
    for (const g of this.gateColliders) {
      // Visual feedback handled by town instance
    }
  }

  setGuildGateAccess(certified: boolean) {
    this.guildGateAccess = certified;
  }

  setTownDamage(townId: string, severity: number) {
    const town = this.towns.get(townId)?.instance;
    if (town) this.villageAftermath.apply(town, severity);
  }

  nearestPoi(x: number, z: number, max = 100) {
    let best = POIS[0];
    let bd = max * max;
    for (const p of POIS) {
      const d = (p.pos[0] - x) ** 2 + (p.pos[1] - z) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  nearestDungeonThreshold(x: number, z: number, radius?: number) {
    return nearestDungeonThreshold(POIS, x, z, radius);
  }

  townAt(x: number, z: number, slack = 6): TownPlacement | undefined {
    for (const place of this.towns.values()) {
      if (Math.hypot(x - place.center.x, z - place.center.z) < place.radius + slack) return place;
    }
    return undefined;
  }

  nearestTown(x: number, z: number): TownPlacement | undefined {
    let best: TownPlacement | undefined;
    let bd = Infinity;
    for (const place of this.towns.values()) {
      const d = Math.hypot(x - place.center.x, z - place.center.z);
      if (d < bd) { bd = d; best = place; }
    }
    return best;
  }

  npcWorldPosition(townId: string, local: [number, number]): THREE.Vector3 {
    const place = this.towns.get(townId);
    const x = place ? place.center.x + local[0] : local[0];
    const z = place ? place.center.z + local[1] : local[1];
    return new THREE.Vector3(x, this.height(x, z), z);
  }

  nearestBuilding(x: number, z: number, kinds?: string[]): { kind: string; name: string; pos: THREE.Vector3 } | undefined {
    let best: { kind: string; name: string; pos: THREE.Vector3 } | undefined;
    let bd = Infinity;
    for (const place of this.towns.values()) {
      for (const b of place.instance.buildings) {
        if (kinds && !kinds.includes(b.kind)) continue;
        const bx = place.center.x + b.pos.x;
        const bz = place.center.z + b.pos.z;
        const d = Math.hypot(x - bx, z - bz);
        if (d < bd) { bd = d; best = { kind: b.kind, name: b.name, pos: new THREE.Vector3(bx, b.pos.y, bz) }; }
      }
    }
    return best;
  }

  buildingById(id: string): { building: TownBuilding; townId: string } | undefined {
    for (const [townId, place] of this.towns) {
      const building = place.instance.buildings.find(candidate => candidate.id === id);
      if (building) return { building, townId };
    }
    return undefined;
  }

  getWaterBodyAt(x: number, z: number): WaterBody | undefined {
    for (const wb of this.waterBodies.values()) {
      if (wb.type === 'lake' && x >= wb.bounds.minX && x <= wb.bounds.maxX && z >= wb.bounds.minZ && z <= wb.bounds.maxZ) {
        return wb;
      }
      if (wb.type === 'river' && wb.flowDir) {
        const dx = x - wb.bounds.minX, dz = z - wb.bounds.minZ;
        const proj = dx * wb.flowDir.x + dz * wb.flowDir.y;
        if (proj > 0 && proj < (wb.bounds.maxX - wb.bounds.minX)) {
          const perp = Math.abs(dx * wb.flowDir.y - dz * wb.flowDir.x);
          if (perp < 15) return wb;
        }
      }
    }
    return undefined;
  }

  getBridgeAt(x: number, z: number): BridgeData | undefined {
    for (const bridge of this.bridges.values()) {
      const dx = x - bridge.colliders[0].x;
      const dz = z - bridge.colliders[0].z;
      if (Math.abs(dx) < bridge.colliders[0].hw + 1 && Math.abs(dz) < bridge.colliders[0].hd + 1) {
        return bridge;
      }
    }
    return undefined;
  }
}

export { REGIONS, POIS, regionAt, regionById, poiById };
