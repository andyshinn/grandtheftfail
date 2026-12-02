import { defineConfig } from "vite";

export default defineConfig({
  root: new URL(".", import.meta.url).pathname,
  publicDir: "public",
  build: { outDir: "dist", emptyOutDir: true, target: "es2022" },
  server: {
    // `npm run dev` (wrangler) serves the API on 8787; the SPA falls back to the mock without it.
    proxy: { "/api": "http://localhost:8787" },
  },
});
