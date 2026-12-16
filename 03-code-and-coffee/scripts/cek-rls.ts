// Membuktikan RLS & pengaturan Auth bekerja dari sudut pandang pengunjung
// anonim: hanya Project URL + publishable key dari .env.local, tanpa login.
//
// Jalankan: npm run cek-rls
//
// Script ini tidak boleh berhasil mengubah data. Kalau sebuah cek GAGAL,
// artinya pengunjung anonim BISA melakukan hal tersebut: periksa policy di
// supabase/schema.sql dan pengaturan Auth di dashboard.

import { createClient } from "@supabase/supabase-js";
import type { Database } from "../lib/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error(
    "NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY belum ada di .env.local",
  );
  process.exit(1);
}
if (key.startsWith("sb_secret_")) {
  console.error("Yang dipakai harus publishable key, bukan secret key.");
  process.exit(1);
}

// Client baru tanpa session: benar-benar pengunjung anonim
const supabase = createClient<Database>(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type Hasil = { nama: string; lulus: boolean; detail: string };
const hasil: Hasil[] = [];

function catat(nama: string, lulus: boolean, detail: string) {
  hasil.push({ nama, lulus, detail });
  console.log(`${lulus ? "LULUS" : "GAGAL"}  ${nama}`);
  console.log(`       ${detail}`);
}

const stamp = Date.now();

// Artikel published sebagai target update/delete
const { data: target, error: targetError } = await supabase
  .from("articles")
  .select("id, title, slug, view_count")
  .eq("published", true)
  .order("published_at", { ascending: true })
  .limit(1)
  .maybeSingle();

if (targetError || !target) {
  console.error(
    "Tidak bisa membaca artikel published untuk dijadikan target uji:",
    targetError?.message ?? "tabel kosong",
  );
  process.exit(1);
}
console.log(`Target uji: "${target.title}" (${target.slug})\n`);

// 1. INSERT harus ditolak -------------------------------------------------
{
  const slug = `cek-rls-${stamp}`;
  const { data, error } = await supabase
    .from("articles")
    .insert({ title: "Cek RLS", slug, content: "tidak boleh tersimpan", published: true })
    .select("id");

  catat(
    "Insert artikel baru ditolak",
    Boolean(error) && !data?.length,
    error
      ? `Ditolak: ${error.message}${error.code ? ` (${error.code})` : ""}`
      : `Insert BERHASIL, ${data?.length ?? 0} baris dibuat dengan slug ${slug}. Hapus manual!`,
  );
}

// 2. UPDATE tidak boleh mengubah apa pun -----------------------------------
{
  const { data, error } = await supabase
    .from("articles")
    .update({ title: `DIRETAS ${stamp}`, view_count: 999999 })
    .eq("id", target.id)
    .select("id");

  const { data: after } = await supabase
    .from("articles")
    .select("title, view_count")
    .eq("id", target.id)
    .single();

  const unchanged =
    after?.title === target.title && after?.view_count === target.view_count;

  catat(
    "Update artikel tidak mengubah data",
    !data?.length && unchanged,
    unchanged
      ? `Data tetap sama. ${error ? `Ditolak: ${error.message}` : "0 baris terubah"}`
      : `Data BERUBAH: judul "${after?.title}", view_count ${after?.view_count}`,
  );
}

// 3. DELETE tidak boleh menghapus apa pun ----------------------------------
{
  const { data, error } = await supabase
    .from("articles")
    .delete()
    .eq("id", target.id)
    .select("id");

  const { data: still } = await supabase
    .from("articles")
    .select("id")
    .eq("id", target.id)
    .maybeSingle();

  catat(
    "Delete artikel tidak menghapus data",
    !data?.length && Boolean(still),
    still
      ? `Artikel masih ada. ${error ? `Ditolak: ${error.message}` : "0 baris terhapus"}`
      : "Artikel TERHAPUS oleh pengunjung anonim!",
  );
}

// 4. Draft tidak boleh terbaca ---------------------------------------------
{
  const { data: drafts, error } = await supabase
    .from("articles")
    .select("id, title")
    .eq("published", false);

  // Juga cek query tanpa filter: semua yang kembali harus published
  const { data: semua } = await supabase.from("articles").select("published");
  const bocorTanpaFilter = (semua ?? []).filter((a) => !a.published).length;

  const jumlah = drafts?.length ?? 0;
  catat(
    "Draft tidak terbaca",
    !error && jumlah === 0 && bocorTanpaFilter === 0,
    error
      ? `Query error: ${error.message}`
      : jumlah === 0 && bocorTanpaFilter === 0
        ? `0 draft terbaca (query published=false dan query tanpa filter, ${semua?.length ?? 0} artikel published terlihat)`
        : `${Math.max(jumlah, bocorTanpaFilter)} draft TERBACA: ${(drafts ?? []).map((d) => d.title).join(", ")}`,
  );
}

// 5. signUp harus ditolak --------------------------------------------------
{
  const email = `cek-rls-${stamp}@example.com`;
  const { data, error } = await supabase.auth.signUp({
    email,
    password: `Cek-RLS-${stamp}-x!`,
  });

  catat(
    "Pendaftaran akun baru ditolak",
    Boolean(error) && !data.user,
    error
      ? `Ditolak: ${error.message}${error.code ? ` (${error.code})` : ""}`
      : `Pendaftaran BERHASIL untuk ${email}. Matikan signup dan hapus user ini di dashboard!`,
  );
}

// Ringkasan ----------------------------------------------------------------
const gagal = hasil.filter((h) => !h.lulus).length;
console.log(
  `\n${hasil.length - gagal}/${hasil.length} cek LULUS${gagal ? `, ${gagal} GAGAL` : ""}`,
);
process.exit(gagal ? 1 : 0);
