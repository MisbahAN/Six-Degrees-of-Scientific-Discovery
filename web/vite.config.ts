import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// The Go server runs on :8080; in dev the browser talks to it through this proxy.
export default defineConfig({
  plugins: [react()],
  test: { include: ["src/**/*.test.ts"] },
  server: {
    proxy: { "/api": { target: "http://localhost:8080", ws: true }, "/healthz": "http://localhost:8080" },
  },
});
