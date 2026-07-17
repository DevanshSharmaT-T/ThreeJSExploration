# Particle.vibe

Live webcam → real-time **GPU particle-physics** visualizer with an
infrared/thermal and echo/sonar look. Each webcam pixel becomes a particle in a
3D point cloud: **brightness becomes depth**, and **motion pings the cloud** like
an echolocation / infrared sensor return. Every particle carries genuine
position + velocity state, integrated on the GPU each frame (spring-to-target +
damping + motion impulse + curl-noise turbulence).

## Run it

```bash
bun install      # if deps aren't installed yet
bun run dev      # https://10.10.10.37:3141  (hot reload)
```

Open the URL — it asks for camera permission immediately and starts the
animation with the baked-in look. Drag to orbit, scroll to zoom. If the camera
is blocked or missing, it shows a procedural demo source instead (with a small
notice) so there's always something on screen.

**Use `https://`, not `http://`.** The server binds to a LAN IP, and browsers
only expose the camera on a secure context (HTTPS or `localhost`). The dev
server serves HTTPS with a bundled self-signed cert, so on first load the
browser warns "Your connection is not private" — click **Advanced → Proceed**.
After that the camera prompt appears. (Self-signed = untrusted issuer, but the
connection is still encrypted and counts as secure.)

Regenerate the cert if the IP changes (SANs must match the host you open):

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem \
  -days 825 -subj "/CN=Particle.vibe dev" \
  -addext "subjectAltName=IP:10.10.10.37,IP:127.0.0.1,DNS:localhost"
```

Delete `key.pem`/`cert.pem` to fall back to plain HTTP (then reach it via
`http://localhost:3141`, which is also a secure context).

All settings are fixed in [src/config.ts](src/config.ts) — there's no runtime
UI. Edit that file to change the look permanently; the dev server hot-reloads.

> `getUserMedia` needs a secure context — `localhost` is fine. To open it from
> another device on your LAN you'll need HTTPS (see the commented `tls` block in
> [index.ts](index.ts)). Override the port with `PORT=4000 bun run dev`.

Type-check with `bun run typecheck`.

## How it works

```
vortex backdrop (fullscreen quad, log-polar tunnel) ──┐
                                                      ▼
webcam ─▶ VideoTexture ─▶ FrameProcessor ─▶ cur/prev luma textures
                                                  │
                                                  ▼
                              GPUComputationRenderer (position + velocity)
                              spring→target(brightness=depth) + damping
                              + motion impulse (cur−prev) + curl noise
                                                  │
                                                  ▼
                              instanced 3D shards read the position texture
                              ─▶ indigo sonar / thermal palette ─▶ bloom
```

- **[src/camera/](src/camera/)** — `VideoSource` (webcam) and `DemoSource`
  (procedural fallback) both implement `CaptureSource`. `FrameProcessor`
  downsamples each frame to a luminance texture and ping-pongs current/previous
  so motion can be detected. The cur/prev swap is driven by
  `requestVideoFrameCallback` so it only advances on genuinely new camera frames.
- **[src/sim/](src/sim/)** — `Simulation` wraps three's `GPUComputationRenderer`.
  Position + velocity live in float textures and are integrated with
  semi-implicit Euler in the velocity/position fragment shaders. Falls back
  Float → HalfFloat, and to a static depth cloud if float render targets are
  unavailable.
- **[src/render/](src/render/)** — `ParticlePoints` draws the cloud (positions
  read from the sim texture in the vertex shader); `Post` adds bloom.
- **[src/config.ts](src/config.ts)** — the single, fixed set of parameters the
  whole pipeline reads (physics, palette, point size, bloom). Change the look
  here.

Shaders are TypeScript template-literal exports (`/* glsl */`), bundled by Bun
with zero extra config.

## Tuning (edit [src/config.ts](src/config.ts))

- **`palette`** — `0` Camera (real image color), `1` Thermal (infrared),
  `2` Sonar (indigo, current default), `3` Grayscale. **`additive`**
  trades the crisp image for a glowing sensor aesthetic.
- **`grain`** — high-frequency jitter so grains shimmer like sand. **`turbulence`**
  is slower, larger-scale drift.
- **`spring` / `damping`** — soft spring + firm damping makes motion settle like
  sand; crank spring for a snappier, rigid feel.
- **`motionGain`** — how hard movement kicks grains outward (the echolocation
  effect). **`depthScale`** (±) flips which way brightness pushes.
- **Grain shape** — each grain is a 3D shard: a cuboid with pyramid caps
  (`<|====|>`), standing **vertical** (long axis Y), all parallel.
  **`grainLength`** is its world-space height; **`grainThickness`** and
  **`grainCap`** are ratios of that length and rebuild the geometry.
  **`sizeGain`** is how much a shard swells with velocity.
- **`layers` + `layerStagger`** — 5 stacked depth sheets (layer 0 is the front),
  each re-reading the same sim texel at a different Z offset
  (**`layerSpacing`**). **`layerStagger`** puts odd layers half a cell over, so
  columns read `layer0-layer1-layer0-layer1` (a brick pattern): layers 0/2/4 sit
  at one x, layers 1/3 at the other. The sim still runs once at `gridSize²`; only
  instances multiply (128²×5 = 82k shards ≈ 1.3M triangles — **drop `layers` to 4
  if it's slow**).
- **Why two fat positions and not N thin ones** — spreading the layers evenly
  across the cell is tidier on paper, but `depthScale` scatters grains through ~5
  units of Z (perspective then throws them ~26% apart on screen) and
  `turbulence` drifts each ~20% of a cell. Columns that thin don't survive it.
  Two positions wide enough to tile do. **The shard must reach half a cell**
  (`0.099 ≥ 0.0953`) or the alternation leaves vertical stripes.
- **`layerFalloff`** — brightness of the deepest layer vs the front (`0.4` → the
  stack ramps 1.00 / 0.85 / 0.70 / 0.55 / 0.40), so depth reads as shading.
- **Tuning is coupled.** Shard width (`grainThickness × grainLength`) must be
  ≥ half a cell = `spread × aspect / gridSize / 2`; change `gridSize`, `spread`,
  `grainLength` or `grainThickness` and re-check it or the stripes come back.
  **`sizeJitter`** is `0` because any variation would shrink some grains below
  that and break the tiling.
- **`background`** — an endless indigo vortex behind the grains, drawn as one
  fullscreen clip-space quad. It uses log-polar coords (`depth = 0.3/r`), so the
  centre is infinitely far away and the tunnel recedes forever with no loop
  point; twisting the angle by that depth is what curls it into a vortex.
  **`bgSpeed`** (negative = swirls inward), **`bgTwist`**, **`bgArms`**, and
  **`bgIntensity`** tune it. Keep `bgIntensity` under
  `bloomThreshold / 1.16 ≈ 0.43` or the arms bloom and fight the grains. It's a
  fullscreen pass, so it's pure fill-rate — set `background: false` to drop it.
- **`gridSize`** trades detail for frame rate. **This is the main perf lever** —
  total instances are `gridSize² × layers` (128²×5 = 82k shards ≈ 1.3M
  triangles). Raising it to 256 quadruples that.
