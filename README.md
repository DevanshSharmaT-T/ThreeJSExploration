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
webcam ─▶ VideoTexture ─▶ FrameProcessor ─▶ cur/prev luma textures
                                                  │
                                                  ▼
                              GPUComputationRenderer (position + velocity)
                              spring→target(brightness=depth) + damping
                              + motion impulse (cur−prev) + curl noise
                                                  │
                                                  ▼
                              THREE.Points reads the position texture
                              ─▶ thermal / sonar palette ─▶ bloom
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

- **`palette`** — `0` Camera (real image color), `1` Thermal (infrared, current
  default), `2` Sonar (rotating radar sweep), `3` Grayscale. **`additive`**
  trades the crisp image for a glowing sensor aesthetic.
- **`grain`** — high-frequency jitter so grains shimmer like sand. **`turbulence`**
  is slower, larger-scale drift.
- **`spring` / `damping`** — soft spring + firm damping makes motion settle like
  sand; crank spring for a snappier, rigid feel.
- **`motionGain`** — how hard movement kicks grains outward (the echolocation
  effect). **`depthScale`** (±) flips which way brightness pushes.
  **`basePointPx`** sets grain size.
- **`gridSize`** trades detail for frame rate (128/256/512 → count is that
  squared).
