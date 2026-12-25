import { defineConfig } from "@playwright/test";

// The tests run against a real Go server loaded with a tiny fixture graph.
// E2E_WEB_PORT lets the tests run beside another dev server on the default port.
const webPort = process.env.E2E_WEB_PORT ?? "5173";

export default defineConfig({
  testDir: "e2e",
  // Reduced motion shows every answer at once; the animation has its own test.
  use: { baseURL: `http://localhost:${webPort}`, reducedMotion: "reduce" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 } } },
    { name: "firefox", use: { browserName: "firefox", viewport: { width: 1280, height: 800 } } },
    { name: "webkit", use: { browserName: "webkit", viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    {
      command: `go run ../cmd/server -snapshot e2e/fixture.jsonl.gz -addr :8080 -allow-origin http://localhost:${webPort}`,
      url: "http://localhost:8080/healthz",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: `npm run dev -- --port ${webPort}`,
      url: `http://localhost:${webPort}`,
      reuseExistingServer: true,
    },
  ],
});
