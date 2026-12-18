// Jalankan SETELAH `opennextjs-cloudflare build`, SEBELUM preview/deploy.
//
// OpenNext menyalin SEMUA isi .env, .env.local, dst. ke .open-next/cloudflare/next-env.mjs,
// lalu wrangler membundelnya ke kode Worker. Artinya secret di .env.local (SUPABASE_SECRET_KEY,
// ANTHROPIC_API_KEY, MAYAR_API_KEY, MAYAR_WEBHOOK_TOKEN) ikut tertanam di kode Worker.
//
// Skrip ini menulis ulang file itu supaya hanya berisi variabel NEXT_PUBLIC_*.
// Secret runtime dipasang terpisah lewat `wrangler secret put` (production) atau .dev.vars (preview).
// Nilai env tidak pernah dicetak.

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const file = path.resolve(".open-next/cloudflare/next-env.mjs");

if (!fs.existsSync(file)) {
  console.error(`[strip-server-env] ${file} tidak ada. Jalankan opennextjs-cloudflare build dulu.`);
  process.exit(1);
}

const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
const modes = ["production", "development", "test"];

const dibuang = new Set();
const isi = modes
  .map((mode) => {
    const vars = mod[mode] ?? {};
    const publik = {};
    for (const [k, v] of Object.entries(vars)) {
      if (k.startsWith("NEXT_PUBLIC_")) publik[k] = v;
      else dibuang.add(k);
    }
    return `export const ${mode} = ${JSON.stringify(publik)};\n`;
  })
  .join("");

fs.writeFileSync(file, isi);

// Verifikasi: tidak ada nama variabel non-publik yang tersisa.
const hasil = fs.readFileSync(file, "utf-8");
for (const k of dibuang) {
  if (hasil.includes(`"${k}"`)) {
    console.error(`[strip-server-env] GAGAL: ${k} masih ada di next-env.mjs`);
    process.exit(1);
  }
}

console.log(
  `[strip-server-env] next-env.mjs hanya berisi NEXT_PUBLIC_*. Dibuang dari bundle: ${
    [...dibuang].sort().join(", ") || "(tidak ada)"
  }`,
);
