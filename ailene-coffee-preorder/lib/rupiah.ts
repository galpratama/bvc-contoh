// Format harga Rupiah sesuai PRD bagian 8: "Rp25.000" (tanpa spasi, titik ribuan).
// Sengaja tidak memakai Intl.NumberFormat: hasil id-ID/IDR adalah "Rp 25.000"
// (dengan NBSP) dan bergantung pada data ICU runtime (Node vs Workers).
export function formatRupiah(n: number): string {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new RangeError(`Harga harus integer Rupiah >= 0, dapat ${n}`);
  }
  return `Rp${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}
