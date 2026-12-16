import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// URL + publishable key dari .env.local, SUPABASE_SECRET_KEY dari .secrets.test.local.
//
// Secret key SENGAJA tidak disimpan di file .env*: OpenNext menanam semua file .env*
// (termasuk .env.test.local) ke bundle Worker. .secrets.test.local hanya dibaca di sini.
for (const file of [".env.local", ".secrets.test.local"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
