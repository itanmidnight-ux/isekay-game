import * as THREE from 'three';
import { bus } from '../core/Bus';
import type { NpcDef, ItemDef } from '../data/types';
import { ITEMS } from '../data/items';

export type NPCActivity = 
  | 'sleep' | 'wake' | 'eat_breakfast' | 'work' | 'eat_lunch' 
  | 'rest' | 'socialize' | 'eat_dinner' | 'leisure' | 'go_to_bed'
  | 'guild_work' | 'hunt' | 'gather' | 'craft' | 'trade' | 'drink'
  | 'restaurant_eat' | 'shop_browse' | 'pray' | 'train' | 'patrol';

export interface NPCSchedule {
  hour: number;
  activity: NPCActivity;
  location?: string;
  targetPos?: THREE.Vector3;
  duration?: number;
}

export interface NPCNeeds {
  hunger: number;      // 0-100
  energy: number;      // 0-100
  social: number;      // 0-100
  hygiene: number;     // 0-100
  fun: number;         // 0-100
}

export interface NPCMemory {
  knownLocations: Map<string, THREE.Vector3>;
  relationships: Map<string, number>; // npcId -> affinity (-100 to 100)
  favoriteFoods: string[];
  favoritePlaces: string[];
  routines: string[];
  lastMealTime: number;
  lastSocialTime: number;
  homePosition: THREE.Vector3;
  workPosition: THREE.Vector3;
}

export class NPCDailyLife {
  npcId: string;
  def: NpcDef;
  schedule: NPCSchedule[] = [];
  needs: NPCNeeds = { hunger: 50, energy: 80, social: 50, hygiene: 70, fun: 50 };
  memory: NPCMemory;
  currentActivity: NPCActivity = 'sleep';
  activityTimer = 0;
  activityTarget: THREE.Vector3 | null = null;
  isMoving = false;
  moveSpeed = 1.2;
  lastPositionUpdate = 0;
  position: THREE.Vector3;
  
  private rng: () => number;

  constructor(npcId: string, def: NpcDef, homePos: THREE.Vector3, workPos: THREE.Vector3) {
    this.npcId = npcId;
    this.def = def;
    this.position = homePos.clone();
    this.memory = {
      knownLocations: new Map(),
      relationships: new Map(),
      favoriteFoods: ['pan', 'queso', 'carne', 'sopa', 'fruta'],
      favoritePlaces: ['tavern', 'market', 'guild'],
      routines: [],
      lastMealTime: 0,
      lastSocialTime: 0,
      homePosition: homePos.clone(),
      workPosition: workPos.clone(),
    };
    this.rng = mulberry32(hash(npcId + def.name));
    this.generateSchedule();
    this.memory.knownLocations.set('home', homePos.clone());
    this.memory.knownLocations.set('work', workPos.clone());
  }

