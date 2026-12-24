import { defineConfig } from "@playwright/test";

// The tests run against a real Go server loaded with a tiny fixture graph.
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:5173" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: [
    {
      command: "go run ../cmd/server -snapshot e2e/fixture.jsonl.gz -addr :8080",
      url: "http://localhost:8080/healthz",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    { command: "npm run dev -- --port 5173", url: "http://localhost:5173", reuseExistingServer: true },
  ],
});
