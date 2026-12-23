import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { chunkSizeWarningLimit: 1500 },
  worker: { format: "es" },
  // Only imported by the lazy street view: bundle them up front, or the dev server finds them at
  // the first ride and reloads the page in the middle of it.
  optimizeDeps: { include: ["three", "three/addons/utils/BufferGeometryUtils.js", "@mapbox/vector-tile", "pbf"] },
  server: { watch: { ignored: ["**/android/**", "**/release/**"] } },
});
