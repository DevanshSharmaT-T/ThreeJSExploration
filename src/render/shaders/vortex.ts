// Endless indigo vortex backdrop. Drawn as a single fullscreen quad already in
// clip space, so it needs no matrices and always fills the view.
//
// The trick is log-polar coordinates: `depth = k / r` blows up to infinity at the
// centre, so marching it with time gives a tunnel that recedes forever with no
// seam or loop point. Twisting the angle by that depth turns the tunnel into a
// vortex. Kept deliberately cheap (one atan, two sins) — it covers every pixel
// on screen, so it's pure fill-rate cost.
export const vortexVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const vortexFragment = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uAspect;    // viewport aspect (w/h)
uniform float uIntensity;
uniform float uSpeed;     // negative = swirl inward
uniform float uTwist;
uniform float uArms;

varying vec2 vUv;

const float TAU = 6.2831853;

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r = max(length(p), 1e-4);
  float a = atan(p.y, p.x);

  // 1/r → the centre is infinitely far away; adding time marches through it.
  float depth = 0.30 / r + uTime * uSpeed;

  // Twisting by depth is what curls the tunnel into a vortex.
  float swirl = a + depth * uTwist;

  float arms = 0.5 + 0.5 * sin(swirl * uArms);
  float rings = 0.5 + 0.5 * sin(depth * 8.0);
  float v = arms * 0.62 + rings * 0.38;
  v = pow(v, 1.6);

  // Kill the singularity at the centre and vignette the edges so the vortex
  // sits behind the grains instead of competing with them.
  v *= smoothstep(0.015, 0.26, r);
  v *= smoothstep(0.95, 0.28, r);

  // Indigo, matching the sonar palette.
  vec3 col = mix(vec3(0.010, 0.005, 0.030), vec3(0.30, 0.16, 0.78), v);
  col += vec3(0.10, 0.05, 0.38) * pow(v, 3.0); // faint glow along the arms
  col *= uIntensity;

  gl_FragColor = vec4(col, 1.0);
}
`;
