// ============================================================================
//  ISEKAI — Modelo en primera persona (mano + arma)
//
//  Se acopla a la cámara y da la sensación de primera persona anime:
//  mano enguantada, arma visible, retroceso al golpear y balanceo al caminar.
// ============================================================================

import * as THREE from 'three';
import { finishSurface, type SurfaceKind } from '../render/TextureGen';

function firstPersonMaterial(color: number, kind: SurfaceKind, emissive = 0) {
  return finishSurface(new THREE.MeshStandardMaterial({ color, emissive,
    roughness: kind === 'metal' ? 0.46 : 0.84, metalness: kind === 'metal' ? 0.7 : 0,
  }), kind);
}

export interface ViewModelOptions {
  camera: THREE.PerspectiveCamera;
  skin?: number;
  outfit?: number;
  glove?: number;
}

interface WeaponSpec {
  blade: number;
  bladeLen: number;
  bladeW: number;
  guard: number;
  grip: number;
  style: 'sword' | 'axe' | 'staff' | 'bow' | 'dagger' | 'fist' | 'scythe' | 'hammer';
}

export interface WeaponStrikeMotion {
  pitch: number;
  yaw: number;
  roll: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

const STRIKE_MOTIONS: Record<WeaponSpec['style'], WeaponStrikeMotion> = {
  sword: { pitch: 0.08, yaw: -0.34, roll: 0.42, offsetX: 0.04, offsetY: 0.02, offsetZ: -0.03 },
  axe: { pitch: 0.16, yaw: -0.2, roll: 0.72, offsetX: 0.06, offsetY: 0.01, offsetZ: -0.02 },
  hammer: { pitch: 0.56, yaw: -0.08, roll: 0.16, offsetX: 0.01, offsetY: 0.06, offsetZ: -0.06 },
  staff: { pitch: 0.38, yaw: 0.12, roll: 0.18, offsetX: 0, offsetY: 0.04, offsetZ: -0.05 },
  bow: { pitch: -0.08, yaw: 0, roll: -0.04, offsetX: 0, offsetY: 0, offsetZ: -0.12 },
  dagger: { pitch: 0.02, yaw: -0.12, roll: 0.18, offsetX: 0, offsetY: 0, offsetZ: -0.14 },
  fist: { pitch: 0.04, yaw: -0.1, roll: 0.06, offsetX: 0, offsetY: 0.01, offsetZ: -0.14 },
  scythe: { pitch: -0.1, yaw: -0.42, roll: 0.54, offsetX: 0.08, offsetY: 0.03, offsetZ: -0.03 },
};

export function weaponStrikeMotion(style: WeaponSpec['style']): WeaponStrikeMotion {
  return STRIKE_MOTIONS[style];
}

const WEAPONS: Record<string, WeaponSpec> = {
  sword: { blade: 0xd7e2ef, bladeLen: 0.86, bladeW: 0.075, guard: 0xc08a4a, grip: 0x4b3428, style: 'sword' },
  machete: { blade: 0xe8f0f8, bladeLen: 0.78, bladeW: 0.13, guard: 0x7a5a3a, grip: 0x3a2c28, style: 'sword' },
  greatsword: { blade: 0xdde6f2, bladeLen: 1.25, bladeW: 0.12, guard: 0xb08a3a, grip: 0x3a2c28, style: 'sword' },
  spear: { blade: 0xd7e2ef, bladeLen: 1.1, bladeW: 0.07, guard: 0x8a6a3a, grip: 0x5a4030, style: 'sword' },
  dagger: { blade: 0xe4ecf5, bladeLen: 0.42, bladeW: 0.06, guard: 0xb08a3a, grip: 0x3a2c28, style: 'dagger' },
  axe: { blade: 0xc8d2de, bladeLen: 0.62, bladeW: 0.16, guard: 0x6a4a2a, grip: 0x5a4030, style: 'axe' },
  hammer: { blade: 0x9aa2ac, bladeLen: 0.5, bladeW: 0.18, guard: 0x6a4a2a, grip: 0x5a4030, style: 'hammer' },
  staff: { blade: 0x9fe8ff, bladeLen: 1.35, bladeW: 0.07, guard: 0xd8b46a, grip: 0x6a4a2a, style: 'staff' },
  scythe: { blade: 0xcfd8e6, bladeLen: 1.1, bladeW: 0.1, guard: 0x8a6a3a, grip: 0x3a2c28, style: 'scythe' },
  bow: { blade: 0x8a6a3a, bladeLen: 0.9, bladeW: 0.05, guard: 0xc08a4a, grip: 0x5a4030, style: 'bow' },
  crossbow: { blade: 0x7a5a3a, bladeLen: 0.7, bladeW: 0.08, guard: 0xa8a29a, grip: 0x4a3428, style: 'bow' },
  shield: { blade: 0xa8a29a, bladeLen: 0.5, bladeW: 0.3, guard: 0xc08a4a, grip: 0x4a3428, style: 'sword' },
  fists: { blade: 0xffffff, bladeLen: 0, bladeW: 0, guard: 0xffffff, grip: 0xffffff, style: 'fist' },
  magic: { blade: 0xc56bff, bladeLen: 0.9, bladeW: 0.07, guard: 0xd8b46a, grip: 0x3a2c58, style: 'sword' },
};

function detectStyle(itemId: string): WeaponSpec {
  const id = itemId.toLowerCase();
  if (id.includes('staff') || id.includes('cayado') || id.includes('bastón')) return WEAPONS.staff;
  if (id.includes('bow') || id.includes('arco') || id.includes('ballesta')) return WEAPONS.bow;
  if (id.includes('axe') || id.includes('hacha')) return WEAPONS.axe;
  if (id.includes('hammer') || id.includes('martillo')) return WEAPONS.hammer;
  if (id.includes('scythe') || id.includes('guadaña')) return WEAPONS.scythe;
  if (id.includes('dagger') || id.includes('daga') || id.includes('punyo')) return WEAPONS.dagger;
  if (id.includes('great') || id.includes('mandoble') || id.includes(' greatsword')) return WEAPONS.greatsword;
  if (id.includes('spear') || id.includes('lanza')) return WEAPONS.spear;
  if (id.includes('shield') || id.includes('escudo')) return WEAPONS.shield;
  if (id.includes('fist') || id.includes('puño') || id.includes('mano')) return WEAPONS.fists;
  if (id.includes('magic') || id.includes('magia')) return WEAPONS.magic;
  return WEAPONS.sword;
}

export class ViewModel {
  readonly group = new THREE.Group();
  private arm = new THREE.Group();
  private shieldArm = new THREE.Group();
  private shieldPlate = new THREE.Group();
  private weaponGroup = new THREE.Group();
  private phase = 0;
  private recoil = 0;
  private swingT = 1;
  private swingDuration = 0.34;
  private swingPower = 0;
  private castProgress = 1;
  private weaponStyle: WeaponSpec['style'] = 'sword';
  private currentWeaponId = '';
  private shieldId = '';
  private blocking = false;
  private blockBlend = 0;
  private bob = 0;
  private opts: ViewModelOptions;
  private muzzle?: THREE.PointLight;

