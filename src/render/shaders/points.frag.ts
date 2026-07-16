// Per-particle fragment shader: a soft round sprite tinted by a palette ramp
// driven by depth + velocity energy. Two ramps switch on uPalette:
//   0 Thermal (infrared)  1 Sonar (+ radar sweep)  2 Grayscale
export const pointsFragment = /* glsl */ `
precision highp float;

uniform int   uPalette;
uniform float uTime;
uniform float uExposure;

varying float vEnergy;
varying float vDepthT;
varying vec3  vColor;
varying vec2  vRef;

const float TAU = 6.2831853;

// black -> deep purple -> red -> orange -> yellow -> white
vec3 thermal(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.0),            vec3(0.16, 0.0, 0.36), smoothstep(0.0, 0.22, t));
  c = mix(c, vec3(0.75, 0.02, 0.28), smoothstep(0.22, 0.45, t));
  c = mix(c, vec3(1.0, 0.36, 0.0),   smoothstep(0.45, 0.65, t));
  c = mix(c, vec3(1.0, 0.86, 0.12),  smoothstep(0.65, 0.85, t));
  c = mix(c, vec3(1.0),              smoothstep(0.85, 1.0, t));
  return c;
}

// dark teal -> cyan -> white
vec3 sonar(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.0, 0.03, 0.04), vec3(0.0, 0.28, 0.30), smoothstep(0.0, 0.35, t));
  c = mix(c, vec3(0.0, 0.72, 0.62),   smoothstep(0.35, 0.65, t));
  c = mix(c, vec3(0.45, 1.0, 0.92),   smoothstep(0.65, 0.88, t));
  c = mix(c, vec3(0.92, 1.0, 1.0),    smoothstep(0.88, 1.0, t));
  return c;
}

void main() {
  // Round grain: mostly opaque with a thin anti-aliased rim so it reads as a
  // solid sand grain (clean under depth-tested normal blending) yet still glows
  // nicely when additive.
  vec2 pc = gl_PointCoord - 0.5;
  float d = length(pc);
  if (d > 0.5) discard;
  float alpha = smoothstep(0.5, 0.34, d);

  float t = clamp(vDepthT * 0.82 + vEnergy * 0.14, 0.0, 1.0);
  vec3 col;

  if (uPalette == 0) {
    // Camera: reconstruct the live image with the real pixel color. A touch of
    // velocity energy adds a faint highlight where the sand is disturbed.
    col = vColor * uExposure + vEnergy * 0.015;
  } else if (uPalette == 2) {
    col = sonar(t);
    // Rotating radar sweep, seam-free via min(diff, TAU-diff).
    float ang = atan(vRef.y - 0.5, vRef.x - 0.5);
    float diff = mod(ang - uTime * 1.1, TAU);
    float sweep = smoothstep(0.28, 0.0, min(diff, TAU - diff));
    col += vec3(0.1, 0.8, 0.9) * sweep * 0.7;
    col *= (0.55 + t * 0.7 + vEnergy * 0.22) * uExposure;
  } else if (uPalette == 3) {
    col = vec3(t) * (0.55 + t * 0.7 + vEnergy * 0.22) * uExposure;
  } else {
    // Thermal (uPalette == 1)
    col = thermal(t) * (0.55 + t * 0.7 + vEnergy * 0.22) * uExposure;
  }

  gl_FragColor = vec4(col, alpha);
}
`;
