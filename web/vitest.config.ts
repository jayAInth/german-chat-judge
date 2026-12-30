import { defineConfig } from "vitest/config";

const at = (path: string) => new URL(path, import.meta.url).pathname;
export default defineConfig({
  test: { include: ["test/**/*.test.ts"], alias: { "server-only": at("./test/empty.ts"), "@": at(".") } },
});
