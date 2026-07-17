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
  layers: number; // stacked depth sheets; instances = gridSize² × layers (rebuilds on change)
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
  layerSpacing: number; // world-space Z gap between stacked layers
  layerStagger: number; // 0 = layers aligned; 1 = odd layers shift half a cell (brick pattern)
  layerFalloff: number; // brightness of the deepest layer vs the front one (1 = no falloff)
  grainLength: number; // world-space total length of a shard (long axis = Y / vertical)
  grainThickness: number; // cross-section side / length    (rebuilds geometry on change)
  grainCap: number; // each pyramid cap length / length (rebuilds geometry on change)
  sizeJitter: number; // ± random size variation, 0 = perfectly uniform lattice
  sizeGain: number; // extra world-space length per unit of velocity energy
  exposure: number; // overall brightness multiply
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;

  // --- background vortex ---
  background: boolean;
  bgIntensity: number; // overall brightness of the backdrop
  bgSpeed: number; // negative swirls inward
  bgTwist: number; // how hard the tunnel curls into a vortex
  bgArms: number; // number of spiral arms
}

// Locked-in defaults (no runtime GUI). These are the exact values dialed in by
// hand; edit here to change the look permanently.
export const config: Config = {
  // 128² × 5 layers = 81,920 shards. The sim only runs at 128² (every layer
  // re-reads the same texel), so the extra layers cost rendering, not physics.
  // Drop to 4 (65,536 shards) if the frame rate suffers.
  gridSize: 128,
  layers: 5,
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

  palette: 2, // Sonar (indigo)
  additive: false,
  layerSpacing: 0.4,
  layerStagger: 1,
  layerFalloff: 0.4, // deepest layer at 40% brightness → reads as depth
  // Brick alternation: odd layers sit half a cell over, so columns read
  // layer0-layer1-layer0-layer1. At gridSize 128 / spread 18.3 / aspect 4:3 the
  // cell is 0.1906 wide x 0.1430 tall:
  //   width  = 0.33 x 0.3 = 0.099 >= cell/2 = 0.0953 → the two positions tile
  //   height =        0.3         >= 0.1430          → each column is continuous
  // Width has to reach half a cell or the alternation leaves stripes. It still
  // reads as a slender 3:1 spike — and is 2x thinner than the 0.195 that was too
  // fat. The layers now buy depth + the brightness ramp, not x coverage.
  grainLength: 0.3,
  grainThickness: 0.33,
  grainCap: 0.22,
  sizeJitter: 0, // uniform — jitter would break the staggered tiling
  sizeGain: 0.004,
  exposure: 1.1,
  bloom: true,
  bloomStrength: 0.4,
  bloomRadius: 0.5,
  bloomThreshold: 0.5,

  // Peak vortex colour is (0.78 blue + 0.38 glow) = 1.16, so intensity must stay
  // under bloomThreshold/1.16 = 0.43 or the arms bloom and fight the grains.
  background: true,
  bgIntensity: 0.4,
  bgSpeed: -0.12, // inward
  bgTwist: 1.2,
  bgArms: 3,
};
