import * as THREE from "three";

/**
 * A frame source the pipeline can sample: a texture plus a "did a new frame
 * arrive" signal so motion (frame differencing) only advances on real updates.
 */
export interface CaptureSource {
  readonly texture: THREE.Texture;
  /** image aspect ratio (width / height) */
  aspect(): number;
  /** true if a fresh frame arrived since the last call; clears the flag */
  consumeNewFrame(): boolean;
  /** advance procedural sources (no-op for real video) */
  tick(dt: number): void;
  dispose(): void;
}

/** Live webcam capture. Must be started from a user gesture (autoplay policy). */
export class VideoSource implements CaptureSource {
  readonly texture: THREE.VideoTexture;
  private video: HTMLVideoElement;
  private stream: MediaStream;
  private dirty = true; // first frame counts as new
  private usesRVFC = false;

  private constructor(video: HTMLVideoElement, stream: MediaStream) {
    this.video = video;
    this.stream = stream;
    this.texture = new THREE.VideoTexture(video);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;

    // Prefer requestVideoFrameCallback: it fires only on genuinely new camera
    // frames, so cur/prev differencing never sees prev == cur (dead motion).
    if (typeof video.requestVideoFrameCallback === "function") {
      this.usesRVFC = true;
      const loop = () => {
        this.dirty = true;
        video.requestVideoFrameCallback(loop);
      };
      video.requestVideoFrameCallback(loop);
    }
  }

  static async start(): Promise<VideoSource> {
    // getUserMedia is only exposed on a secure context (HTTPS or localhost).
    // On a plain-HTTP LAN IP, navigator.mediaDevices is undefined.
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException(
        "Camera needs a secure context (HTTPS or localhost).",
        "SecurityError",
      );
    }

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    video.srcObject = stream;

    await new Promise<void>((resolve) => {
      video.onloadedmetadata = () => resolve();
    });
    await video.play();

    return new VideoSource(video, stream);
  }

  aspect(): number {
    const w = this.video.videoWidth || 4;
    const h = this.video.videoHeight || 3;
    return w / h;
  }

  consumeNewFrame(): boolean {
    if (this.usesRVFC) {
      const was = this.dirty;
      this.dirty = false;
      return was;
    }
    // Fallback: assume a new frame every render tick.
    return true;
  }

  tick(_dt: number): void {
    // VideoTexture updates itself; nothing to advance.
  }

  dispose(): void {
    this.stream.getTracks().forEach((t) => t.stop());
    this.texture.dispose();
    this.video.srcObject = null;
  }
}
