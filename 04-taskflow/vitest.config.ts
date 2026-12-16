import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

// URL + publishable key dari .env.local, SUPABASE_SECRET_KEY dari .env.test.local.
// Secret key hanya dimuat di proses tes, tidak pernah oleh aplikasi Next.js.
for (const file of [".env.local", ".env.test.local"]) {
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
