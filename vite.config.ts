import { defineConfig } from "vite";
import { resolve } from "node:path";

// For local work without `vercel dev`: run a Rust function with
// `VERCEL_DEV_PORT=3101 cargo run --bin today` and start Vite with
// `API_PROXY=http://localhost:3101 npm run dev`.
const proxyTarget = process.env.API_PROXY;
const proxy = proxyTarget ? { "/api": { target: proxyTarget, changeOrigin: true } } : undefined;

export default defineConfig({
  server: { proxy },
  preview: { proxy },
  build: {
    rollupOptions: {
      input: { main: resolve(__dirname, "index.html"), ui: resolve(__dirname, "ui.html") },
    },
  },
});
