import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents & partialPrefetching sengaja tidak dipakai: belum didukung
  // OpenNext di Cloudflare Workers (request hang). Lihat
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

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
