import * as THREE from 'three';
import type { Input } from '../core/Input';
import { bus } from '../core/Bus';
import { el } from '../ui/mobile/dom';

export interface DoorState {
  id: string;
  buildingId: string;
  position: THREE.Vector3;
  rotation: number;
  isOpen: boolean;
  targetRotation: number;
  animationProgress: number;
  autoCloseTimer: number;
  interactionRadius: number;
  doorMesh: THREE.Group | THREE.Mesh;
  hingedSide: 'left' | 'right';
  swingDirection: 1 | -1;
  isLocked: boolean;
  requiredKey?: string;
}

export interface DoorInteractionPrompt {
  visible: boolean;
  position: THREE.Vector2;
  text: string;
  doorId: string;
  action: 'open' | 'close' | 'locked' | 'knock';
}

export function doorPromptState(door: Pick<DoorState, 'isOpen' | 'isLocked' | 'requiredKey'>) {
  if (door.isLocked) return {
    text: door.requiredKey ? `Cerrada (necesita: ${door.requiredKey})` : 'Cerrada con llave',
    icon: '🔒' as const, action: 'locked' as const,
  };
  if (door.isOpen) return { text: 'Entrar', icon: '🚪' as const, action: 'open' as const };
  return { text: 'Abrir puerta', icon: '🚪' as const, action: 'open' as const };
}

export interface DoorSaveState { id: string; isOpen: boolean; isLocked: boolean; requiredKey?: string; }

export class DoorSystem {
  private doors = new Map<string, DoorState>();
  private input: Input;
  private camera: THREE.Camera;
  private prompt: DoorInteractionPrompt = { visible: false, position: new THREE.Vector2(), text: '', doorId: '', action: 'open' };
  private promptElement: HTMLDivElement | null = null;
  private lastNearbyDoor: string | null = null;
  private interactionCooldown = 0;

  /** Puerta exterior más cercana y orientada al jugador. La UI móvil usa este
   * contrato para compartir exactamente la misma interacción que escritorio. */
  nearbyDoor(playerPos: THREE.Vector3, playerRot: number): DoorState | undefined {
    let nearest: DoorState | undefined;
    let nearestDist = Infinity;
    const forward = new THREE.Vector3(Math.sin(playerRot), 0, Math.cos(playerRot));
    for (const door of this.doors.values()) {
      const dist = door.position.distanceTo(playerPos);
      if (dist >= door.interactionRadius || dist >= nearestDist) continue;
      const toDoor = new THREE.Vector3().subVectors(door.position, playerPos).normalize();
      if (toDoor.dot(forward) <= 0.25) continue;
      nearest = door;
      nearestDist = dist;
    }
    return nearest;
  }

  /** Actualiza únicamente la parte visual; el consumo de interact lo hace Game. */
  updateVisual(dt: number, playerPos: THREE.Vector3, playerRot: number) {
    this.interactionCooldown = Math.max(0, this.interactionCooldown - dt);
    this.updatePrompt(dt, playerPos, playerRot);
    this.animateDoors(dt);
  }

  constructor(input: Input, camera: THREE.Camera) {
    this.input = input;
    this.camera = camera;
    this.createPromptUI();
  }

  private createPromptUI() {
    this.promptElement = el('div', {
      class: 'door-prompt',
      style: {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '1000',
        display: 'none',
        transform: 'translate(-50%, -120%)',
      },
    }, [
      el('div', {
        class: 'door-prompt-bg',
        style: {
          background: 'rgba(10, 8, 14, 0.92)',
          border: '2px solid #c08a4a',
          borderRadius: '12px',
          padding: '10px 18px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
          backdropFilter: 'blur(8px)',
        },
      }, [
        el('span', { class: 'door-prompt-icon', style: { fontSize: '1.4em' }, text: '🚪' }),
        el('span', { class: 'door-prompt-text', style: { color: '#ffe9c2', fontWeight: '600', fontSize: '1.1em', textShadow: '0 2px 4px #000' } }),
        el('span', { class: 'door-prompt-key', style: { background: 'rgba(192,138,74,0.3)', border: '1px solid #c08a4a', borderRadius: '4px', padding: '2px 8px', fontSize: '0.85em', color: '#ffd4a0' }, text: 'E' }),
      ]),
    ]);
    document.body.appendChild(this.promptElement);
  }

  registerDoor(door: Omit<DoorState, 'animationProgress' | 'targetRotation' | 'autoCloseTimer'>) {
    const fullDoor: DoorState = {
      ...door,
      animationProgress: door.isOpen ? 1 : 0,
      targetRotation: door.isOpen ? door.swingDirection * Math.PI / 2 : 0,
      autoCloseTimer: 0,
    };
    this.doors.set(door.id, fullDoor);
  }

