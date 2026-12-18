/**
 * Pembaca variabel lingkungan. Dibaca saat dipanggil (bukan saat import),
 * supaya `next build` tidak gagal karena secret belum tersedia di waktu build.
 *
 * Variabel secret (tanpa awalan NEXT_PUBLIC_) dibaca lewat fungsi di bawah dan
 * hanya boleh dipakai dari modul yang mengimpor "server-only".
 */

function wajib(nama: string, nilai: string | undefined): string {
  if (!nilai) throw new Error(`Variabel lingkungan ${nama} belum diisi`);
  return nilai;
}

export function publicEnv() {
  return {
    url: wajib("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
    publishableKey: wajib(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
  };
}

export function supabaseSecretKey() {
  return wajib("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY);
}
