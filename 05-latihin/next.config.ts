import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents & partialPrefetching sengaja dimatikan: belum didukung OpenNext
  // Cloudflare (halaman hang di runtime Workers). Lacak:
  // https://github.com/opennextjs/opennextjs-cloudflare/pull/1318
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
