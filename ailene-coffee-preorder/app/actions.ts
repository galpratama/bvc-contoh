'use server'

import { headers } from 'next/headers'
import { PESAN, dariFormData, type DataPelanggan, type ErrorPelanggan } from '@/lib/pelanggan'
import {
  gagal,
  hashSumber,
  keTerkirim,
  kodeErrorRpc,
  sumberDariHeader,
  validasiKiriman,
  type HasilKirim,
} from '@/lib/kirim-pesanan'
import { createAdminClient } from '@/lib/supabase/admin'

export type StatePelanggan =
  | { ok: true; data: DataPelanggan }
  | { ok: false; errors: ErrorPelanggan; nilai: { nama: string; whatsapp: string } }
  | undefined

// Langkah data pelanggan (PRD P-6). Server Action adalah endpoint publik:
// validasi di sini yang menentukan, validasi klien hanya untuk respons cepat.
// Tidak menyimpan apa pun. kirimPesanan (di bawah) memvalidasi ulang sebelum
// memanggil create_order, karena hasil langkah ini dipegang klien.
export async function cekDataPelanggan(_prev: StatePelanggan, formData: FormData): Promise<StatePelanggan> {
  // Pemanggil di luar form bisa mengirim argumen apa saja (mis. objek JSON).
  if (!(formData instanceof FormData)) {
    return { ok: false, errors: { nama: PESAN.namaKosong, whatsapp: PESAN.waKosong }, nilai: { nama: '', whatsapp: '' } }
  }
  const hasil = dariFormData(formData)
  if (hasil.ok) return hasil
  const teks = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v.slice(0, 200) : '')
  return {
    ok: false,
    errors: hasil.errors,
    nilai: { nama: teks(formData.get('nama')), whatsapp: teks(formData.get('whatsapp')) },
  }
}

// Kirim pesanan (PRD 6.1 langkah 5, test-list item 13). Argumen dari klien
// tidak dipercaya: semua divalidasi ulang (lib/kirim-pesanan.ts). Harga,
// kuota slot, slot lewat, dan idempotensi (kunci) dijaga create_order di
// database. Jam slot lewat sengaja tidak dicek di sini supaya acuannya satu:
// sekarang_wib() di database.
// Anti-spam (item 16): create_order hanya bisa dipanggil service_role, jadi
// action ini satu-satunya pintu masuk. Hash IP pengirim dikirim sebagai
// p_sumber; batas per sumber dan per nomor WA per slot dijaga di database.
export async function kirimPesanan(input: unknown): Promise<HasilKirim> {
  const v = validasiKiriman(input)
  if (!v.ok) return gagal('data_tidak_valid', v.errors)
  const { nama, nomorWhatsapp, jamSlot, items, kunci } = v.data

  try {
    const sumber = await hashSumber(sumberDariHeader(await headers()))
    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('create_order', {
      p_jam_slot: jamSlot,
      p_nama: nama,
      p_nomor_whatsapp: nomorWhatsapp,
      p_items: items,
      p_kunci: kunci,
      p_sumber: sumber,
    })
    if (error) {
      const kode = kodeErrorRpc(error.message)
      if (kode === 'gagal' || kode === 'data_tidak_valid') console.error('create_order gagal:', error)
      return gagal(kode)
    }
    const pesanan = keTerkirim(data)
    if (pesanan === null) {
      console.error('Bentuk hasil create_order tidak dikenali:', data)
      return gagal('gagal')
    }
    return { ok: true, pesanan }
  } catch (e) {
    console.error('kirimPesanan error:', e)
    return gagal('gagal')
  }
}
