import { defineConfig, devices } from "@playwright/test";

// The production build, a local stand-in for the AI service, and three servers for three situations.
const PORT = 3132;
const AI = 3138;
const env = { LLM_BASE_URL: `http://127.0.0.1:${AI}/v1`, LLM_API_KEY: "test", LLM_MODEL: "fake", APP_NAME: "test", QUOTA_MEMORY_OK: "1", LIMIT_PER_DAY: "1000" };
const next = (port: number, more: Record<string, string> = {}) => ({
  command: `npx next start -p ${port}`,
  url: `http://localhost:${port}/privacy`,
  env: { ...env, LIMIT_PER_VISITOR: "500", ...more },
});
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}`, locale: "de-DE", contextOptions: { reducedMotion: "reduce" }, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, hasTouch: true, colorScheme: "dark" }, grep: /@phone/ },
  ],
  webServer: [
    { command: "node e2e/fake-ai.mjs", port: AI, env: { PORT: String(AI) } },
    next(PORT),
    next(PORT + 1, { LIMIT_PER_VISITOR: "1" }),
    // An empty value wins over a key in .env.local.
    next(PORT + 2, { LLM_API_KEY: "" }),
  ],
});
