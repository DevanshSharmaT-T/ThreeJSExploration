// Velocity integration. GPUComputationRenderer injects `resolution`,
// `texturePosition` and `textureVelocity` automatically — do NOT redeclare them.
// The shared GLSL (home(), curlNoise()) is prepended by Simulation.ts.
export const velocityFragment = /* glsl */ `
uniform sampler2D uCur;   // current  frame luminance (r channel)
uniform sampler2D uPrev;  // previous frame luminance
uniform float uDelta;     // clamped timestep
uniform float uTime;
uniform float uSpring;
uniform float uDamping;
uniform float uMotionGain;
uniform float uDepthScale;
uniform float uMaxSpeed;
uniform float uTurbulence;
uniform float uGrain;
uniform float uSpread;
uniform float uAspect;

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;

  vec3 pos = texture2D(texturePosition, uv).xyz;
  vec3 vel = texture2D(textureVelocity, uv).xyz;

  float lumC = texture2D(uCur, uv).r;
  float lumP = texture2D(uPrev, uv).r;
  float motion = abs(lumC - lumP);

  // Target: grid home in XY, brightness-driven depth in Z.
  vec3 target = home(uv, uSpread, uAspect) + vec3(0.0, 0.0, lumC * uDepthScale);

  // Spring toward target + viscous damping.
  vec3 force = uSpring * (target - pos) - uDamping * vel;

  // Echolocation "ping": motion injects an outward (toward-camera) impulse.
  force.z += motion * uMotionGain;

  // Low-frequency organic drift keeps the cloud alive when still.
  force += curlNoise(pos * 0.14 + uTime * 0.08) * uTurbulence;

  // High-frequency grain: fine, fast noise so particles shimmer like sand.
  force += curlNoise(pos * 0.95 + uTime * 0.6) * uGrain;

  vel += force * uDelta;

  // Clamp speed so a stalled tab / big dt can't blow the springs to NaN.
  float sp = length(vel);
  if (sp > uMaxSpeed) vel *= uMaxSpeed / sp;

  gl_FragColor = vec4(vel, 1.0);
}
`;
