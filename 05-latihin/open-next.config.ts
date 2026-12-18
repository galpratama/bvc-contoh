// Konfigurasi OpenNext untuk Cloudflare Workers.
// Tanpa R2 incremental cache: app ini tidak memakai ISR/revalidate, dan R2 bucket
// butuh akun Cloudflare. Kalau nanti perlu, lihat https://opennext.js.org/cloudflare/caching
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
