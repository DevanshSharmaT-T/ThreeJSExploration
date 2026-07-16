import * as THREE from "three";
import type { CaptureSource } from "./VideoSource";

// Fullscreen quad already in clip space — no matrices needed.
const lumaVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const lumaFrag = /* glsl */ `
precision highp float;
uniform sampler2D uSource;
uniform float uMirror;
varying vec2 vUv;
void main() {
  vec2 uv = vec2(mix(vUv.x, 1.0 - vUv.x, uMirror), vUv.y);
  vec3 c = texture2D(uSource, uv).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(vec3(l), 1.0);
}
`;

/**
 * Downsamples the capture source into two small luminance render targets and
 * ping-pongs them so `curLuma` / `prevLuma` always hold consecutive frames.
 * The GPGPU velocity shader diffs them to detect motion.
 */
export class FrameProcessor {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private rtA: THREE.WebGLRenderTarget;
  private rtB: THREE.WebGLRenderTarget;
  private curIsA = true;

  constructor(renderer: THREE.WebGLRenderer, source: CaptureSource, size: number, mirror: boolean) {
    this.renderer = renderer;

    const opts: THREE.RenderTargetOptions = {
      depthBuffer: false,
      stencilBuffer: false,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    };
    this.rtA = new THREE.WebGLRenderTarget(size, size, opts);
    this.rtB = new THREE.WebGLRenderTarget(size, size, opts);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uSource: { value: source.texture },
        uMirror: { value: mirror ? 1 : 0 },
      },
      vertexShader: lumaVert,
      fragmentShader: lumaFrag,
      depthTest: false,
      depthWrite: false,
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  get curLuma(): THREE.Texture {
    return (this.curIsA ? this.rtA : this.rtB).texture;
  }

  get prevLuma(): THREE.Texture {
    return (this.curIsA ? this.rtB : this.rtA).texture;
  }

  setMirror(mirror: boolean): void {
    this.material.uniforms.uMirror!.value = mirror ? 1 : 0;
  }

  /** Render the current source frame; call once per genuinely new capture frame. */
  process(): void {
    this.curIsA = !this.curIsA; // old cur becomes prev
    const target = this.curIsA ? this.rtA : this.rtB;
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
    this.renderer.setRenderTarget(prev);
  }

  /** Fill both targets with the first frame so motion starts at zero, not garbage. */
  prime(): void {
    this.process();
    this.process();
  }

  dispose(): void {
    this.rtA.dispose();
    this.rtB.dispose();
    this.quad.geometry.dispose();
    this.material.dispose();
  }
}
