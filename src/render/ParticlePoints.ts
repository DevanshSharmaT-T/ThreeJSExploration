import * as THREE from "three";
import { pointsVertex } from "./shaders/points.vert";
import { pointsFragment } from "./shaders/points.frag";
import type { Config } from "../config";

interface PointUniforms {
  uMode: THREE.IUniform;
  uPosTex: THREE.IUniform;
  uVelTex: THREE.IUniform;
  uLumaTex: THREE.IUniform;
  uColorTex: THREE.IUniform;
  uMirror: THREE.IUniform;
  uBasePx: THREE.IUniform;
  uSizeGain: THREE.IUniform;
  uDepthScale: THREE.IUniform;
  uSpread: THREE.IUniform;
  uAspect: THREE.IUniform;
  uPixelRatio: THREE.IUniform;
  uPalette: THREE.IUniform;
  uTime: THREE.IUniform;
  uExposure: THREE.IUniform;
}

/**
 * The visible particle field: a THREE.Points whose per-vertex `reference`
 * attribute indexes the sim texture. Positions are read from that texture in the
 * vertex shader (or computed from luminance in static mode).
 */
export class ParticlePoints {
  readonly points: THREE.Points;
  readonly uniforms: PointUniforms;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;

  constructor(size: number, config: Config, aspect: number) {
    const count = size * size;
    const references = new Float32Array(count * 2);
    const positions = new Float32Array(count * 3); // dummy — real pos comes from texture

    let i = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        references[i * 2] = (x + 0.5) / size;
        references[i * 2 + 1] = (y + 0.5) / size;
        i++;
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute("reference", new THREE.BufferAttribute(references, 2));

    this.uniforms = {
      uMode: { value: config.physics ? 0 : 1 },
      uPosTex: { value: null },
      uVelTex: { value: null },
      uLumaTex: { value: null },
      uColorTex: { value: null },
      uMirror: { value: config.mirror ? 1 : 0 },
      uBasePx: { value: config.basePointPx },
      uSizeGain: { value: config.sizeGain },
      uDepthScale: { value: config.depthScale },
      uSpread: { value: config.spread },
      uAspect: { value: aspect },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uPalette: { value: config.palette },
      uTime: { value: 0 },
      uExposure: { value: config.exposure },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms as unknown as Record<string, THREE.IUniform>,
      vertexShader: pointsVertex,
      fragmentShader: pointsFragment,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    this.setAdditive(config.additive);

    this.points = new THREE.Points(this.geometry, this.material);
    // Positions live in a texture, so the CPU-side bounding volume is wrong.
    this.points.frustumCulled = false;
  }

  /**
   * Additive → glowing sensor look (overlaps brighten). Normal → crisp image
   * reconstruction with depth occlusion. Cheap to flip each frame (no recompile).
   */
  setAdditive(additive: boolean): void {
    this.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.material.depthTest = !additive;
    this.material.depthWrite = !additive;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
