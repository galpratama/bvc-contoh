// Dijalankan otomatis oleh npm sebelum `npm run deploy` (script "predeploy").
//
// Variabel NEXT_PUBLIC_ ditanam ke kode saat build. Supabase lokal
// (http://127.0.0.1:54321) cocok untuk development, tapi kalau ikut
// ter-deploy, Worker di internet tidak bisa menghubunginya dan blog error.
// Script ini menghentikan deploy sebelum itu terjadi.
//
// Urutan sumber nilai sama dengan Next.js: environment variable shell
// menang, lalu .env.production.local, .env.local, .env.production, .env
// (lihat --env-file-if-exists di package.json).

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

const errors: string[] = [];

if (!url) errors.push("NEXT_PUBLIC_SUPABASE_URL kosong.");
if (!key) errors.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY kosong.");

if (url) {
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    errors.push(`NEXT_PUBLIC_SUPABASE_URL bukan URL yang valid.`);
  }
  if (parsed) {
    const local = ["localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]"];
    if (local.includes(parsed.hostname)) {
      errors.push(
        `NEXT_PUBLIC_SUPABASE_URL masih Supabase lokal (${parsed.host}). Pakai URL project Supabase online, mis. https://xxxx.supabase.co.`,
      );
    } else if (parsed.protocol !== "https:") {
      errors.push("NEXT_PUBLIC_SUPABASE_URL harus https://.");
    }
  }
}

if (key && !key.startsWith("sb_publishable_")) {
  errors.push(
    key.startsWith("sb_secret_")
      ? "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY berisi secret key. Jangan pernah dipakai di frontend."
      : "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY harus publishable key (sb_publishable_...).",
  );
}

if (errors.length > 0) {
  console.error("Deploy dibatalkan:\n");
  for (const e of errors) console.error(`  - ${e}`);
  console.error(
    "\nLihat bagian Deploy di README.md untuk cara mengisi nilai produksi.",
  );
  process.exit(1);
}

console.log(
  `Env deploy OK: Supabase ${new URL(url).host}, publishable key terpasang.`,
);
