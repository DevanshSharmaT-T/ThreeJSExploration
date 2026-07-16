// Single source of truth for every tunable parameter. The GUI mutates this
// object in place; the render loop reads it and pushes values into shader
// uniforms each frame. Keeping it flat & plain makes lil-gui binding trivial.

export const PALETTES = ["Camera", "Thermal", "Sonar", "Grayscale"] as const;
export type PaletteName = (typeof PALETTES)[number];

/** Grid edge lengths → particle count = size². */
export const GRID_SIZES = [128, 256, 512] as const;

export interface Config {
  // --- simulation ---
  gridSize: number; // W = H; particle count = gridSize²  (rebuilds sim on change)
  mirror: boolean;
  paused: boolean;
  physics: boolean; // false → static M3 cloud (no GPGPU integration)

  // --- physics forces ---
  spring: number; // stiffness pulling each particle toward its target
  damping: number; // viscous velocity damping
  motionGain: number; // how hard frame-to-frame motion pings the cloud
  depthScale: number; // brightness → Z displacement (± flips direction)
  maxSpeed: number; // velocity clamp (stability)
  turbulence: number; // low-freq curl-noise drift
  grain: number; // high-freq "sandy" grain jitter
  spread: number; // world size of the particle plane

  // --- look ---
  palette: number; // index into PALETTES (0 = Camera / real image)
  additive: boolean; // additive glow vs. crisp normal blending
  basePointPx: number;
  sizeGain: number; // extra point size per unit of velocity energy
  exposure: number; // overall brightness multiply
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
}

// Locked-in defaults (no runtime GUI). These are the exact values dialed in by
// hand; edit here to change the look permanently.
export const config: Config = {
  gridSize: 256,
  mirror: true,
  paused: false,
  physics: true,

  spring: 18,
  damping: 6.5,
  motionGain: 46,
  depthScale: 5,
  maxSpeed: 34,
  turbulence: 0.7,
  grain: 0,
  spread: 18.3,

  palette: 1, // Thermal
  additive: false,
  basePointPx: 0.5,
  sizeGain: 0.06,
  exposure: 1.1,
  bloom: true,
  bloomStrength: 0.4,
  bloomRadius: 0.5,
  bloomThreshold: 0.5,
};
