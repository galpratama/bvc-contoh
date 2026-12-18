// Aturan form pembelian paket, dipakai bersama oleh route (server) dan form (client).

export const NAMA_PAKET = "Paket 20 sesi LatihIn";

/**
 * Normalisasi nomor HP Indonesia: buang spasi/tanda hubung/titik/kurung,
 * ubah awalan +62 atau 62 menjadi 0. Hasil null kalau bukan nomor HP yang valid.
 */
export function normalisasiNomorHp(masukan: string): string | null {
  let n = masukan.replace(/[\s\-.()]/g, "");
  if (n.startsWith("+62")) n = `0${n.slice(3)}`;
  else if (n.startsWith("62")) n = `0${n.slice(2)}`;
  return /^08\d{7,12}$/.test(n) ? n : null;
}
