// Pengaman sebelum preview/deploy: pastikan secret key tidak ikut masuk bundle Worker.
//
// Kenapa perlu: OpenNext menanam isi file .env* (termasuk .env.test.local) ke
// .open-next/cloudflare/next-env.mjs, lalu ikut ter-upload saat deploy.
// Secret key untuk tes disimpan di .secrets.test.local (tidak dibaca OpenNext/Next.js).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const OUTPUT = join(ROOT, ".open-next");

// Nama variabel rahasia, atau nilai key Supabase sungguhan (bukan sekadar prefix
// "sb_secret_" yang dipakai library untuk mengecek jenis key).
const FORBIDDEN = [
  { label: "nama variabel SUPABASE_SECRET_KEY", re: /SUPABASE_SECRET_KEY/ },
  { label: "nama variabel SERVICE_ROLE", re: /SUPABASE_SERVICE_ROLE_KEY/ },
  { label: "nilai secret key (sb_secret_…)", re: /sb_secret_[A-Za-z0-9_-]{16,}/ },
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

let files;
try {
  files = walk(OUTPUT);
} catch {
  console.error("✖ Folder .open-next tidak ditemukan. Jalankan `opennextjs-cloudflare build` dulu.");
  process.exit(1);
}

const findings = [];
for (const file of files) {
  const content = readFileSync(file, "latin1");
  for (const { label, re } of FORBIDDEN) {
    if (re.test(content)) findings.push(`${relative(ROOT, file)}: ${label}`);
  }
}

if (findings.length > 0) {
  console.error("✖ Secret ditemukan di bundle Worker. Preview/deploy dibatalkan.\n");
  for (const f of findings) console.error(`  - ${f}`);
  console.error(
    "\nBiasanya karena SUPABASE_SECRET_KEY ada di file .env* (misal .env.test.local)." +
      "\nPindahkan ke .secrets.test.local (khusus tes), lalu build ulang.",
  );
  process.exit(1);
}

console.log(`✓ Bundle Worker bersih dari secret key (${files.length} file diperiksa).`);
