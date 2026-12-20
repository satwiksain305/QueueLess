import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "QUEUELESS_");

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": env.QUEUELESS_API_TARGET || "http://127.0.0.1:8000",
      },
    },
    test: {
      include: ["src/**/*.test.ts"],
      maxWorkers: 1,
    },
  };
});