  generateSchedule() {
    this.schedule = [
      { hour: 0, activity: 'sleep', location: 'home', duration: 360 },
      { hour: 6, activity: 'wake', location: 'home', duration: 15 },
      { hour: 6.25, activity: 'eat_breakfast', location: 'home', duration: 30 },
      { hour: 7, activity: 'work', location: 'work', duration: 300 },
      { hour: 12, activity: 'eat_lunch', location: this.rng() < 0.4 ? 'tavern' : 'work', duration: 45 },
      { hour: 13, activity: 'work', location: 'work', duration: 240 },
      { hour: 17, activity: this.rng() < 0.3 ? 'restaurant_eat' : 'rest', location: this.rng() < 0.5 ? 'tavern' : 'home', duration: 60 },
      { hour: 18, activity: this.rng() < 0.6 ? 'socialize' : 'leisure', location: 'tavern', duration: 120 },
      { hour: 20, activity: 'eat_dinner', location: this.rng() < 0.3 ? 'tavern' : 'home', duration: 45 },
      { hour: 21, activity: 'leisure', location: 'home', duration: 90 },
      { hour: 22.5, activity: 'go_to_bed', location: 'home', duration: 15 },
      { hour: 23, activity: 'sleep', location: 'home', duration: 60 },
    ];

    // Adjust based on role
    if (this.def.role === 'guard') {
      this.schedule = this.schedule.map(s => ({
        ...s,
        activity: s.hour >= 6 && s.hour < 22 ? 'patrol' : s.activity,
        location: s.hour >= 6 && s.hour < 22 ? 'patrol_route' : s.location,
      }));
    } else if (this.def.role === 'merchant') {
      this.schedule = this.schedule.map(s => ({
        ...s,
        activity: s.hour >= 8 && s.hour < 20 ? 'trade' : s.activity,
        location: s.hour >= 8 && s.hour < 20 ? 'market' : s.location,
      }));
    } else if (this.def.role === 'blacksmith' || this.def.role === 'alchemist') {
      this.schedule = this.schedule.map(s => ({
        ...s,
        activity: s.hour >= 7 && s.hour < 19 ? 'craft' : s.activity,
        location: s.hour >= 7 && s.hour < 19 ? 'work' : s.location,
      }));
    } else if (this.def.role === 'adventurer') {
      // Adventurers have more varied schedules
      this.schedule = [
        { hour: 0, activity: 'sleep', location: 'home', duration: 420 },
        { hour: 7, activity: 'wake', location: 'home', duration: 15 },
        { hour: 7.25, activity: 'eat_breakfast', location: 'tavern', duration: 30 },
        { hour: 8, activity: this.rng() < 0.6 ? 'guild_work' : 'hunt', location: this.rng() < 0.6 ? 'guild' : 'wild', duration: 300 },
        { hour: 13, activity: 'eat_lunch', location: 'tavern', duration: 45 },
        { hour: 14, activity: this.rng() < 0.5 ? 'guild_work' : 'gather', location: this.rng() < 0.5 ? 'guild' : 'wild', duration: 240 },
        { hour: 18, activity: 'restaurant_eat', location: 'tavern', duration: 60 },
        { hour: 19, activity: 'socialize', location: 'tavern', duration: 120 },
        { hour: 21, activity: 'drink', location: 'tavern', duration: 90 },
        { hour: 22.5, activity: 'go_to_bed', location: 'home', duration: 15 },
        { hour: 23, activity: 'sleep', location: 'home', duration: 60 },
      ];
    } else if (this.def.role === 'priest') {
      this.schedule = this.schedule.map(s => ({
        ...s,
        activity: s.hour === 6 ? 'pray' : s.hour >= 8 && s.hour < 18 ? 'work' : s.activity,
        location: s.hour >= 8 && s.hour < 18 ? 'temple' : s.location,
      }));
    }
  }

  update(dt: number, hour: number, playerPos: THREE.Vector3, world: any) {
    this.updateNeeds(dt);
    this.updateActivity(hour);
    this.updateMovement(dt, world);
    this.updateSocial(dt, playerPos);
  }

  private updateNeeds(dt: number) {
    const hour = (this.activityTimer / 3600) % 24;
    const isActive = this.currentActivity !== 'sleep';
    
    this.needs.hunger = Math.max(0, this.needs.hunger - dt * (isActive ? 0.8 : 0.2));
    this.needs.energy = Math.max(0, this.needs.energy - dt * (isActive ? 1.2 : -2.0));
    this.needs.social = Math.max(0, this.needs.social - dt * 0.5);
    this.needs.hygiene = Math.max(0, this.needs.hygiene - dt * 0.3);
    this.needs.fun = Math.max(0, this.needs.fun - dt * 0.4);
    
    // Clamp
    for (const key of Object.keys(this.needs) as (keyof NPCNeeds)[]) {
      this.needs[key] = Math.min(100, Math.max(0, this.needs[key]));
    }
  }

  private updateActivity(hour: number) {
    let currentSchedule: NPCSchedule | undefined;
    for (let i = this.schedule.length - 1; i >= 0; i--) {
      if (this.schedule[i].hour <= hour) { currentSchedule = this.schedule[i]; break; }
    }
    if (currentSchedule && currentSchedule.activity !== this.currentActivity) {
      this.currentActivity = currentSchedule.activity;
      this.activityTimer = 0;
      this.setActivityTarget();
    }
    this.activityTimer += 1/60; // assuming 60fps
  }

  private setActivityTarget() {
    const locations: Record<string, THREE.Vector3> = {
      home: this.memory.homePosition,
      work: this.memory.workPosition,
      tavern: this.findNearbyTavern(),
      market: this.findNearbyMarket(),
      guild: this.findNearbyGuild(),
      temple: this.findNearbyTemple(),
      patrol_route: this.getPatrolPoint(),
      wild: this.getRandomWildPoint(),
    };

    const target = locations[this.getActivityLocation()] ?? this.memory.homePosition;
    this.activityTarget = target.clone();
    this.isMoving = target.distanceTo(this.position) > 2;
  }

