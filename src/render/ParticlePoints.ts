import * as THREE from "three";
import { pointsVertex } from "./shaders/points.vert";
import { pointsFragment } from "./shaders/points.frag";
import { buildShardGeometry } from "./ShardGeometry";
import type { Config } from "../config";

interface PointUniforms {
  uMode: THREE.IUniform;
  uPosTex: THREE.IUniform;
  uVelTex: THREE.IUniform;
  uLumaTex: THREE.IUniform;
  uColorTex: THREE.IUniform;
  uMirror: THREE.IUniform;
  uGrainLen: THREE.IUniform;
  uSizeGain: THREE.IUniform;
  uSizeJitter: THREE.IUniform;
  uDepthScale: THREE.IUniform;
  uSpread: THREE.IUniform;
  uAspect: THREE.IUniform;
  uGridSize: THREE.IUniform;
  uLayers: THREE.IUniform;
  uLayerSpacing: THREE.IUniform;
  uLayerStagger: THREE.IUniform;
  uLayerFalloff: THREE.IUniform;
  uPalette: THREE.IUniform;
  uExposure: THREE.IUniform;
}

/**
 * The visible grain field: one instanced 3D shard (cuboid with pyramid caps) per
 * particle. The shard geometry is shared by every instance; the per-instance
 * `reference` attribute indexes the sim texture, and the vertex shader reads the
 * grain's centre from it. All grains stay parallel to the X axis, so an instance
 * needs only a position offset and a uniform scale — no rotation.
 */
export class ParticlePoints {
  readonly mesh: THREE.Mesh;
  readonly uniforms: PointUniforms;
  private geometry: THREE.InstancedBufferGeometry;
  private material: THREE.ShaderMaterial;

  constructor(size: number, config: Config, aspect: number) {
    const layers = Math.max(1, Math.round(config.layers));
    const total = size * size * layers;
    const references = new Float32Array(total * 2);
    const layerIdx = new Float32Array(total);

    // Every layer repeats the same grid of texel UVs — the sim runs once at
    // size², and each sheet re-reads the same texel at a different Z offset.
    let i = 0;
    for (let l = 0; l < layers; l++) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          references[i * 2] = (x + 0.5) / size;
          references[i * 2 + 1] = (y + 0.5) / size;
          layerIdx[i] = l;
          i++;
        }
      }
    }

    // Shared shard geometry (48 verts) + per-instance reference & layer.
    const shard = buildShardGeometry(config.grainThickness, config.grainCap);
    this.geometry = new THREE.InstancedBufferGeometry();
    this.geometry.setAttribute("position", shard.getAttribute("position"));
    this.geometry.setAttribute("normal", shard.getAttribute("normal"));
    this.geometry.setAttribute("reference", new THREE.InstancedBufferAttribute(references, 2));
    this.geometry.setAttribute("aLayer", new THREE.InstancedBufferAttribute(layerIdx, 1));
    this.geometry.instanceCount = total;

    this.uniforms = {
      uMode: { value: config.physics ? 0 : 1 },
      uPosTex: { value: null },
      uVelTex: { value: null },
      uLumaTex: { value: null },
      uColorTex: { value: null },
      uMirror: { value: config.mirror ? 1 : 0 },
      uGrainLen: { value: config.grainLength },
      uSizeGain: { value: config.sizeGain },
      uSizeJitter: { value: config.sizeJitter },
      uDepthScale: { value: config.depthScale },
      uSpread: { value: config.spread },
      uAspect: { value: aspect },
      uGridSize: { value: size }, // build-time
      uLayers: { value: layers }, // build-time: changing it rebuilds the geometry
      uLayerSpacing: { value: config.layerSpacing },
      uLayerStagger: { value: config.layerStagger },
      uLayerFalloff: { value: config.layerFalloff },
      uPalette: { value: config.palette },
      uExposure: { value: config.exposure },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms as unknown as Record<string, THREE.IUniform>,
      vertexShader: pointsVertex,
      fragmentShader: pointsFragment,
      // Keep `transparent: true`: `opaque` is a program cache-key bit derived from
      // `transparent === false && blending === NormalBlending`. setAdditive flips
      // blending every frame, so this is what keeps that free of recompiles.
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: true,
      depthTest: true,
    });
    this.setAdditive(config.additive);

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    // Grain centres live in a texture, so the CPU-side bounding volume is wrong —
    // it would compute a plausible ~0.5-unit sphere at the origin and cull the
    // entire field the moment the camera orbits off-centre.
    this.mesh.frustumCulled = false;
  }

  /**
   * Additive → glowing sensor look (overlaps brighten). Normal → crisp solid
   * shards with depth occlusion. Cheap to flip each frame (no recompile).
   */
  setAdditive(additive: boolean): void {
    this.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.material.depthTest = true; // real solids always depth-test
    this.material.depthWrite = !additive; // additive glow must not occlude itself
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
