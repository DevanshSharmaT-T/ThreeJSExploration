// Dev server: serves the bundled frontend with hot module reloading.
// Bun's HTML import transpiles & bundles the whole src graph (three.js, lil-gui,
// shaders, CSS) with zero extra config — no vite/webpack needed.
import index from "./src/index.html";

const server = Bun.serve({
  hostname: "10.10.10.37",
  port: Number(process.env.PORT) || 3141,
  routes: {
    "/": index,
  },
  development: {
    hmr: true,
    console: true,
  },
  // getUserMedia only works on a secure context (HTTPS or localhost). Since the
  // server is bound to a LAN IP, we serve HTTPS with a self-signed cert so the
  // camera prompt appears. Regenerate the cert with the openssl command in the
  // README if the IP changes. Delete key.pem/cert.pem to fall back to HTTP.
  tls: { key: Bun.file("key.pem"), cert: Bun.file("cert.pem") },
});

console.log(`Particle.vibe → ${server.url}`);