  constructor(opts: ViewModelOptions) {
    this.opts = opts;
    this.group.name = 'viewmodel';
    this.group.renderOrder = 30;
    this.group.add(this.arm, this.shieldArm);
    this.buildArm();
    this.buildShieldArm();
    this.buildWeapon('espada_oxidada');
    opts.camera.add(this.group);
  }

  private buildArm() {
    const skin = this.opts.skin ?? 0xf2c9a6;
    const outfit = this.opts.outfit ?? 0x3b4a6b;
    const glove = this.opts.glove ?? 0x4a3428;
    // Manga
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 3, 7), firstPersonMaterial(outfit, 'fabric'));
    sleeve.position.set(0.02, -0.22, 0.04);
    sleeve.rotation.x = 0.5;
    this.arm.add(sleeve);
    // Guante
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.17), firstPersonMaterial(glove, 'leather'));
    hand.position.set(0.02, -0.42, 0.16);
    this.arm.add(hand);
    // Dedos (detalle)
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.07), firstPersonMaterial(glove, 'leather'));
    fingers.position.set(0.02, -0.45, 0.27);
    this.arm.add(fingers);
    // Piel del antebrazo
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 3, 6), firstPersonMaterial(skin, 'skin'));
    forearm.position.set(0.03, -0.08, -0.04);
    forearm.rotation.x = 0.5;
    this.arm.add(forearm);
    this.arm.position.set(0.27, -0.24, -0.44);
    this.arm.rotation.set(-0.16, 0.22, 0.06);
  }

  private buildShieldArm() {
    this.shieldArm.name = 'first-person-shield-arm';
    this.shieldPlate.name = 'first-person-shield-plate';
    const skin = this.opts.skin ?? 0xf2c9a6;
    const outfit = this.opts.outfit ?? 0x3b4a6b;
    const glove = this.opts.glove ?? 0x4a3428;
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.32, 3, 7), firstPersonMaterial(outfit, 'fabric'));
    sleeve.position.set(-0.015, -0.2, 0.02);
    sleeve.rotation.x = 0.45;
    this.shieldArm.add(sleeve);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 3, 6), firstPersonMaterial(skin, 'skin'));
    forearm.position.set(-0.01, -0.08, -0.035);
    forearm.rotation.x = 0.48;
    this.shieldArm.add(forearm);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.16), firstPersonMaterial(glove, 'leather'));
    hand.position.set(0, -0.39, 0.15);
    this.shieldArm.add(hand);
    this.shieldArm.add(this.shieldPlate);
    this.shieldArm.position.set(-0.3, -0.26, -0.44);
    this.shieldArm.rotation.set(-0.16, -0.22, -0.06);
    this.shieldArm.visible = false;
  }

  private buildShield(itemId: string) {
    this.shieldPlate.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) if (material instanceof THREE.MeshStandardMaterial) material.dispose();
      }
    });
    this.shieldPlate.clear();
    const wood = itemId.includes('madera') || itemId.includes('tablas');
    const enchanted = /hechiz|dragon|eterno|tormenta|acro/.test(itemId);
    const bodyColor = wood ? 0x875331 : enchanted ? 0x344f72 : 0x718194;
    const trimColor = enchanted ? 0x68d8f0 : wood ? 0xc08a4a : 0xc9d5df;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.34);
    shape.lineTo(0.3, 0.22);
    shape.lineTo(0.25, -0.13);
    shape.quadraticCurveTo(0, -0.45, -0.25, -0.13);
    shape.lineTo(-0.3, 0.22);
    shape.closePath();
    const plate = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: 0.065, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.018, bevelThickness: 0.02 }),
      firstPersonMaterial(bodyColor, wood ? 'wood' : 'metal'),
    );
    this.shieldPlate.add(plate);
    const boss = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), firstPersonMaterial(trimColor, 'metal'));
    boss.position.set(0, -0.015, 0.095);
    this.shieldPlate.add(boss);
    if (wood || enchanted) {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.31, 0.018), firstPersonMaterial(trimColor, 'metal'));
      crest.position.set(0, -0.025, 0.085);
      this.shieldPlate.add(crest);
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.018), firstPersonMaterial(trimColor, 'metal'));
      crossbar.position.set(0, 0.045, 0.085);
      this.shieldPlate.add(crossbar);
    }
    this.shieldPlate.position.set(-0.015, -0.32, 0.17);
  }

  setShield(itemId?: string) {
    const nextId = itemId ?? '';
    if (nextId === this.shieldId) return;
    this.shieldId = nextId;
    this.shieldArm.visible = !!nextId;
    if (nextId) this.buildShield(nextId);
    else {
      this.shieldPlate.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          if (object.material instanceof THREE.MeshStandardMaterial) object.material.dispose();
        }
      });
      this.shieldPlate.clear();
    }
  }

  setBlocking(blocking: boolean) {
    this.blocking = blocking;
  }

  private buildWeapon(itemId: string) {
    if (this.weaponGroup.parent) this.weaponGroup.parent.remove(this.weaponGroup);
    this.weaponGroup.traverse(object => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    this.weaponGroup = new THREE.Group();
    this.currentWeaponId = itemId;
    this.muzzle = undefined;
    const spec = detectStyle(itemId);
    this.weaponStyle = spec.style;
    const g = this.weaponGroup;

    if (spec.style === 'fist') {
      const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.12), firstPersonMaterial(0x8a6a4a, 'leather'));
      knuckle.position.set(0, -0.5, 0.1);
      g.add(knuckle);
    } else if (spec.style === 'bow') {
      const limb = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 5, 14, Math.PI * 1.15), firstPersonMaterial(spec.grip, 'wood'));
      limb.rotation.set(Math.PI / 2, 0, Math.PI * 0.42);
      limb.position.set(0.02, -0.42, 0.14);
      g.add(limb);
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.66, 4), firstPersonMaterial(0xe8e0d0, 'fabric'));
      string.position.set(0.02, -0.42, 0.16);
      string.rotation.z = 0.12;
      g.add(string);
    } else {
      // Empuñadura
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.2, 7), firstPersonMaterial(spec.grip, 'wood'));
      grip.position.set(0, -0.44, 0.1);
      g.add(grip);
      // Guarda
      const guard = new THREE.Mesh(new THREE.BoxGeometry(spec.style === 'staff' ? 0.07 : 0.22, 0.05, 0.07), firstPersonMaterial(spec.guard, 'metal'));
      guard.position.set(0, -0.33, 0.1);
      g.add(guard);
      // Hoja / asta
      if (spec.style === 'staff') {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, spec.bladeLen, 7), firstPersonMaterial(spec.grip, 'wood'));
        shaft.position.set(0, -0.33 + spec.bladeLen / 2, 0.1);
        g.add(shaft);
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 1), firstPersonMaterial(spec.blade, 'metal', spec.blade));
        orb.position.set(0, -0.33 + spec.bladeLen, 0.1);
        g.add(orb);
        this.muzzle = new THREE.PointLight(spec.blade, 1.4, 4);
        this.muzzle.position.copy(orb.position);
        g.add(this.muzzle);
      } else if (spec.style === 'axe') {
        const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.62, 6), firstPersonMaterial(spec.grip, 'wood'));
        haft.position.set(0, -0.5, 0.1);
        g.add(haft);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.26), firstPersonMaterial(spec.blade, 'metal'));
        head.position.set(0, -0.26, 0.14);
        head.rotation.z = 0.18;
        g.add(head);
      } else if (spec.style === 'hammer') {
        const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.58, 6), firstPersonMaterial(spec.grip, 'wood'));
        haft.position.set(0, -0.52, 0.1);
        g.add(haft);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.2), firstPersonMaterial(spec.blade, 'metal'));
        head.position.set(0, -0.22, 0.12);
        g.add(head);
      } else if (spec.style === 'scythe') {
        const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.1, 6), firstPersonMaterial(spec.grip, 'wood'));
        haft.position.set(0, -0.66, 0.1);
        g.add(haft);
        const blade = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.03, 5, 12, Math.PI * 0.7), firstPersonMaterial(spec.blade, 'metal'));
        blade.position.set(0.16, -0.16, 0.1);
        blade.rotation.set(0, 0, 0.5);
        g.add(blade);
      } else {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(spec.bladeW, spec.bladeLen, 0.028), firstPersonMaterial(spec.blade, 'metal'));
        blade.position.set(0, -0.33 - spec.bladeLen / 2 + 0.05, 0.1);
        g.add(blade);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(spec.bladeW * 0.72, 0.14, 4), firstPersonMaterial(spec.blade, 'metal'));
        tip.position.set(0, -0.33 - spec.bladeLen - 0.02, 0.1);
        tip.rotation.x = Math.PI;
        g.add(tip);
        // Fulminante en las armas mágicas
        if (itemId.toLowerCase().includes('magic')) {
          const glow = new THREE.Mesh(
            new THREE.PlaneGeometry(spec.bladeW * 1.6, spec.bladeLen * 0.9),
            finishSurface(new THREE.MeshStandardMaterial({
              color: spec.blade, emissive: spec.blade, emissiveIntensity: 1.6,
              transparent: true, opacity: 0.45, depthWrite: false,
            }), 'metal'),
          );
          glow.position.set(0, -0.33 - spec.bladeLen / 2, 0.115);
          g.add(glow);
        }
      }
    }
    this.arm.add(this.weaponGroup);
  }

  /** Cambia el arma visible (id del item equipado). */
  setWeapon(itemId: string) {
    if (itemId === this.currentWeaponId) return;
    this.buildWeapon(itemId);
  }

  /** Dispara el retroceso (ataque). */
  strike(heavy = false, weaponSpeed = 1, duration?: number) {
    const speed = Number.isFinite(weaponSpeed) ? Math.max(0.5, Math.min(2, weaponSpeed)) : 1;
    this.recoil = 0;
    this.castProgress = 1;
    this.swingT = 0;
    this.swingDuration = duration ?? (heavy ? 0.48 : 0.34) / speed;
    this.swingPower = heavy ? 1.3 : 1;
  }

  playCast() {
    this.castProgress = 0;
    this.swingPower = 0;
    this.recoil = 0;
  }

  update(dt: number, moving: boolean, sprinting: boolean) {
    this.castProgress = Math.min(1, this.castProgress + dt / 0.5);
    const cast = Math.sin(Math.PI * this.castProgress) ** 2;
    this.phase += dt * (sprinting ? 13 : moving ? 9 : 2.4);
    this.recoil = Math.max(0, this.recoil - dt * 3.6);
    if (this.swingPower > 0) {
      const previous = this.swingT;
      this.swingT = Math.min(1, this.swingT + dt / this.swingDuration);
      const impact = this.swingPower > 1 ? 0.55 : 0.47;
      if (previous < impact && this.swingT >= impact) this.recoil = this.swingPower;
      if (this.swingT >= 1) this.swingPower = 0;
    }
    const wind = this.swingPower > 1 ? 0.41 : 0.30;
    const stroke = this.swingT < wind
      ? -0.32 * Math.sin(Math.PI * this.swingT / wind)
      : Math.sin(Math.PI * (this.swingT - wind) / (1 - wind));
    const strike = stroke * this.swingPower;
    const bobAmp = moving ? (sprinting ? 0.022 : 0.012) : 0.004;
    this.bob = Math.sin(this.phase) * bobAmp;

    const swayX = Math.sin(this.phase * 0.5) * (moving ? 0.02 : 0.008);
    const swayY = Math.cos(this.phase) * bobAmp;
    const blockTarget = this.blocking ? 1 : 0;
    this.blockBlend += (blockTarget - this.blockBlend) * Math.min(1, dt * 14);

    // Retroceso: el arma va hacia atrás y hacia arriba.
    const back = this.recoil * this.recoil;
    const motion = STRIKE_MOTIONS[this.weaponStyle];
    const weaponBlockBlend = this.shieldId ? 0 : this.blockBlend;
    this.arm.position.set(
      0.27 - back * 0.05 + swayX + motion.offsetX * strike - weaponBlockBlend * 0.06,
      -0.24 + back * 0.045 + swayY + motion.offsetY * strike + weaponBlockBlend * 0.06 - cast * 0.1,
      -0.44 + back * 0.09 + motion.offsetZ * strike + weaponBlockBlend * 0.1 + cast * 0.05,
    );
    this.arm.rotation.set(
      -0.16 + back * 0.55 + motion.pitch * strike,
      0.22 + motion.yaw * strike - weaponBlockBlend * 0.12,
      0.06 + motion.roll * strike + weaponBlockBlend * 0.22,
    );
    this.shieldArm.position.set(
      -0.3 + swayX * 0.45 - this.blockBlend * 0.1 + cast * 0.1,
      -0.26 + swayY * 0.4 + this.blockBlend * 0.09 + cast * 0.2,
      -0.44 + this.blockBlend * 0.17 - cast * 0.16,
    );
    this.shieldArm.rotation.set(
      -0.16 - this.blockBlend * 0.42 - cast * 0.55,
      -0.22 + this.blockBlend * 0.1 + cast * 0.38,
      -0.06 - this.blockBlend * 0.18 + cast * 0.16,
    );
    if (this.muzzle) {
      this.muzzle.intensity = 1.1 + Math.sin(this.phase * 2) * 0.3 + back * 2.4;
    }
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.group.traverse((o: any) => {
      if (o.geometry) o.geometry.dispose();
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      for (const material of materials) if (material instanceof THREE.MeshStandardMaterial) material.dispose();
    });
  }
}
