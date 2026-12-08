// ============================================================================
//  ISEKAI — Cámara en tercera persona "over-the-shoulder"
//
//  Objetivos:
//   · Mirar con total libertad sin que el cuerpo del jugador gire bruscamente.
//   · Hombro desplazado para no tapar al personaje con el HUD.
//   · Colisión con terreno y edificios (la cámara nunca se mete dentro de una
//     casa ni bajo el suelo).
//   · Fijado de objetivo (lock-on) con encuadre automático de ambos.
//   · Zoom por rueda/pellizco y FOV dinámico al esprintar.
// ============================================================================

import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { World } from './World';

export type CameraMode = 'third' | 'first';

export interface CameraRigOptions {
  camera: THREE.PerspectiveCamera;
  input: Input;
  world: World;
  /** Suelo y colisiones dinámicos (permite interiores y mazmorras). */
  groundHeight?(x: number, z: number): number;
  collides?(x: number, z: number, radius: number): boolean;
  /** Posición del jugador (cabeza). */
  playerPosition(): THREE.Vector3;
  playerEyeHeight?(): number;
  /** Rotación Y actual del jugador. */
  playerRotation(): number;
  /** Fija la rotación del cuerpo del jugador (para auto-orientarse al atacar). */
  setPlayerRotation?(angle: number): void;
  sensitivity?: number;
  inversion?: boolean;
  /** Multiplicador extra de sensibilidad táctil. */
  touchBoost?: number;
}

export interface LockTarget {
  object: THREE.Object3D;
  /** Radio de la esfera del objetivo (para encuadre). */
  radius?: number;
}

const UP = new THREE.Vector3(0, 1, 0);

export class CameraRig {
  yaw = Math.PI;
  pitch = 0.2;
  distance = 7.4;
  private targetDistance = 7.4;
  private minDistance = 2.6;
  private maxDistance = 13;
  private shoulder = 0.72;
  private shoulderNow = 0.72;
  private focusHeight = 1.52;
  private baseFov = 58;
  private opts: CameraRigOptions;
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private lock?: LockTarget;
  private lockLostTimer = 0;
  private manualLookTime = 0;
  private aimZoom = 0;
  /** El juego se presenta siempre en primera persona; no hay cámara orbital. */
  mode: CameraMode = 'first';

  constructor(opts: CameraRigOptions) {
    this.opts = opts;
    this.baseFov = opts.camera.fov;
  }

  get isLocked() { return !!this.lock; }
  get lockedObject() { return this.lock?.object; }

  /** Fija un objetivo. El encuadre se ajusta suavemente. */
  lockOn(target: LockTarget) {
    this.lock = target;
    this.lockLostTimer = 0;
  }

  clearLock() {
    this.lock = undefined;
  }

  /** Alterna el fijado con el objetivo más cercano al centro de pantalla. */
  toggleLock(candidates: THREE.Object3D[]): boolean {
    if (this.lock) { this.clearLock(); return false; }
    const best = this.pickTarget(candidates);
    if (!best) return false;
    this.lockOn({ object: best, radius: 1 });
    return true;
  }

  /**
   * Elige el objetivo más "apuntado": el que está más cerca del centro de la
   * pantalla y dentro del cono de visión. Da sensación de apuntado libre.
   */
  pickTarget(candidates: THREE.Object3D[]): THREE.Object3D | undefined {
    const cam = this.opts.camera;
    let best: THREE.Object3D | undefined;
    let bestScore = -Infinity;
    const center = new THREE.Vector3(0, 0, 0.5).unproject(cam);
    const camDir = center.sub(cam.position).normalize();
    for (const c of candidates) {
      const to = this.tmpA.copy(c.position).sub(cam.position);
      const dist = to.length();
      if (dist > 42 || dist < 0.5) continue;
      to.normalize();
      const dot = to.dot(camDir);
      if (dot < 0.86) continue;               // fuera del cono (~30°)
      const score = dot * 2.2 - dist * 0.02;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  /** Orienta al cuerpo del jugador hacia un objetivo (auto-apuntado al atacar). */
  faceTowards(target: THREE.Vector3, maxAngle = 1.2) {
    const pos = this.opts.playerPosition();
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    if (dx * dx + dz * dz < 0.04) return;
    const angle = Math.atan2(dx, dz);
    const current = this.opts.playerRotation();
    let diff = angle - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= maxAngle && this.opts.setPlayerRotation) {
      this.opts.setPlayerRotation(angle);
    }
  }

  /** Zoom (rueda o pellizco). */
  zoom(delta: number) {
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + delta, this.minDistance, this.maxDistance);
  }

