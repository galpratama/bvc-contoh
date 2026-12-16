import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents / partialPrefetching sengaja tidak diaktifkan:
  // belum didukung penuh oleh @opennextjs/cloudflare (konten dinamis tidak ikut
  // dirender server di runtime Workers). Data aplikasi ini selalu dinamis, jadi
  // tidak ada yang hilang.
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
