import type { SupabaseClient } from "@supabase/supabase-js";

// Aturan kuota (lihat PLAN.md bagian 2):
// - Gratis 5 sesi per user per hari (tanggal WIB).
// - Sesudah gratis habis, pakai paket: sisa = 20 x payments lunas - pemakaian jenis 'paket'.
// cekJatah() murni tanpa I/O supaya mudah dites. Angka 5 dan 20 juga ada di 0002_pakai_jatah.sql:
// ubah keduanya bersamaan.

export const GRATIS_PER_HARI = 5;
export const SESI_PER_PAKET = 20;

export type JenisPemakaian = "gratis" | "paket";

export type Hitungan = {
  /** Baris pemakaian jenis 'gratis' milik user dengan tanggal hari ini (WIB). */
  gratisHariIni: number;
  /** Jumlah payments user berstatus 'lunas'. */
  paymentsLunas: number;
  /** Semua baris pemakaian jenis 'paket' milik user (tanpa batas tanggal). */
  paketTerpakai: number;
};

export type HasilJatah =
  | { boleh: true; jenis: JenisPemakaian; sisaGratis: number; sisaPaket: number }
  | { boleh: false; jenis: null; sisaGratis: 0; sisaPaket: 0 };

export function cekJatah(h: Hitungan): HasilJatah {
  const sisaGratis = Math.max(0, GRATIS_PER_HARI - h.gratisHariIni);
  const sisaPaket = Math.max(0, SESI_PER_PAKET * h.paymentsLunas - h.paketTerpakai);

  if (sisaGratis > 0) return { boleh: true, jenis: "gratis", sisaGratis, sisaPaket };
  if (sisaPaket > 0) return { boleh: true, jenis: "paket", sisaGratis, sisaPaket };
  return { boleh: false, jenis: null, sisaGratis: 0, sisaPaket: 0 };
}

/** Tanggal hari ini di WIB (UTC+7, tanpa daylight saving) dalam format YYYY-MM-DD. */
export function tanggalWIB(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// ------------------------------------------------------------------ I/O
// `db` adalah client admin (secret key); dioper sebagai parameter supaya bisa diganti tiruan di tes.

export class JatahDbError extends Error {}

async function hitung(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const { count, error } = await q;
  if (error) throw new JatahDbError(`Gagal menghitung kuota: ${JSON.stringify(error)}`);
  return count ?? 0;
}

export async function ambilHitungan(
  db: SupabaseClient,
  userId: string,
  tanggal: string,
): Promise<Hitungan> {
  const head = { count: "exact" as const, head: true };
  const [gratisHariIni, paymentsLunas, paketTerpakai] = await Promise.all([
    hitung(
      db
        .from("pemakaian")
        .select("id", head)
        .eq("user_id", userId)
        .eq("jenis", "gratis")
        .eq("tanggal", tanggal),
    ),
    hitung(db.from("payments").select("id", head).eq("user_id", userId).eq("status", "lunas")),
    hitung(db.from("pemakaian").select("id", head).eq("user_id", userId).eq("jenis", "paket")),
  ]);
  return { gratisHariIni, paymentsLunas, paketTerpakai };
}

export type HasilPakai = { ok: true; jenis: JenisPemakaian } | { ok: false; alasan: "KUOTA_HABIS" };

/** Cek kuota dan catat pemakaian sekaligus lewat fungsi Postgres pakai_jatah (0002_pakai_jatah.sql). */
export async function pakaiJatah(
  db: SupabaseClient,
  userId: string,
  sessionId: string,
): Promise<HasilPakai> {
  const { data, error } = await db.rpc("pakai_jatah", { p_user: userId, p_session: sessionId });
  if (error) throw new JatahDbError(`Gagal memakai jatah: ${JSON.stringify(error)}`);
  if (data === "gratis" || data === "paket") return { ok: true, jenis: data };
  if (data === "habis") return { ok: false, alasan: "KUOTA_HABIS" };
  throw new JatahDbError(`Hasil pakai_jatah tidak dikenal: ${JSON.stringify(data)}`);
}

/** Batalkan pemakaian sesi ini (mis. AI gagal sebelum pertanyaan pertama). */
export async function kembalikanJatah(db: SupabaseClient, sessionId: string): Promise<void> {
  await db.from("pemakaian").delete().eq("session_id", sessionId);
}
