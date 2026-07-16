import * as THREE from "three";
import type { CaptureSource } from "./VideoSource";

/**
 * No-camera fallback: an animated procedural canvas with drifting bright blobs.
 * Gives the pipeline real luminance variation AND motion so the physics and
 * render paths can be exercised without a webcam.
 */
export class DemoSource implements CaptureSource {
  readonly texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private t = 0;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 320;
    this.canvas.height = 240;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable for demo mode");
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
  }

  aspect(): number {
    return this.canvas.width / this.canvas.height;
  }

  tick(dt: number): void {
    this.t += dt;
    const { ctx, canvas, t } = this;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 4; i++) {
      const cx = w * (0.5 + 0.36 * Math.sin(t * 0.7 + i * 2.1));
      const cy = h * (0.5 + 0.34 * Math.cos(t * 0.9 + i * 1.3));
      const r = 55 + 22 * Math.sin(t * 1.6 + i);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(0.5, "rgba(200,200,255,0.35)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    this.texture.needsUpdate = true;
  }

  consumeNewFrame(): boolean {
    return true; // updated every tick
  }

  dispose(): void {
    this.texture.dispose();
  }
}