  private getActivityLocation(): string {
    const activityLocations: Record<NPCActivity, string> = {
      sleep: 'home', wake: 'home', eat_breakfast: 'home', work: 'work',
      eat_lunch: 'tavern', rest: 'home', socialize: 'tavern',
      eat_dinner: 'tavern', leisure: 'home', go_to_bed: 'home',
      guild_work: 'guild', hunt: 'wild', gather: 'wild', craft: 'work',
      trade: 'market', drink: 'tavern', restaurant_eat: 'tavern',
      shop_browse: 'market', pray: 'temple', train: 'guild',
      patrol: 'patrol_route',
    };
    return activityLocations[this.currentActivity] ?? 'home';
  }

  private updateMovement(dt: number, world: any) {
    if (!this.activityTarget || !this.isMoving) return;
    
    const dist = this.position.distanceTo(this.activityTarget);
    if (dist < 1.5) {
      this.isMoving = false;
      this.position.copy(this.activityTarget);
      return;
    }

    const dir = new THREE.Vector3().subVectors(this.activityTarget, this.position).normalize();
    const step = this.moveSpeed * dt;
    const newPos = this.position.clone().addScaledVector(dir, step);
    
    // Check collision
    if (world && world.collide && !world.collide(newPos.x, newPos.z, 0.5)) {
      this.position.copy(newPos);
    }
  }

  private updateSocial(dt: number, playerPos: THREE.Vector3) {
    const distToPlayer = this.position.distanceTo(playerPos);
    if (distToPlayer < 5 && this.currentActivity !== 'sleep') {
      this.needs.social = Math.min(100, this.needs.social + dt * 2);
    }
  }

  // Action effects
  eat(foodQuality = 1) {
    this.needs.hunger = Math.min(100, this.needs.hunger + 30 * foodQuality);
    this.needs.energy = Math.min(100, this.needs.energy + 10 * foodQuality);
    this.memory.lastMealTime = Date.now();
  }

  socialize() {
    this.needs.social = Math.min(100, this.needs.social + 25);
    this.needs.fun = Math.min(100, this.needs.fun + 15);
  }

  rest() {
    this.needs.energy = Math.min(100, this.needs.energy + 40);
    this.needs.fun = Math.min(100, this.needs.fun + 10);
  }

  work() {
    this.needs.energy = Math.max(0, this.needs.energy - 5);
    this.needs.fun = Math.max(0, this.needs.fun - 3);
  }

  // Location finders
  private findNearbyTavern(): THREE.Vector3 {
    return this.memory.knownLocations.get('tavern') ?? this.memory.homePosition.clone();
  }

  private findNearbyMarket(): THREE.Vector3 {
    return this.memory.knownLocations.get('market') ?? this.memory.workPosition.clone();
  }

  private findNearbyGuild(): THREE.Vector3 {
    return this.memory.knownLocations.get('guild') ?? this.memory.workPosition.clone();
  }

  private findNearbyTemple(): THREE.Vector3 {
    return this.memory.knownLocations.get('temple') ?? this.memory.homePosition.clone();
  }

  private getPatrolPoint(): THREE.Vector3 {
    const angle = this.rng() * Math.PI * 2;
    return new THREE.Vector3(
      this.memory.workPosition.x + Math.cos(angle) * 20,
      this.memory.workPosition.y,
      this.memory.workPosition.z + Math.sin(angle) * 20
    );
  }

  private getRandomWildPoint(): THREE.Vector3 {
    const angle = this.rng() * Math.PI * 2;
    const dist = 30 + this.rng() * 50;
    return new THREE.Vector3(
      this.memory.workPosition.x + Math.cos(angle) * dist,
      this.memory.workPosition.y,
      this.memory.workPosition.z + Math.sin(angle) * dist
    );
  }

  // Public getters
  getPosition(): THREE.Vector3 { return this.position.clone(); }
  getActivity(): NPCActivity { return this.currentActivity; }
  getNeeds(): NPCNeeds { return { ...this.needs }; }
  getMemory(): NPCMemory { return this.memory; }
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
