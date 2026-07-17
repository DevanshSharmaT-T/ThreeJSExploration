import * as THREE from "three";

/**
 * A single grain: a cuboid (square cross-section) with a pyramid cap at each
 * end — profile `<|====|>`. Built along X (the winding math below is verified
 * in that frame) then rotated so the long axis is **Y**, i.e. the lattice reads
 * vertical. Total length is normalized to 1.0 so instances can apply a plain
 * UNIFORM scale, which keeps normals valid without an inverse-transpose.
 *
 * Non-indexed with flat per-triangle normals: crisp facets are the whole point,
 * and sharing vertices would average perpendicular face normals at every corner
 * and round the shard into a blob. 16 triangles / 48 vertices / ~1.1 KB, built
 * once and reused by all instances.
 *
 * @param thickness cross-section side length, as a fraction of total length
 * @param cap       each pyramid cap's length, as a fraction of total length
 */
export function buildShardGeometry(thickness: number, cap: number): THREE.BufferGeometry {
  const h = thickness * 0.5; // cross-section half-extent
  const bx = 0.5 - cap; // where the body meets each cap

  // Ring of 4 corners at a given x, ordered CCW as seen from +X.
  const ring = (x: number): number[][] => [
    [x, -h, -h],
    [x, +h, -h],
    [x, +h, +h],
    [x, -h, +h],
  ];

  const K = ring(-bx); // back ring
  const F = ring(+bx); // front ring
  const EP: number[] = [+0.5, 0, 0]; // +X apex
  const EN: number[] = [-0.5, 0, 0]; // -X apex

  const positions: number[] = [];
  const normals: number[] = [];

  // Push one CCW-wound triangle and its flat normal (same for all 3 vertices).
  const tri = (a: number[], b: number[], c: number[]): void => {
    const ax = a[0]!, ay = a[1]!, az = a[2]!;
    const bx2 = b[0]!, by = b[1]!, bz = b[2]!;
    const cx = c[0]!, cy = c[1]!, cz = c[2]!;

    const e1x = bx2 - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;

    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    positions.push(ax, ay, az, bx2, by, bz, cx, cy, cz);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  };

  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const ki = K[i]!, kj = K[j]!;
    const fi = F[i]!, fj = F[j]!;

    // Body: two triangles per side quad.
    tri(ki, kj, fj);
    tri(ki, fj, fi);

    // Pyramid caps.
    tri(fi, fj, EP);
    tri(kj, ki, EN);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  // +X → +Y, so the shard stands vertical. applyMatrix4 (which rotateZ calls)
  // transforms the normals through a normal matrix too, so facets stay correct.
  geometry.rotateZ(Math.PI / 2);
  return geometry;
}
