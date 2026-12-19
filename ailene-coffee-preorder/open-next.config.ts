import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Tanpa R2 incremental cache: aplikasi ini hampir seluruhnya dinamis.
// Lihat docs/setup-guide.md bagian 9.3.
export default defineCloudflareConfig({});
