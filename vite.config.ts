import "dotenv/config";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { join } from "node:path";

// Dev: the web app runs on http://localhost:5173 and forwards /api to the API server on :3000 (PORT).
// Build: `npm run build` writes web/dist, which the API server then serves on http://localhost:3000.
// HOST=0.0.0.0 in .env also opens the dev site to phones on the same Wi-Fi.
const host = (process.env.HOST || "127.0.0.1").trim();
const apiPort = (process.env.PORT || "3000").trim();

export default defineConfig({
  root: join(import.meta.dirname, "web"),
  plugins: [react()],
  resolve: { alias: { "@": join(import.meta.dirname, "web", "src"), "@shared": join(import.meta.dirname, "shared") } },
  server: {
    host,
    port: 5173,
    strictPort: true,
    proxy: { "/api": { target: `http://127.0.0.1:${apiPort}` } },
  },
  build: { outDir: join(import.meta.dirname, "web", "dist"), emptyOutDir: true },
});
