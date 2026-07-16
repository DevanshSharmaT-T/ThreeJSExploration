import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { Config } from "../config";

/**
 * Post-processing: a bloom pass over the additive point field gives the glow
 * that sells the infrared / sonar look, then OutputPass handles color space.
 */
export class Post {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    config: Config,
  ) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      config.bloomStrength,
      config.bloomRadius,
      config.bloomThreshold,
    );
    this.bloom.enabled = config.bloom;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.setSize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio, 2));
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloom.setSize(width, height);
  }

  update(config: Config): void {
    this.bloom.enabled = config.bloom;
    this.bloom.strength = config.bloomStrength;
    this.bloom.radius = config.bloomRadius;
    this.bloom.threshold = config.bloomThreshold;
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    this.composer.dispose();
  }
}