  /** Modo de apuntado (zoom suave hacia el objetivo). */
  setAiming(on: boolean) {
    this.aimZoom = on ? 1 : 0;
  }

  /** Distancia y hombro adecuados para salas con paredes cercanas. */
  setIndoor(indoor: boolean) {
    this.targetDistance = indoor ? 5.2 : 7.4;
    this.distance = this.targetDistance;
    this.minDistance = indoor ? 1.6 : 2.6;
    this.shoulder = indoor ? 0.45 : 0.72;
  }

  /** Alterna entre tercera y primera persona. */
  setMode(mode: CameraMode) { this.mode = mode; }
  toggleMode(): CameraMode { this.mode = 'first'; return this.mode; }

  /** Actualiza la cámara. Devuelve el punto al que mira (para efectos). */
  update(dt: number, sprinting = false) {
    const cam = this.opts.camera;
    const look = this.opts.input.takeLook();
    // Sensibilidad alta y sin retardo: el jugador debe girar la cámara al
    // instante, no sentirse "lento" como en una versión previa.
    const sens = (this.opts.sensitivity ?? 1) * 0.0055;
    const manual = Math.abs(look.x) > 0.01 || Math.abs(look.y) > 0.01;
    if (manual) {
      // Esquema third-person estándar: deslizar a la derecha mira a la
      // derecha; el vector de movimiento usa este mismo yaw.
      this.yaw -= look.x * sens;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + look.y * sens * (this.opts.inversion ? -1 : 1),
        -1.15, 1.15,
      );
      this.manualLookTime = 0.8;
    } else {
      this.manualLookTime = Math.max(0, this.manualLookTime - dt);
    }
    const wheel = this.opts.input.takeWheel();
    if (wheel) this.zoom(wheel * 0.008);

    // ---- objetivo fijado -------------------------------------------------
    let focus = this.tmpA.copy(this.opts.playerPosition());
    focus.y += this.focusHeight;
    if (this.lock) {
      const targetPos = this.tmpB.copy(this.lock.object.position);
      if (this.lock.object.parent) {
        targetPos.applyMatrix4(this.lock.object.parent.matrixWorld);
      }
      const toTarget = targetPos.clone().sub(focus);
      const dist = toTarget.length();
      if (dist > 55 || !isFinite(dist)) {
        this.lock = undefined;
      } else {
        const desiredYaw = Math.atan2(toTarget.x, toTarget.z);
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        // Encuadre suave: gira hacia el objetivo pero deja al jugador manda.
        const rate = this.manualLookTime > 0 ? 0.8 : 5.2;
        this.yaw += diff * Math.min(1, rate * dt);
        const desiredPitch = THREE.MathUtils.clamp(
          Math.atan2(toTarget.y - 0.6, Math.hypot(toTarget.x, toTarget.z)), -0.4, 0.75,
        );
        this.pitch += (desiredPitch - this.pitch) * Math.min(1, 2.4 * dt);
        // El foco se desplaza hacia el objetivo: los dos quedan en pantalla.
        focus.lerp(targetPos, 0.26);
        this.lockLostTimer += dt;
      }
    }

    // ---- distancia -------------------------------------------------------
    this.distance += (this.targetDistance - this.distance) * Math.min(1, 6 * dt);

