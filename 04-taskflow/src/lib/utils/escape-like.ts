/**
 * Membuat pola ILIKE "mengandung `input`" yang aman untuk PostgREST.
 *
 * - `\`, `%`, `_` di-escape supaya dicari apa adanya.
 * - PostgREST mengubah `*` menjadi `%` sebelum query dijalankan, dan escape `\*`
 *   malah jadi `\%` (persen literal). Karena itu `*` diganti `_` (wildcard satu
 *   karakter). Pemanggil wajib menyaring ulang hasilnya dengan `matchesSearch()`
 *   kalau input mengandung `*`.
 */
export function containsPattern(input: string): string {
  const escaped = input.replace(/[\\%_]/g, (ch) => `\\${ch}`).replace(/\*/g, "_");
  return `%${escaped}%`;
}

/** Pencocokan persis (case-insensitive) untuk menyaring hasil ILIKE. */
export function matchesSearch(text: string, input: string): boolean {
  return text.toLowerCase().includes(input.toLowerCase());
}
