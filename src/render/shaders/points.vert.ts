// Per-particle vertex shader. The geometry position attribute is a dummy — the
// real position comes from the GPGPU position texture (uMode 0), or is computed
// analytically from the luma texture for the static fallback (uMode 1).
export const pointsVertex = /* glsl */ `
uniform int   uMode;        // 0 = GPGPU physics, 1 = static luma cloud
uniform sampler2D uPosTex;  // GPGPU position texture
uniform sampler2D uVelTex;  // GPGPU velocity texture
uniform sampler2D uLumaTex; // current-frame luminance (static mode)
uniform sampler2D uColorTex; // live camera color (VideoTexture)
uniform float uMirror;      // 1 = mirror the color sample (selfie)
uniform float uBasePx;
uniform float uSizeGain;
uniform float uDepthScale;
uniform float uSpread;
uniform float uAspect;
uniform float uPixelRatio;

attribute vec2 reference;   // this particle's texel UV in the sim grid

varying float vEnergy;      // velocity magnitude → size & brightness
varying float vDepthT;      // normalized depth for the palette
varying vec3  vColor;       // live camera color at this grain
varying vec2  vRef;

vec3 homeP(vec2 uv) {
  return vec3((uv - 0.5) * uSpread * vec2(uAspect, 1.0), 0.0);
}

void main() {
  vec3 pos;
  float energy;

  if (uMode == 1) {
    float l = texture2D(uLumaTex, reference).r;
    pos = homeP(reference) + vec3(0.0, 0.0, l * uDepthScale);
    energy = 0.0;
  } else {
    pos = texture2D(uPosTex, reference).xyz;
    energy = length(texture2D(uVelTex, reference).xyz);
  }

  // Live camera color, mirrored to match the depth mapping.
  vec2 cuv = vec2(mix(reference.x, 1.0 - reference.x, uMirror), reference.y);
  vColor = texture2D(uColorTex, cuv).rgb;

  vEnergy = energy;
  vRef = reference;
  // pos.z shares the sign of uDepthScale (bright pixels push along it), so the
  // ratio recovers ~brightness in 0..1 for either depth direction.
  float ds = uDepthScale + (uDepthScale >= 0.0 ? 1e-4 : -1e-4);
  vDepthT = clamp(pos.z / ds, 0.0, 1.0);

  // Per-grain size jitter so the field reads as sand, not a regular lattice.
  float rnd = fract(sin(dot(reference, vec2(127.1, 311.7))) * 43758.5453);
  float grainSize = 0.65 + 0.7 * rnd;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = (uBasePx + energy * uSizeGain) * grainSize * uPixelRatio * (300.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}
`;
