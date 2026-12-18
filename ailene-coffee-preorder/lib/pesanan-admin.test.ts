import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  LABEL_STATUS,
  formatNomorWa,
  hitungPerStatus,
  keDaftarPesanan,
  keMikrodetik,
  kePesananAdmin,
  kelompokkanPerSlot,
  linkWa,
  urutkanPesanan,
  type PesananAdmin,
} from './pesanan-admin.ts'

// Bentuk baris persis seperti hasil PostgREST untuk SELECT_PESANAN_ADMIN.
function baris(o: Record<string, unknown> = {}) {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    nomor_pesanan: 'A-001',
    jam_slot: '08:30:00',
    nama_pelanggan: 'Budi',
    nomor_whatsapp: '6281234567890',
    total_harga: 70000,
    status: 'baru',
    dibuat_pada: '2026-12-18T00:05:00.123456+00:00',
    order_items: [
      { id: 1, jumlah: 2, harga_saat_pesan: 25000, menu_items: { nama: 'Kopi Susu' } },
      { id: 2, jumlah: 1, harga_saat_pesan: 20000, menu_items: { nama: 'Americano' } },
    ],
    ...o,
  }
}

test('baris PostgREST dipetakan ke semua field R-3', () => {
  assert.deepEqual(kePesananAdmin(baris()), {
    id: '00000000-0000-4000-8000-000000000001',
    nomorPesanan: 'A-001',
    jamSlot: '08:30',
    nama: 'Budi',
    nomorWa: '6281234567890',
    totalHarga: 70000,
    status: 'baru',
    dibuatPada: '2026-12-18T00:05:00.123456+00:00',
    items: [
      { nama: 'Kopi Susu', jumlah: 2, harga: 25000 },
      { nama: 'Americano', jumlah: 1, harga: 20000 },
    ],
  })
})

test('bentuk rusak ditolak', () => {
  const rusak = [
    { status: 'dibatalkan' },
    { status: null },
    { jam_slot: '11:00:00' },
    { jam_slot: '08:10:00' },
    { jam_slot: null },
    { total_harga: -1 },
    { total_harga: '70000' },
    { nama_pelanggan: null },
    { dibuat_pada: 'kemarin' },
    { order_items: null },
    { order_items: [{ jumlah: 0, harga_saat_pesan: 1, menu_items: { nama: 'X' } }] },
    { order_items: [{ jumlah: 1, harga_saat_pesan: 1, menu_items: null }] },
    { id: 5 },
  ]
  for (const o of rusak) assert.equal(kePesananAdmin(baris(o)), null, JSON.stringify(o))
  assert.equal(kePesananAdmin(null), null)
  assert.equal(kePesananAdmin([]), null)
})

test('satu baris rusak membuat seluruh daftar dianggap error (tidak ada pesanan hilang diam-diam)', () => {
  assert.equal(keDaftarPesanan([baris(), baris({ status: 'aneh' })]), null)
  assert.equal(keDaftarPesanan(null), null)
  assert.deepEqual(keDaftarPesanan([]), [])
})

const p = (id: string, jamSlot: string, dibuatPada: string, status: PesananAdmin['status'] = 'baru'): PesananAdmin => ({
  id, nomorPesanan: id, jamSlot, nama: id, nomorWa: '6281234567890', totalHarga: 0, status, dibuatPada, items: [],
})

test('urut jam ambil lalu waktu dibuat; dua pesanan di slot sama urut waktu dibuat', () => {
  const masuk = [
    p('c', '09:00', '2026-12-18T00:01:00Z'),
    p('b', '08:30', '2026-12-18T00:09:00Z'),
    p('a', '08:30', '2026-12-18T00:02:00Z'),
    p('d', '07:00', '2026-12-18T00:30:00Z'),
  ]
  const salinan = structuredClone(masuk)
  assert.deepEqual(urutkanPesanan(masuk).map((x) => x.id), ['d', 'a', 'b', 'c'])
  assert.deepEqual(masuk, salinan, 'input tidak dimutasi')
})

test('waktu dibuat dibandingkan sampai mikrodetik, seri diputus id', () => {
  const masuk = [
    p('y', '08:30', '2026-12-18T00:02:00.123457+00:00'),
    p('x', '08:30', '2026-12-18T00:02:00.123456+00:00'),
    p('w', '08:30', '2026-12-18T00:02:00.123457+00:00'),
  ]
  assert.deepEqual(urutkanPesanan(masuk).map((x) => x.id), ['x', 'w', 'y'])
  assert.equal(keMikrodetik('2026-12-18T00:02:00.5+00:00') - keMikrodetik('2026-12-18T00:02:00+00:00'), 500_000)
  assert.equal(keMikrodetik('2026-12-18T00:02:00.000001+00:00') - keMikrodetik('2026-12-18T00:02:00+00:00'), 1)
})

test('keDaftarPesanan mengurutkan ulang walaupun data datang acak', () => {
  const d = keDaftarPesanan([
    baris({ id: 'b', jam_slot: '09:00:00' }),
    baris({ id: 'a', jam_slot: '07:15:00' }),
  ])
  assert.deepEqual(d?.map((x) => x.id), ['a', 'b'])
})

test('kelompok per slot dan hitung per status', () => {
  const d = urutkanPesanan([
    p('a', '08:30', '2026-12-18T00:02:00Z', 'disiapkan'),
    p('b', '08:30', '2026-12-18T00:03:00Z'),
    p('c', '10:45', '2026-12-18T00:01:00Z', 'selesai'),
  ])
  assert.deepEqual(
    kelompokkanPerSlot(d).map((k) => [k.jamSlot, k.pesanan.map((x) => x.id)]),
    [['08:30', ['a', 'b']], ['10:45', ['c']]]
  )
  assert.deepEqual(kelompokkanPerSlot([]), [])
  assert.deepEqual(hitungPerStatus(d), { baru: 1, disiapkan: 1, selesai: 1 })
  assert.deepEqual(LABEL_STATUS, { baru: 'Baru', disiapkan: 'Disiapkan', selesai: 'Selesai' })
})

test('format nomor WhatsApp untuk tampilan', () => {
  assert.equal(formatNomorWa('6281234567890'), '+62 812-3456-7890')
  assert.equal(formatNomorWa('628123456789'), '+62 812-3456-789')
  assert.equal(formatNomorWa('62812345678'), '+62 812-3456-78')
  assert.equal(formatNomorWa('62812345678901'), '+62 812-3456-78901')
  assert.equal(formatNomorWa('081234567890'), '081234567890')
})

test('link wa.me dari nomor 628, 08, dan +628 menuju nomor yang sama', () => {
  const benar = 'https://wa.me/6281234567890'
  for (const n of [
    '6281234567890',
    '081234567890',
    '+6281234567890',
    '+62 812-3456-7890',
    '0812.3456.7890',
    '(0812) 3456 7890',
  ]) {
    assert.equal(linkWa(n), benar, n)
  }
  // Batas panjang sama dengan constraint DB: 628 + 8..11 digit.
  assert.equal(linkWa('62812345678'), 'https://wa.me/62812345678')
  assert.equal(linkWa('0812345678901'), 'https://wa.me/62812345678901')
})

test('link wa.me tidak dibuat untuk nomor tidak valid', () => {
  for (const n of [
    '',
    '6281234567',
    '0812345678901234',
    '0712345678',
    '6221234567890',
    'abc',
    'javascript:alert(1)',
    'https://evil.example/6281234567890',
    '6281234567890?text=halo',
  ]) {
    assert.equal(linkWa(n), null, n)
  }
})
