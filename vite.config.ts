import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/",
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("src/data/prompts-index.json")) return "prompts-index";
          if (id.includes("src/data/prompts-details.json")) return "prompts-details";
          if (id.includes("node_modules/vaul") || id.includes("node_modules/@radix-ui")) {
            return "vendor-drawer";
          }
          if (id.includes("node_modules/react")) return "vendor-react";
          return undefined;
        },
      },
    },
  },
});
