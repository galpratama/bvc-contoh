// Logika keranjang pelanggan (PRD P-2), tanpa React supaya bisa di-unit-test.
// Keranjang hanya menyimpan item yang dipilih: jumlah selalu 1..MAKS_PER_ITEM.
// Total di sini hanya untuk tampilan. Harga final dihitung ulang oleh RPC
// create_order dari menu_items, bukan dari klien.

export type Keranjang = Readonly<Record<number, number>>

// Asumsi: batas per item untuk tampilan. Database menerima 1-9999, dan
// PRD bagian 11 no. 7 (batas jumlah per pesanan) masih terbuka.
export const MAKS_PER_ITEM = 20

type MenuHarga = { id: number; harga: number }

export function jumlahDari(k: Keranjang, id: number): number {
  return k[id] ?? 0
}

export function tambah(k: Keranjang, id: number): Keranjang {
  const sekarang = jumlahDari(k, id)
  if (sekarang >= MAKS_PER_ITEM) return k
  return { ...k, [id]: sekarang + 1 }
}

export function kurang(k: Keranjang, id: number): Keranjang {
  const sekarang = jumlahDari(k, id)
  if (sekarang === 0) return k
  if (sekarang <= 1) {
    const sisa = { ...k }
    delete sisa[id]
    return sisa
  }
  return { ...k, [id]: sekarang - 1 }
}

export function totalHarga(k: Keranjang, menu: readonly MenuHarga[]): number {
  let total = 0
  for (const item of menu) total += jumlahDari(k, item.id) * item.harga
  return total
}

export function jumlahItem(k: Keranjang): number {
  return Object.values(k).reduce((a, b) => a + b, 0)
}

export function bisaLanjut(k: Keranjang): boolean {
  return jumlahItem(k) > 0
}

// Format p_items untuk RPC create_order (sama dengan validasiKiriman di lib/kirim-pesanan.ts).
export function keItemsRpc(k: Keranjang): { menu_item_id: number; jumlah: number }[] {
  return Object.entries(k).map(([id, jumlah]) => ({ menu_item_id: Number(id), jumlah }))
}
