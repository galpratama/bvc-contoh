import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Aplikasi ini tidak memakai ISR/revalidasi: data tugas selalu dinamis lewat /api/tasks.
// Halaman prerender cukup dilayani dari Workers static assets, tanpa R2/KV.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
