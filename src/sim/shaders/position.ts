// Position integration — semi-implicit (symplectic) Euler: velocity was already
// advanced this step, so integrating position with the NEW velocity keeps the
// spring stable. `resolution`, `texturePosition`, `textureVelocity` are injected
// by GPUComputationRenderer.
export const positionFragment = /* glsl */ `
uniform float uDelta;

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec3 pos = texture2D(texturePosition, uv).xyz;
  vec3 vel = texture2D(textureVelocity, uv).xyz;
  gl_FragColor = vec4(pos + vel * uDelta, 1.0);
}
`;
