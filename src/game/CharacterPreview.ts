import * as THREE from 'three';
import type { Appearance } from '../data/types';
import { gameplayEntityStore } from '../core/ECS';
import { Player } from './Player';

/** Uses the gameplay mesh, with a separate camera and an on-demand render. */
export class CharacterPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  private readonly observer: ResizeObserver;
  private avatar?: Player;
  private frame = 0;
  private signature = '';
  private yaw = -0.36;
  private pointer?: { id: number; x: number };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.add(new THREE.HemisphereLight(0xffecd9, 0x718ba1, 1.7));
    const key = new THREE.DirectionalLight(0xffe6c6, 2.6);
    key.position.set(-3, 4, 5);
    const rim = new THREE.DirectionalLight(0xa8d7ff, 1.65);
    rim.position.set(3, 2, -4);
    this.scene.add(key, rim);
    this.observer = new ResizeObserver(() => this.render());
    this.observer.observe(canvas);
    canvas.addEventListener('pointerdown', event => {
      this.pointer = { id: event.pointerId, x: event.clientX };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (this.pointer?.id !== event.pointerId) return;
      this.yaw += (event.clientX - this.pointer.x) * 0.014;
      this.pointer.x = event.clientX;
      this.render();
    });
    canvas.addEventListener('lostpointercapture', () => { this.pointer = undefined; });
    canvas.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      this.yaw += event.key === 'ArrowLeft' ? -0.18 : 0.18;
      this.render();
    });
  }

  update(appearance: Appearance) {
    const signature = JSON.stringify(appearance);
    if (signature === this.signature) return;
    this.signature = signature;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      this.releaseAvatar();
      const avatar = new Player({ ...appearance });
      avatar.runtime.aura.visible = false;
      avatar.equipWeapon('fists');
      avatar.update(0.016, false, false);
      this.avatar = avatar;
      this.scene.add(avatar.root);
      this.render();
    });
  }

  private render() {
    if (!this.avatar) return;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const heightScale = this.avatar.root.scale.y;
    const distance = Math.max(2.9, 2.5 / this.camera.aspect) * heightScale;
    this.camera.position.set(0, 1.63 * heightScale, distance);
    this.camera.lookAt(0, 1.26 * heightScale, 0);
    this.camera.updateProjectionMatrix();
    this.avatar.root.rotation.y = this.yaw;
    this.renderer.render(this.scene, this.camera);
  }

  private releaseAvatar() {
    if (!this.avatar) return;
    const geometry = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.avatar.root.traverse(object => {
      if (object instanceof THREE.Mesh) {
        geometry.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
      } else if (object instanceof THREE.Sprite) materials.add(object.material);
    });
    for (const geom of geometry) geom.dispose();
    for (const material of materials) material.dispose();
    gameplayEntityStore.destroy(this.avatar.runtime.entityId);
    this.scene.remove(this.avatar.root);
    this.avatar = undefined;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.releaseAvatar();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
