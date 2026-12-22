// Pindai folder hasil build untuk NILAI secret dari file env lokal.
// Pemakaian: node scripts/check-bundle-secrets.mjs <folder> [<folder> ...]
// Hanya nama variabel dan jumlah file yang dicetak, nilai secret tidak pernah ditampilkan.
// Exit 1 kalau ada nilai secret yang ditemukan.

import fs from "node:fs";
import path from "node:path";

const SECRET = ["SUPABASE_SECRET_KEY", "ANTHROPIC_API_KEY", "MAYAR_API_KEY", "MAYAR_WEBHOOK_TOKEN"];
const FILE_ENV = [".env", ".env.local", ".env.production", ".env.production.local", ".dev.vars"];

function bacaEnv(file) {
  if (!fs.existsSync(file)) return {};
  const hasil = {};
  for (const baris of fs.readFileSync(file, "utf-8").split(/\r?\n/)) {
    const m = baris.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) hasil[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return hasil;
}

const nilai = new Map();
for (const f of FILE_ENV) {
  const env = bacaEnv(f);
  for (const k of SECRET) {
    // Abaikan nilai pendek/kosong supaya tidak salah cocok.
    if (env[k] && env[k].length >= 8) nilai.set(`${k} (${f})`, env[k]);
  }
}

const folder = process.argv.slice(2);
if (folder.length === 0) {
  console.error("Pemakaian: node scripts/check-bundle-secrets.mjs <folder> [...]");
  process.exit(2);
}
for (const dir of folder) {
  if (!fs.existsSync(dir)) {
    console.error(`[check-bundle-secrets] GAGAL: folder ${dir} tidak ada, jadi tidak ada yang dicek`);
    process.exit(1);
  }
}
if (nilai.size === 0) {
  console.log("[check-bundle-secrets] file env lokal tidak berisi secret, jadi tidak ada yang bisa bocor");
  console.log("AMAN: tidak ada secret di hasil build");
  process.exit(0);
}

function* semuaFile(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* semuaFile(p);
    else if (e.isFile()) yield p;
  }
}

let bocor = false;
for (const [nama, v] of nilai) {
  let jumlah = 0;
  for (const dir of folder) {
    for (const f of semuaFile(dir)) {
      if (fs.readFileSync(f).includes(v)) jumlah++;
    }
  }
  console.log(`[check-bundle-secrets] ${nama}: ${jumlah === 0 ? "aman" : `DITEMUKAN di ${jumlah} file`}`);
  if (jumlah > 0) bocor = true;
}
console.log(bocor ? "BAHAYA: ada secret di hasil build, jangan deploy" : "AMAN: tidak ada secret di hasil build");
process.exit(bocor ? 1 : 0);
