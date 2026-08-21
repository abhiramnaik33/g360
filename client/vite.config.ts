import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  // Tailwind runs through the Vite plugin above, so this project needs no
  // PostCSS config. Declaring an inline one stops Vite searching parent
  // directories, where the superseded Next.js app's postcss.config.mjs would
  // otherwise be picked up and fail on a plugin that is not installed here.
  css: { postcss: { plugins: [] } },
  server: {
    port: 5173,
    // The API keeps its own origin; the client talks to it with credentials.
    proxy: {
      "/api": { target: "http://localhost:4000", changeOrigin: true },
      "/uploads": { target: "http://localhost:4000", changeOrigin: true },
    },
  },
});