  /** Registra el panel que ya pertenece a la casa/castillo, evitando puertas
   * duplicadas y conservando exactamente su pivote y rotación de fachada. */
  registerExistingDoor(buildingId: string, position: THREE.Vector3, rotation: number, doorMesh: THREE.Object3D, interactionRadius = 2.5) {
    this.registerDoor({
      id: `door_${buildingId}`, buildingId, position: position.clone(), rotation,
      isOpen: false, interactionRadius, doorMesh: doorMesh as THREE.Group,
      hingedSide: 'right', swingDirection: 1, isLocked: false,
    });
  }

  unregisterDoor(id: string) {
    this.doors.delete(id);
  }

  saveState(): DoorSaveState[] {
    return [...this.doors.values()].map(({ id, isOpen, isLocked, requiredKey }) => ({ id, isOpen, isLocked, requiredKey }));
  }

  loadState(states: DoorSaveState[] = []) {
    for (const state of states) {
      const door = this.doors.get(state.id);
      if (!door) continue;
      door.isLocked = state.isLocked;
      door.requiredKey = state.requiredKey;
      door.isOpen = state.isOpen;
      door.targetRotation = state.isOpen ? door.swingDirection * Math.PI / 2 : 0;
      door.animationProgress = state.isOpen ? 1 : 0;
      door.doorMesh.rotation.y = door.rotation + door.targetRotation;
    }
  }

  update(dt: number, playerPos: THREE.Vector3, playerRot: number) {
    this.interactionCooldown = Math.max(0, this.interactionCooldown - dt);
    this.updatePrompt(dt, playerPos, playerRot);
    this.animateDoors(dt);
    this.handleInteraction();
  }

  private updatePrompt(dt: number, playerPos: THREE.Vector3, playerRot: number) {
    let nearestDoor: DoorState | null = null;
    let nearestDist = Infinity;

    for (const door of this.doors.values()) {
      const dist = door.position.distanceTo(playerPos);
      if (dist < door.interactionRadius && dist < nearestDist) {
        // Check if player is facing the door
        const toDoor = new THREE.Vector3().subVectors(door.position, playerPos).normalize();
        const playerForward = new THREE.Vector3(Math.sin(playerRot), 0, Math.cos(playerRot));
        if (toDoor.dot(playerForward) > 0.5) {
          nearestDist = dist;
          nearestDoor = door;
        }
      }
    }

    if (nearestDoor) {
      const stateKey = `${nearestDoor.id}:${nearestDoor.isOpen}:${nearestDoor.isLocked}:${nearestDoor.requiredKey ?? ''}`;
      if (this.lastNearbyDoor !== stateKey) {
        this.lastNearbyDoor = stateKey;
        this.updatePromptContent(nearestDoor);
      }
      this.showPrompt(nearestDoor);
    } else {
      this.hidePrompt();
      this.lastNearbyDoor = null;
    }
  }

  private updatePromptContent(door: DoorState) {
    if (!this.promptElement) return;
    const textEl = this.promptElement.querySelector('.door-prompt-text') as HTMLElement;
    const iconEl = this.promptElement.querySelector('.door-prompt-icon') as HTMLElement;
    const keyEl = this.promptElement.querySelector('.door-prompt-key') as HTMLElement;
    
    const state = doorPromptState(door);
    textEl.textContent = state.text;
    iconEl.textContent = state.icon;
    keyEl.textContent = this.input.touchMode ? 'Tocar' : 'E';
    this.prompt.action = state.action;
    this.prompt.doorId = door.id;
  }

  private showPrompt(door: DoorState) {
    if (!this.promptElement) return;
    const worldPos = door.position.clone();
    worldPos.y += 2.2;
    const screenPos = worldPos.project(this.camera);
    const x = (screenPos.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-screenPos.y * 0.5 + 0.5) * window.innerHeight;
    this.promptElement.style.left = `${x}px`;
    this.promptElement.style.top = `${y}px`;
    this.promptElement.style.display = 'flex';
    this.prompt.visible = true;
  }

  private hidePrompt() {
    if (this.promptElement) {
      this.promptElement.style.display = 'none';
      this.prompt.visible = false;
    }
  }

