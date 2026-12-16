import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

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

/**
 * Variabel NEXT_PUBLIC_ ditanam ke kode saat `next build` (juga di dalam
 * `npm run preview` / `npm run deploy`). Kalau kosong saat build, Worker
 * yang ter-deploy tidak bisa menghubungi Supabase. Jadi build dihentikan.
 */
function checkBuildEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const missing = [
    !url && "NEXT_PUBLIC_SUPABASE_URL",
    !key && "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ].filter(Boolean);

  if (missing.length > 0) {
    throw new Error(
      `Build dihentikan: ${missing.join(" dan ")} belum diisi. Isi di .env.local (lihat .env.example) atau sebagai environment variable saat build.`,
    );
  }
  if (key!.startsWith("sb_secret_")) {
    throw new Error(
      "Build dihentikan: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY berisi secret key (sb_secret_...). Pakai publishable key (sb_publishable_...); secret key akan ikut terkirim ke browser.",
    );
  }
}

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) checkBuildEnv();
  return nextConfig;
}

import("@opennextjs/cloudflare").then((m) => m.initOpenNextCloudflareForDev());