    // ---- PRIMERA PERSONA --------------------------------------------------
    if (this.mode === 'first') {
      const head = this.tmpA.copy(this.opts.playerPosition());
      head.y += this.opts.playerEyeHeight?.() ?? 1.63;
      cam.position.lerp(head, 1 - Math.exp(-30 * dt));
      // Rotación directa (sin lookAt) para que el apuntado sea inmediato.
      cam.rotation.order = 'YXZ';
      // El mismo gesto vertical debe significar lo mismo en 1ª y 3ª persona.
      cam.rotation.set(-this.pitch, this.yaw, 0, 'YXZ');
      const fov = this.baseFov + (sprinting ? 8 : 0) + (this.lock ? -3 : 0);
      cam.fov += (fov - cam.fov) * Math.min(1, 8 * dt);
      cam.updateProjectionMatrix();
      return head;
    }

    const sprintZoom = sprinting ? -0.8 : 0;
    const aimZoom = this.aimZoom ? -1.6 : 0;
    const wanted = THREE.MathUtils.clamp(this.distance + sprintZoom + aimZoom, this.minDistance, this.maxDistance);

    // ---- hombro (el HUD no debe tapar al jugador) ------------------------
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const shoulderTarget = this.lock ? this.shoulder * 1.15 : this.shoulder;
    this.shoulderNow += (shoulderTarget - this.shoulderNow) * Math.min(1, 5 * dt);

    const orbit = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    const desired = focus.clone()
      .addScaledVector(orbit, wanted)
      .addScaledVector(right, this.shoulderNow);

    const safe = this.resolveCollision(focus, desired);
    cam.position.lerp(safe, 1 - Math.exp(-14 * dt));
    cam.position.copy(this.resolveCollision(focus, cam.position));

    // La cámara nunca baja del suelo.
    const ground = (this.opts.groundHeight?.(cam.position.x, cam.position.z) ?? this.opts.world.height(cam.position.x, cam.position.z)) + 0.55;
    if (cam.position.y < ground) cam.position.y = ground;

    cam.lookAt(focus);

    // ---- FOV dinámico ----------------------------------------------------
    const targetFov = this.baseFov + (sprinting ? 6 : 0) + (this.lock ? -4 : 0);
    cam.fov += (targetFov - cam.fov) * Math.min(1, 4 * dt);
    cam.updateProjectionMatrix();
    return focus;
  }

  /**
   * Reduce la distancia de la cámara si el camino está bloqueado por terreno
   * o edificios. Devuelve la primera posición libre desde el foco.
   */
  private resolveCollision(focus: THREE.Vector3, desired: THREE.Vector3): THREE.Vector3 {
    const world = this.opts.world;
    const steps = Math.max(1, Math.ceil(focus.distanceTo(desired) / 0.28));
    const point = new THREE.Vector3();
    let safeT = 1;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const p = point.lerpVectors(focus, desired, t);
      const ground = (this.opts.groundHeight?.(p.x, p.z) ?? world.height(p.x, p.z)) + 0.7;
      const hitWall = this.opts.collides?.(p.x, p.z, 0.4) ?? world.collide(p.x, p.z, 0.4);
      const blocked = p.y < ground || hitWall;
      if (blocked) {
        safeT = (i - 1) / steps;
        break;
      }
    }
    return focus.clone().lerp(desired, safeT);
  }

  /** Coloca la cámara instantáneamente (cambio de escena, carga...). */
  snap(playerPos: THREE.Vector3) {
    const focus = playerPos.clone();
    focus.y += this.focusHeight;
    if (this.mode === 'first') {
      const head = playerPos.clone();
      head.y += this.opts.playerEyeHeight?.() ?? 1.63;
      this.opts.camera.position.copy(head);
      this.opts.camera.rotation.order = 'YXZ';
      this.opts.camera.rotation.set(-this.pitch, this.yaw, 0, 'YXZ');
      return;
    }
    const orbit = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const desired = focus.clone().addScaledVector(orbit, this.distance).addScaledVector(right, this.shoulderNow);
    this.opts.camera.position.copy(this.resolveCollision(focus, desired));
    this.opts.camera.lookAt(focus);
  }

  dispose() {
    this.lock = undefined;
  }
}