  private animateDoors(dt: number) {
    for (const door of this.doors.values()) {
      const speed = 3.5;
      if (door.isOpen) {
        door.targetRotation = door.swingDirection * Math.PI / 2;
        door.autoCloseTimer -= dt;
        if (door.autoCloseTimer <= 0) {
          this.closeDoor(door.id);
        }
      } else {
        door.targetRotation = 0;
      }
      door.animationProgress += (door.targetRotation - door.animationProgress) * Math.min(1, speed * dt);
      if (door.doorMesh) {
        door.doorMesh.rotation.y = door.rotation + door.animationProgress;
      }
    }
  }

  private handleInteraction() {
    if (this.interactionCooldown > 0) return;
    if (!this.prompt.visible || !this.prompt.doorId) return;
    
    if (this.input.consume('interact')) {
      const door = this.doors.get(this.prompt.doorId);
      if (!door) return;
      
      this.interactionCooldown = 0.5;
      
      switch (this.prompt.action) {
        case 'open':
          this.openDoor(door.id);
          break;
        case 'close':
          this.closeDoor(door.id);
          break;
        case 'locked':
          bus.emit('notify', { message: door.requiredKey ? `Necesitas: ${door.requiredKey}` : 'Está cerrada con llave', kind: 'warn' });
          break;
        case 'knock':
          bus.emit('notify', { message: 'Tocas la puerta...', kind: 'info' });
          break;
      }
    }
  }

  openDoor(id: string) {
    const door = this.doors.get(id);
    if (!door || door.isLocked) return;
    door.isOpen = true;
    door.autoCloseTimer = 4.0;
    door.swingDirection = Math.random() > 0.5 ? 1 : -1;
    bus.emit('doorStateChanged', { id, isOpen: true });
  }

  closeDoor(id: string) {
    const door = this.doors.get(id);
    if (!door) return;
    door.isOpen = false;
    door.autoCloseTimer = 0;
    bus.emit('doorStateChanged', { id, isOpen: false });
  }

  toggleDoor(id: string) {
    const door = this.doors.get(id);
    if (!door || door.isLocked) return;
    if (door.isOpen) this.closeDoor(id);
    else this.openDoor(id);
  }

  lockDoor(id: string, locked: boolean, key?: string) {
    const door = this.doors.get(id);
    if (!door) return;
    door.isLocked = locked;
    if (key) door.requiredKey = key;
  }

  dispose() {
    if (this.promptElement) {
      this.promptElement.remove();
      this.promptElement = null;
    }
    this.doors.clear();
  }
}

export function createDoorFromBuilding(
  buildingId: string,
  doorWorldPos: THREE.Vector3,
  doorRot: number,
  hingedSide: 'left' | 'right' = 'right',
  interactionRadius = 2.5
): DoorState {
  const doorGroup = new THREE.Group();
  doorGroup.position.copy(doorWorldPos);
  doorGroup.rotation.y = doorRot;

  const doorWidth = 1.4, doorHeight = 2.6, doorThick = 0.12;
  const woodColor = 0x5a4030;
  const metalColor = 0x66513a;

  // Door panel
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(doorWidth, doorHeight, doorThick),
    new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.7, metalness: 0.1, normalMap: null })
  );
  panel.position.set(hingedSide === 'left' ? doorWidth / 2 : -doorWidth / 2, doorHeight / 2, 0);
  panel.castShadow = true;
  panel.receiveShadow = true;
  doorGroup.add(panel);

  // Hinges
  for (const y of [0.45, 1.3, 2.15]) {
    const hinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a2c27, roughness: 0.8 })
    );
    hinge.position.set(hingedSide === 'left' ? doorWidth / 2 : -doorWidth / 2, y, doorThick / 2 + 0.06);
    hinge.rotation.z = Math.PI / 2;
    doorGroup.add(hinge);
  }

  // Handle
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.035, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xc08a4a, roughness: 0.2, metalness: 0.9 })
  );
  handle.position.set(hingedSide === 'left' ? -0.55 : 0.55, 1.2, doorThick / 2 + 0.08);
  handle.rotation.x = Math.PI / 2;
  doorGroup.add(handle);

  // Lock plate
  const lockPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.35, 0.08),
    new THREE.MeshStandardMaterial({ color: metalColor, roughness: 0.3, metalness: 0.8 })
  );
  lockPlate.position.set(hingedSide === 'left' ? -0.55 : 0.55, 1.0, doorThick / 2 + 0.05);
  doorGroup.add(lockPlate);

  return {
    id: `door_${buildingId}`,
    buildingId,
    position: doorWorldPos.clone(),
    rotation: doorRot,
    isOpen: false,
    targetRotation: 0,
    animationProgress: 0,
    autoCloseTimer: 0,
    interactionRadius,
    doorMesh: doorGroup,
    hingedSide,
    swingDirection: 1,
    isLocked: false,
  };
}

const metalColor = 0x66513a;
