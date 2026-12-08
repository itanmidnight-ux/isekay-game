import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Settings } from '../data/types';

export class RenderPipeline {
  private composer?: EffectComposer;
  private bloom?: UnrealBloomPass;
  private ambientOcclusion?: SSAOPass;
  private output?: OutputPass;
  private quality: Settings['quality'] = 'high';
  private width = 1;
  private height = 1;
  private ratio = 1;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
  ) {}

  configure(quality: Settings['quality']) {
    if (this.quality === quality && (this.composer || quality === 'low')) return;
    this.ambientOcclusion?.dispose();
    this.bloom?.dispose();
    this.output?.dispose();
    this.composer?.dispose();
    this.quality = quality;
    this.composer = undefined;
    if (quality === 'low') return;

    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.ambientOcclusion = new SSAOPass(this.scene, this.camera, 1, 1, quality === 'ultra' ? 24 : 12);
    this.ambientOcclusion.kernelRadius = quality === 'ultra' ? 10 : 7;
    this.ambientOcclusion.minDistance = 0.002;
    this.ambientOcclusion.maxDistance = 0.10;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), quality === 'ultra' ? 0.36 : 0.28, 0.38, 1);
    this.output = new OutputPass();
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.ambientOcclusion);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.output);
    this.resize(this.width, this.height, this.ratio);
  }

  resize(width: number, height: number, ratio: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.ratio = ratio;
    if (!this.composer) return;
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(this.width, this.height);
    const effectScale = this.quality === 'ultra' ? 1 : 0.5;
    const w = Math.max(1, Math.round(this.width * ratio * effectScale));
    const h = Math.max(1, Math.round(this.height * ratio * effectScale));
    this.ambientOcclusion?.setSize(w, h);
    this.bloom?.setSize(w, h);
  }

  render(dt: number, active: boolean) {
    if (this.composer && active) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
