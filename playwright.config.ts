import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3123";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: { baseURL, trace: "retain-on-failure" },
  webServer: [
    {
      command: "node tests/openai-stub.mjs",
      url: "http://127.0.0.1:3124/health",
    },
    {
      command: "npm run start -- --hostname 127.0.0.1 --port 3123",
      url: baseURL,
      env: {
        OPENAI_API_KEY: "local-test-only",
        OPENAI_BASE_URL: "http://127.0.0.1:3124/v1",
        VECTOR_STORE_ID: "vs_test",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
