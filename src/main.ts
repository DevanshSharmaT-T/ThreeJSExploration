import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { config } from "./config";
import type { CaptureSource } from "./camera/VideoSource";
import { VideoSource } from "./camera/VideoSource";
import { DemoSource } from "./camera/DemoSource";
import { FrameProcessor } from "./camera/FrameProcessor";
import { Simulation } from "./sim/Simulation";
import { ParticlePoints } from "./render/ParticlePoints";
import { Background } from "./render/Background";
import { Post } from "./render/Post";

// --- persistent scene objects ----------------------------------------------
const canvas = document.getElementById("scene") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x03050a, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 0, 24);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0, 0);

const background = new Background(config);
scene.add(background.mesh);

const post = new Post(renderer, scene, camera, config);

// --- pipeline state ---------------------------------------------------------
let source: CaptureSource | null = null;
let frameProc: FrameProcessor | null = null;
let sim: Simulation | null = null;
let particles: ParticlePoints | null = null;
let raf = 0;
let last = 0;

const errorEl = document.getElementById("error");
function showError(msg: string): void {
  if (errorEl) {
    errorEl.textContent = msg;
    errorEl.classList.add("show");
  }
}

// --- pipeline lifecycle -----------------------------------------------------
function teardownPipeline(): void {
  if (particles) {
    scene.remove(particles.mesh);
    particles.dispose();
    particles = null;
  }
  if (sim) {
    sim.dispose();
    sim = null;
  }
  if (frameProc) {
    frameProc.dispose();
    frameProc = null;
  }
}

function buildPipeline(): void {
  if (!source) return;
  teardownPipeline();

  const size = config.gridSize;
  const aspect = source.aspect();

  source.tick(1 / 60); // prime procedural sources so the first luma isn't blank
  frameProc = new FrameProcessor(renderer, source, size, config.mirror);
  frameProc.prime();

  sim = new Simulation(renderer, size, config, aspect);
  particles = new ParticlePoints(size, config, aspect);
  scene.add(particles.mesh);

  if (!sim.supported) {
    config.physics = false; // static depth cloud fallback (no float render targets)
  }

  console.log(
    "[Particle.vibe] WebGL2:",
    renderer.capabilities.isWebGL2,
    "| sim precision:",
    sim.precision,
    "| particles:",
    size * size,
  );
}

// --- render loop ------------------------------------------------------------
function frame(): void {
  raf = requestAnimationFrame(frame);

  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;
  const time = now / 1000;

  if (source) source.tick(dt);
  if (source && frameProc && source.consumeNewFrame()) frameProc.process();

  controls.update();
  background.update(time, config);

  if (sim && particles && frameProc && source) {
    const canPhysics = sim.supported && config.physics;
    if (canPhysics && !config.paused) {
      sim.update(dt, time, frameProc.curLuma, frameProc.prevLuma, config);
    }

    particles.setAdditive(config.additive);

    const u = particles.uniforms;
    u.uMode.value = canPhysics ? 0 : 1;
    if (sim.supported) {
      u.uPosTex.value = sim.positionTexture;
      u.uVelTex.value = sim.velocityTexture;
    }
    u.uLumaTex.value = frameProc.curLuma;
    u.uColorTex.value = source.texture;
    u.uMirror.value = config.mirror ? 1 : 0;
    u.uGrainLen.value = config.grainLength;
    u.uSizeGain.value = config.sizeGain;
    u.uSizeJitter.value = config.sizeJitter;
    u.uDepthScale.value = config.depthScale;
    u.uSpread.value = config.spread;
    u.uAspect.value = source.aspect();
    u.uLayerSpacing.value = config.layerSpacing;
    u.uLayerStagger.value = config.layerStagger;
    u.uLayerFalloff.value = config.layerFalloff;
    u.uPalette.value = config.palette;
    u.uExposure.value = config.exposure;
  }

  post.update(config);
  post.render();
}

// --- resize -----------------------------------------------------------------
function onResize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio, 2);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  post.setSize(w, h, pr);
  background.setAspect(w / h);
}
window.addEventListener("resize", onResize);

// --- boot: request the camera immediately, then run --------------------------
async function boot(): Promise<void> {
  try {
    source = await VideoSource.start();
  } catch (e) {
    const err = e as DOMException;
    const why =
      err.name === "SecurityError" || !window.isSecureContext
        ? "Camera needs HTTPS — open the https:// URL and accept the cert"
        : err.name === "NotAllowedError"
          ? "Camera permission denied"
          : err.name === "NotFoundError"
            ? "No camera found"
            : `Camera error (${err.name})`;
    showError(`${why}. Showing demo for now.`);
    source = new DemoSource();
  }
  buildPipeline();
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
void boot();

// --- Bun HMR: tear down cleanly to avoid duplicate loops / camera streams ---
import.meta.hot?.dispose(() => {
  if (raf) cancelAnimationFrame(raf);
  window.removeEventListener("resize", onResize);
  teardownPipeline();
  source?.dispose();
  background.dispose();
  controls.dispose();
  post.dispose();
  renderer.dispose();
});
