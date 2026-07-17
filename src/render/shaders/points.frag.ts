// Fragment shader for the shard grains: a hand-rolled lighting term (the scene
// has no three.js lights) over a palette ramp driven by depth + velocity energy.
// Palettes switch on uPalette:
//   0 Camera (real image color)  1 Thermal (infrared)  2 Sonar (indigo)
//   3 Grayscale
export const pointsFragment = /* glsl */ `
precision highp float;

uniform int   uPalette;
uniform float uExposure;
uniform float uLayerFalloff;

varying float vEnergy;
varying float vDepthT;
varying vec3  vColor;
varying vec3  vNormal;
varying vec3  vView;
varying float vLayerT;      // 0 = front layer, 1 = deepest layer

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

// deep indigo -> violet -> lavender -> white
vec3 sonar(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c = mix(vec3(0.02, 0.01, 0.09), vec3(0.13, 0.06, 0.40), smoothstep(0.0, 0.35, t));
  c = mix(c, vec3(0.32, 0.16, 0.80),   smoothstep(0.35, 0.65, t));
  c = mix(c, vec3(0.60, 0.44, 0.99),   smoothstep(0.65, 0.88, t));
  c = mix(c, vec3(0.88, 0.84, 1.00),   smoothstep(0.88, 1.0, t));
  return c;
}

void main() {
  // Lighting: fixed world-space sun. All grains are parallel, so each facet
  // orientation shades identically — which is what makes the <|====|> profile
  // legible. NOTE: L must not be const — normalize() is not a constant
  // expression in GLSL ES 1.00.
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vView);
  vec3 L = normalize(vec3(0.45, 0.75, 0.5));

  float wrap = max(dot(N, L), 0.0) * 0.5 + 0.5;        // wrapped diffuse: no black facets
  float amb = 0.35 + 0.25 * (N.y * 0.5 + 0.5);         // cheap sky/ground hemisphere
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.35;
  float shade = amb + wrap * 0.75 + rim;

  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 32.0) * 0.25;  // mica glint on facets

  float t = clamp(vDepthT * 0.82 + vEnergy * 0.14, 0.0, 1.0);
  vec3 col;

  if (uPalette == 0) {
    // Camera: reconstruct the live image with the real pixel color. A touch of
    // velocity energy adds a faint highlight where the grains are disturbed.
    col = vColor * uExposure + vEnergy * 0.015;
  } else if (uPalette == 2) {
    col = sonar(t) * (0.55 + t * 0.7 + vEnergy * 0.22) * uExposure;
  } else if (uPalette == 3) {
    col = vec3(t) * (0.55 + t * 0.7 + vEnergy * 0.22) * uExposure;
  } else {
    // Thermal (uPalette == 1)
    col = thermal(t) * (0.55 + t * 0.7 + vEnergy * 0.22) * uExposure;
  }

  // Deeper layers dim, so the stack reads as receding depth.
  float layerDim = mix(1.0, uLayerFalloff, vLayerT);
  col = (col * shade + spec) * layerDim;
  gl_FragColor = vec4(col, 1.0);
}
`;
