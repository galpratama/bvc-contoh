// Konstanta dan aturan interview yang dipakai bersama oleh route (server) dan halaman (client).
// Jangan taruh secret di file ini.

export const JUMLAH_PERTANYAAN = 5;

/** Batas dari SPEC.md: maksimal 1.500 karakter per jawaban. */
export const BATAS_JAWABAN = 1500;

export const DAFTAR_POSISI = [
  "Frontend Developer junior",
  "Backend Developer junior",
  "UI/UX Designer junior",
  "Data Analyst junior",
  "QA Engineer junior",
] as const;

export type Posisi = (typeof DAFTAR_POSISI)[number];

/**
 * Panjang jawaban dihitung per code point, sama seperti char_length() di Postgres
 * (constraint answers.jawaban), bukan per UTF-16 unit seperti String.length.
 */
export function panjangJawaban(teks: string): number {
  return [...teks].length;
}
