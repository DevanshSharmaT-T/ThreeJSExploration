import * as THREE from "three";
import { vortexVertex, vortexFragment } from "./shaders/vortex";
import type { Config } from "../config";

interface VortexUniforms {
  uTime: THREE.IUniform;
  uAspect: THREE.IUniform;
  uIntensity: THREE.IUniform;
  uSpeed: THREE.IUniform;
  uTwist: THREE.IUniform;
  uArms: THREE.IUniform;
}

/**
 * The vortex backdrop: one fullscreen quad behind the grain field. It writes no
 * depth and renders first, so the grains depth-sort among themselves exactly as
 * before and simply draw on top.
 */
export class Background {
  readonly mesh: THREE.Mesh;
  readonly uniforms: VortexUniforms;
  private geometry: THREE.PlaneGeometry;
  private material: THREE.ShaderMaterial;

  constructor(config: Config) {
    this.uniforms = {
      uTime: { value: 0 },
      uAspect: { value: window.innerWidth / window.innerHeight },
      uIntensity: { value: config.bgIntensity },
      uSpeed: { value: config.bgSpeed },
      uTwist: { value: config.bgTwist },
      uArms: { value: config.bgArms },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms as unknown as Record<string, THREE.IUniform>,
      vertexShader: vortexVertex,
      fragmentShader: vortexFragment,
      depthTest: false,
      depthWrite: false,
    });

    this.geometry = new THREE.PlaneGeometry(2, 2);
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    // Already in clip space, so the CPU bounding box is meaningless — it would
    // get culled the moment the camera orbits away from the origin.
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1; // draw before the grains
  }

  setAspect(aspect: number): void {
    this.uniforms.uAspect.value = aspect;
  }

  update(time: number, config: Config): void {
    this.uniforms.uTime.value = time;
    this.uniforms.uIntensity.value = config.background ? config.bgIntensity : 0;
    this.uniforms.uSpeed.value = config.bgSpeed;
    this.uniforms.uTwist.value = config.bgTwist;
    this.uniforms.uArms.value = config.bgArms;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
