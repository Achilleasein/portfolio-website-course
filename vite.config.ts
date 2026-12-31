import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import sitemap from "./tools/sitemap.ts";
import articleStats from "./tools/articleStats.ts";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), sitemap(), articleStats()],
  // Imports like "components/Nav" resolve through "paths" in tsconfig.json
  resolve: { tsconfigPaths: true },
  // Absolute asset paths, so deep links like /articles/<post> resolve
  // /assets/... instead of /articles/assets/...
  base: "/",
  server: {
    host: "0.0.0.0",
    port: 3000,
    open: true,
  },
  build: {
    // firebase.json serves hosting from build/
    outDir: "build",
    // Which chunk belongs to which page, for tools/prerender.mjs.
    manifest: true,
  },
});
