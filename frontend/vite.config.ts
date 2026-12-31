import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  envDir: "..",
  plugins: [react()],
  define: {
    global: "window"
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src")
    }
  },
  server: {
    port: 5174,
    host: "0.0.0.0",
    proxy: {
      "/api": {
        target: "http://localhost:8088",
        changeOrigin: true
      },
      "/ws": {
        target: "http://localhost:8088",
        changeOrigin: true,
        ws: true
      }
    }
  }
});
