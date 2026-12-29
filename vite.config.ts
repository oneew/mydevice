import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  resolve: {
    alias: {
      "@tauri-apps/api/core": path.resolve(__dirname, "src/shims/tauri-core.ts"),
      "@tauri-apps/api/app": path.resolve(__dirname, "src/shims/tauri-app.ts"),
      "@tauri-apps/api/event": path.resolve(__dirname, "src/shims/tauri-event.ts"),
      "@tauri-apps/api/webviewWindow": path.resolve(__dirname, "src/shims/tauri-webview-window.ts"),
      "@tauri-apps/plugin-dialog": path.resolve(__dirname, "src/shims/tauri-dialog.ts"),
      "@tauri-apps/plugin-opener": path.resolve(__dirname, "src/shims/tauri-opener.ts"),
    },
  },
  server: {
    port: 3000,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
