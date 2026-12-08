import type { NpcDef } from '../data/types';
import * as THREE from 'three';

export type NpcIntent = 'patrol' | 'defend' | 'work' | 'rest' | 'socialize' | 'mission' | 'heal' | 'court';
export interface NpcDecision {
  intent: NpcIntent;
  target: THREE.Vector3;
  speed: number;
  label: string;
}
export interface NpcContext {
  id: string;
  role: string;
  hour: number;
  position: THREE.Vector3;
  home: THREE.Vector3;
  work: THREE.Vector3;
  player: THREE.Vector3;
  playerHpRatio: number;
  threat?: THREE.Vector3;
  threatDistance: number;
  day: number;
}

const hash = (id: string) => { let h = 0; for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0; return Math.abs(h); };

/** Utility AI pequeña y escalonada. Decide intenciones; NpcActors dirige el cuerpo. */
export function npcScheduleAt(schedule: NpcDef['schedule'], hour: number) {
  return schedule.find(({ h0, h1 }) => h0 < h1 ? hour >= h0 && hour < h1 : h0 > h1 && (hour >= h0 || hour < h1));
}

export class NpcBrain {
  decision: NpcDecision;
  private timer = 0;
  private readonly target = new THREE.Vector3();

  constructor(private role: string, private schedule: NpcDef['schedule'] = [],
    private offset: [number, number] = [0, 0], private profession?: NpcDef['profession']) {
    this.decision = { intent: role === 'guard' ? 'patrol' : role === 'king' ? 'court' : 'work', target: new THREE.Vector3(), speed: 0.8, label: 'Trabajando' };
  }

  update(dt: number, ctx: NpcContext): NpcDecision {
    this.timer -= dt;
    if (this.timer > 0) return this.decision;
    this.timer = 0.35 + (hash(ctx.id) % 20) / 100;
    const fightingRole = this.role === 'guard' || this.role === 'adventurer' || this.role === 'king';
    if (ctx.threat && ctx.threatDistance < (fightingRole ? 24 : 14)) {
      if (fightingRole) return this.set('defend', ctx.threat, 2.5, 'Defendiendo el reino');
      const away = ctx.position.clone().sub(ctx.threat).setY(0).normalize().multiplyScalar(8).add(ctx.position);
      return this.set('rest', away, 1.7, 'Buscando refugio');
    }
    if ((this.role === 'priest' || this.role === 'healer') && ctx.playerHpRatio < 0.55 && ctx.position.distanceTo(ctx.player) < 8) {
      return this.set('heal', ctx.player, 1.25, 'Atendiendo heridos');
    }
    const appointment = npcScheduleAt(this.schedule, ctx.hour);
    if (appointment && this.role !== 'king') {
      const { place, pos } = appointment;
      const guard = this.role === 'guard';
      const adventurer = this.role === 'adventurer';
      if (place === 'home') return this.set('rest', ctx.home, 1.15, 'Volviendo a casa');
      const waypoint = pos ? this.target.set(pos[0] + this.offset[0], 0, pos[1] + this.offset[1]) : ctx.work;
      if (place === 'patrol') {
        const phase = Math.floor(ctx.hour * 3 + hash(ctx.id) % 4) % 4;
        const baseX = waypoint.x, baseZ = waypoint.z;
        this.target.set(baseX + (phase < 2 ? 3 : -3), 0, baseZ + (phase % 2 ? 2.5 : -2.5));
        return this.set('patrol', this.target, 1.15, 'Patrullando su puesto');
      }
      if (place === 'tavern') return this.set('socialize', waypoint, 1.05, 'Descansando en la posada');
      if (place === 'guild' && adventurer && ctx.hour >= 9 && ctx.hour < 17) {
        const progress = Math.floor(ctx.hour * 2) % 4;
        return this.set('mission', progress < 2 ? this.guildMission(ctx.day, ctx.id, ctx.work) : waypoint, 1.4, 'En contrato del gremio');
      }
      const activity = this.profession === 'cook' ? place === 'market' ? 'Vendiendo la hornada' : 'Amasando pan'
        : this.role === 'blacksmith' ? 'Forjando herramientas'
        : this.role === 'alchemist' ? 'Preparando extractos'
        : guard ? 'Vigilando el puesto'
        : place === 'market' ? 'Atendiendo el mercado'
        : place === 'temple' ? 'Atendiendo el santuario'
        : place === 'guild' ? 'Atendiendo el gremio' : 'Trabajando';
      return this.set('work', waypoint, 1.2, activity);
    }
    if (this.role === 'king') {
      if (ctx.hour >= 23 || ctx.hour < 6) return this.set('rest', ctx.home, 0.7, 'Descansando en el castillo');
      const step = (hash(ctx.id) + Math.floor(ctx.day)) % 3;
      const offset = step === 0 ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(step === 1 ? 2.2 : -2.2, 0, 1.5);
      return this.set('court', ctx.work.clone().add(offset), 0.7, 'En audiencia real');
    }
    if (this.role === 'guard') {
      const angle = (ctx.day * 0.7 + hash(ctx.id)) % (Math.PI * 2);
      const target = ctx.work.clone().add(new THREE.Vector3(Math.cos(angle) * 8, 0, Math.sin(angle) * 8));
      return this.set('patrol', target, 0.95, 'Patrullando');
    }
    if (this.role === 'merchant') {
      if (ctx.hour >= 22 || ctx.hour < 6) return this.set('rest', ctx.home, 0.7, 'Cerrando el puesto');
      const sway = ((hash(ctx.id) + ctx.hour) % 2 ? 1 : -1) * 1.4;
      return this.set('work', ctx.work.clone().add(new THREE.Vector3(sway, 0, 0)), 0.65, 'Atendiendo el mercado');
    }
    if (this.role === 'adventurer' && ctx.hour >= 9 && ctx.hour < 17) {
      // Salida de contrato del gremio: recorre la puerta y vuelve al tablón.
      const mission = this.guildMission(ctx.day, ctx.id, ctx.work);
      const phase = (ctx.hour + (hash(ctx.id) % 3)) % 8;
      const target = phase < 4 ? mission : ctx.work;
      return this.set('mission', target, 1.25, 'En misión del gremio');
    }
    if (ctx.hour >= 22 || ctx.hour < 6) return this.set('rest', ctx.home, 0.7, 'Descansando');
    if (this.role === 'villager' && ctx.hour >= 12 && ctx.hour < 15) {
      const angle = (hash(ctx.id) % 628) / 100;
      return this.set('socialize', ctx.work.clone().add(new THREE.Vector3(Math.cos(angle) * 4, 0, Math.sin(angle) * 4)), 0.6, 'Socializando');
    }
    return this.set('work', ctx.work, 0.8, 'Trabajando');
  }

  guildMission(day: number, id: string, origin = new THREE.Vector3()) {
    const seed = hash(`${day}:${id}`);
    const side = seed % 2 ? 1 : -1;
    return origin.clone().add(new THREE.Vector3(side * (28 + seed % 15), 0, -24 - seed % 20));
  }

  private set(intent: NpcIntent, target: THREE.Vector3, speed: number, label: string) {
    this.decision.intent = intent;
    this.decision.target.copy(target);
    this.decision.speed = speed;
    this.decision.label = label;
    return this.decision;
  }
}
