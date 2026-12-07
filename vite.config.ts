import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => {
  const isDev = mode === "development";

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    build: {
      sourcemap: isDev ? "inline" : false,
      minify: !isDev,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules/pdfjs-dist")) return "vendor-pdf";
            if (id.includes("node_modules/@supabase")) return "vendor-supabase";
            if (id.includes("node_modules/motion")) return "vendor-motion";
            if (
              id.includes("node_modules/react") ||
              id.includes("node_modules/react-dom") ||
              id.includes("node_modules/react-router")
            ) {
              return "vendor-react";
            }
          },
        },
      },
    },
    server: {
      host: "127.0.0.1",
      port: Number.parseInt(process.env.PORT || "5173", 10),
      watch: {
        ignored: [
          "**/e2e/**",
          "**/test-results/**",
          "**/playwright-report/**",
          "**/PROJECT_DELIVERY/**",
        ],
      },
    },
    preview: {
      host: "127.0.0.1",
      port: Number.parseInt(process.env.PORT || "4173", 10),
    },
  };
});
