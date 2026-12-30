import { defineConfig } from "@playwright/test";

const backendPort = 18002;
const frontendPort = 14174;
const backendUrl = `http://127.0.0.1:${backendPort}`;
const frontendUrl = `http://127.0.0.1:${frontendPort}`;
const python = process.platform === "win32" ? ".venv\\Scripts\\python.exe" : ".venv/bin/python";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: { baseURL: frontendUrl, trace: "retain-on-failure" },
  webServer: [
    {
      command: `${python} -m uvicorn app.main:app --host 127.0.0.1 --port ${backendPort}`,
      cwd: "../backend",
      url: `${backendUrl}/api/health`,
    },
    {
      command: `npm run dev -- --port ${frontendPort}`,
      env: {
        QUEUELESS_API_TARGET: backendUrl,
        VITE_QUEUELESS_API_ORIGIN: "",
        VITE_SUPABASE_URL: "",
        VITE_SUPABASE_PUBLISHABLE_KEY: "",
      },
      url: frontendUrl,
    },
  ],
});
