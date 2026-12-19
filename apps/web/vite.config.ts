import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev only: the page calls the API on its own origin, so forward those paths to
// the local backend (npm run dev:server). Production builds use VITE_API_URL.
const backend = "http://127.0.0.1:4000";

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {
    port: 5174,
    host: true,
    proxy: {
      "^/(auth|users|friends|messages|groups|upload|uploads|tts|health)(/|\\?|$)": backend,
      "/socket.io": { target: backend, ws: true }
    }
  },
  build: {
    outDir: "dist",
    sourcemap: false
  }
});
