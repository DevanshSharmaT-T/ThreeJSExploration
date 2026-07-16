import * as THREE from "three";
import { GPUComputationRenderer } from "three/examples/jsm/misc/GPUComputationRenderer.js";
import type { Variable } from "three/examples/jsm/misc/GPUComputationRenderer.js";
import { common } from "./shaders/common";
import { velocityFragment } from "./shaders/velocity";
import { positionFragment } from "./shaders/position";
import type { Config } from "../config";

interface VelUniforms {
  uCur: THREE.IUniform;
  uPrev: THREE.IUniform;
  uDelta: THREE.IUniform;
  uTime: THREE.IUniform;
  uSpring: THREE.IUniform;
  uDamping: THREE.IUniform;
  uMotionGain: THREE.IUniform;
  uDepthScale: THREE.IUniform;
  uMaxSpeed: THREE.IUniform;
  uTurbulence: THREE.IUniform;
  uGrain: THREE.IUniform;
  uSpread: THREE.IUniform;
  uAspect: THREE.IUniform;
}

/**
 * GPGPU particle simulation. Each texel carries position + velocity, integrated
 * on the GPU every frame (spring-to-target + damping + motion impulse + curl
 * turbulence). Falls back Float → HalfFloat; `supported` reports whether a
 * float render target could be created at all.
 */
export class Simulation {
  readonly size: number;
  aspect: number;
  supported = false;
  precision: "float" | "half" | "none" = "none";

  private renderer: THREE.WebGLRenderer;
  private gpu!: GPUComputationRenderer;
  private posVar!: Variable;
  private velVar!: Variable;
  private velUniforms!: VelUniforms;
  private posDelta!: THREE.IUniform;

  constructor(renderer: THREE.WebGLRenderer, size: number, config: Config, aspect: number) {
    this.renderer = renderer;
    this.size = size;
    this.aspect = aspect;

    const gl = renderer.getContext();
    const canFloat = renderer.capabilities.isWebGL2 && !!gl.getExtension("EXT_color_buffer_float");

    if (canFloat && this.build(THREE.FloatType, config)) {
      this.supported = true;
      this.precision = "float";
    } else if (this.build(THREE.HalfFloatType, config)) {
      this.supported = true;
      this.precision = "half";
    } else {
      this.supported = false;
      this.precision = "none";
    }
  }

  private build(type: THREE.TextureDataType, config: Config): boolean {
    const gpu = new GPUComputationRenderer(this.size, this.size, this.renderer);
    gpu.setDataType(type);

    const pos0 = gpu.createTexture();
    const vel0 = gpu.createTexture();
    this.fillHome(pos0, config);

    const posVar = gpu.addVariable("texturePosition", positionFragment, pos0);
    const velVar = gpu.addVariable("textureVelocity", common + velocityFragment, vel0);
    gpu.setVariableDependencies(posVar, [posVar, velVar]);
    gpu.setVariableDependencies(velVar, [posVar, velVar]);

    const velUniforms: VelUniforms = {
      uCur: { value: null },
      uPrev: { value: null },
      uDelta: { value: 0 },
      uTime: { value: 0 },
      uSpring: { value: config.spring },
      uDamping: { value: config.damping },
      uMotionGain: { value: config.motionGain },
      uDepthScale: { value: config.depthScale },
      uMaxSpeed: { value: config.maxSpeed },
      uTurbulence: { value: config.turbulence },
      uGrain: { value: config.grain },
      uSpread: { value: config.spread },
      uAspect: { value: this.aspect },
    };
    Object.assign(velVar.material.uniforms, velUniforms);

    const posDelta: THREE.IUniform = { value: 0 };
    Object.assign(posVar.material.uniforms, { uDelta: posDelta });

    const err = gpu.init();
    if (err !== null) {
      console.warn("[Simulation] GPUComputationRenderer.init failed:", err);
      this.disposeGpu(gpu);
      return false;
    }

    this.gpu = gpu;
    this.posVar = posVar;
    this.velVar = velVar;
    this.velUniforms = velUniforms;
    this.posDelta = posDelta;
    return true;
  }

  /** Seed the position texture with each particle's grid home so it starts settled. */
  private fillHome(tex: THREE.DataTexture, config: Config): void {
    const data = tex.image.data;
    if (!(data instanceof Float32Array)) return; // half-float encoding: skip, springs from origin
    const n = this.size;
    let i = 0;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n;
        const v = (y + 0.5) / n;
        data[i++] = (u - 0.5) * config.spread * this.aspect;
        data[i++] = (v - 0.5) * config.spread;
        data[i++] = 0;
        data[i++] = 1;
      }
    }
  }

  update(
    dt: number,
    time: number,
    curLuma: THREE.Texture,
    prevLuma: THREE.Texture,
    config: Config,
  ): void {
    const clamped = Math.min(dt, 1 / 30);
    const u = this.velUniforms;
    u.uDelta.value = clamped;
    u.uTime.value = time;
    u.uCur.value = curLuma;
    u.uPrev.value = prevLuma;
    u.uSpring.value = config.spring;
    u.uDamping.value = config.damping;
    u.uMotionGain.value = config.motionGain;
    u.uDepthScale.value = config.depthScale;
    u.uMaxSpeed.value = config.maxSpeed;
    u.uTurbulence.value = config.turbulence;
    u.uGrain.value = config.grain;
    u.uSpread.value = config.spread;
    u.uAspect.value = this.aspect;
    this.posDelta.value = clamped;

    this.gpu.compute();
  }

  // Re-fetch every frame: the render target swaps on each compute().
  get positionTexture(): THREE.Texture {
    return this.gpu.getCurrentRenderTarget(this.posVar).texture;
  }
  get velocityTexture(): THREE.Texture {
    return this.gpu.getCurrentRenderTarget(this.velVar).texture;
  }

  dispose(): void {
    if (this.gpu) this.disposeGpu(this.gpu);
  }

  private disposeGpu(gpu: GPUComputationRenderer): void {
    const maybe = gpu as unknown as { dispose?: () => void };
    if (typeof maybe.dispose === "function") maybe.dispose();
  }
}
