// Per-vertex shader for the instanced shard grains. `reference` and `aLayer` are
// PER-INSTANCE (the grain's texel UV in the sim grid, and which depth sheet it
// belongs to); `position`/`normal` are the shard's local geometry, shared by every
// instance. The grain's centre comes from the GPGPU position texture (uMode 0), or
// is computed from luminance for the static fallback (uMode 1).
export const pointsVertex = /* glsl */ `
uniform int   uMode;        // 0 = GPGPU physics, 1 = static luma cloud
uniform sampler2D uPosTex;  // GPGPU position texture
uniform sampler2D uVelTex;  // GPGPU velocity texture
uniform sampler2D uLumaTex; // current-frame luminance (static mode)
uniform sampler2D uColorTex; // live camera color (VideoTexture)
uniform float uMirror;      // 1 = mirror the color sample (selfie)
uniform float uGrainLen;    // world-space shard length
uniform float uSizeGain;
uniform float uSizeJitter;  // 0 = perfectly uniform lattice
uniform float uDepthScale;
uniform float uSpread;
uniform float uAspect;
uniform float uGridSize;    // sim grid edge, for the cell width
uniform float uLayers;      // number of stacked depth sheets
uniform float uLayerSpacing;
uniform float uLayerStagger; // 0 = aligned, 1 = shift each layer into the previous gap

attribute vec2  reference;  // PER-INSTANCE: this grain's texel UV in the sim grid
attribute float aLayer;     // PER-INSTANCE: which depth sheet (0 .. uLayers-1)
// NOTE: position and normal are auto-injected by ShaderMaterial — redeclaring
// them here would be a compile error.

varying float vEnergy;      // velocity magnitude → size & brightness
varying float vDepthT;      // normalized depth for the palette
varying vec3  vColor;       // live camera color at this grain
varying vec3  vNormal;
varying vec3  vView;
varying float vLayerT;      // 0 = front layer, 1 = deepest layer

vec3 homeP(vec2 uv) {
  return vec3((uv - 0.5) * uSpread * vec2(uAspect, 1.0), 0.0);
}

void main() {
  vec3 center;
  float energy;

  if (uMode == 1) {
    float l = texture2D(uLumaTex, reference).r;
    center = homeP(reference) + vec3(0.0, 0.0, l * uDepthScale);
    energy = 0.0;
  } else {
    center = texture2D(uPosTex, reference).xyz;
    energy = length(texture2D(uVelTex, reference).xyz);
  }

  // Stack the sheets in depth, centred on the original plane. Subtracting makes
  // layer 0 the FRONT sheet and higher layers recede, so vLayerT below is a
  // straight depth ramp.
  center.z -= (aLayer - (uLayers - 1.0) * 0.5) * uLayerSpacing;
  vLayerT = aLayer / max(uLayers - 1.0, 1.0);

  // Brick alternation: odd layers shift half a cell so that across the screen the
  // columns read layer0-layer1-layer0-layer1. Shards are half a cell wide, so the
  // two positions tile each other exactly. (Spreading the layers evenly across
  // the cell instead looks tidier on paper but leaves each column too narrow to
  // survive the depth/turbulence warp — hence two fatter positions, not N thin.)
  float cellX = uSpread * uAspect / uGridSize;
  center.x += mod(aLayer, 2.0) * 0.5 * cellX * uLayerStagger;

  // Live camera color, mirrored to match the depth mapping.
  vec2 cuv = vec2(mix(reference.x, 1.0 - reference.x, uMirror), reference.y);
  vColor = texture2D(uColorTex, cuv).rgb;

  vEnergy = energy;
  // Derived from center, not the vertex position, so all 48 verts of a grain
  // agree and it tints uniformly.
  // pos.z shares the sign of uDepthScale (bright pixels push along it), so the
  // ratio recovers ~brightness in 0..1 for either depth direction.
  float ds = uDepthScale + (uDepthScale >= 0.0 ? 1e-4 : -1e-4);
  vDepthT = clamp(center.z / ds, 0.0, 1.0);

  // Optional per-grain size variation. At 0 the lattice is uniform and tiles
  // without gaps; anything above shrinks some grains and reopens black space.
  float rnd = fract(sin(dot(reference, vec2(127.1, 311.7))) * 43758.5453);
  float grainSize = 1.0 + (rnd - 0.5) * 2.0 * uSizeJitter;

  // Uniform scale keeps the normals valid without an inverse-transpose.
  float scale = (uGrainLen + energy * uSizeGain) * grainSize;

  vec4 world = modelMatrix * vec4(center + position * scale, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
