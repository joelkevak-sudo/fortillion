import { defineConfig } from "vite";

// For local work without `vercel dev`: run a Rust function with
// `VERCEL_DEV_PORT=3101 cargo run --bin today` and start Vite with
// `API_PROXY=http://localhost:3101 npm run dev`.
const proxyTarget = process.env.API_PROXY;
const proxy = proxyTarget ? { "/api": { target: proxyTarget, changeOrigin: true } } : undefined;

// AdSense wants /ads.txt naming the publisher; write it when the ID is set.
const adsTxt = {
  name: "ads-txt",
  generateBundle(this: { emitFile: (f: { type: "asset"; fileName: string; source: string }) => void }) {
    const client = process.env.VITE_ADSENSE_CLIENT?.trim() ?? "";
    if (/^ca-pub-\d+$/.test(client)) {
      const pub = client.replace("ca-", "");
      this.emitFile({ type: "asset", fileName: "ads.txt", source: `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n` });
    }
  },
};

export default defineConfig({
  plugins: [adsTxt],
  server: { proxy },
  preview: { proxy },
});
