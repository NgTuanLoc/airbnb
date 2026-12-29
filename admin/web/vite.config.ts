import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// The operator console's SPA. Everything under /api goes to the console's backend (Aspire passes its address), which
// holds the session cookie and the upstream keys; xfwd passes the browser's address on for the sign-in limit.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3001,
    proxy: {
      "/api": { target: process.env.services__admin__http__0 ?? "http://localhost:5301", xfwd: true },
    },
  },
  test: {
    environment: "jsdom",
    // Times read the same on every machine.
    env: { TZ: "UTC" },
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
