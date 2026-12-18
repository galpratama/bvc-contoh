import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pilihanBerlaku, preorderTutup, statusSlotHariIni, tandaiDitolak, type SlotTampil } from './slot.ts'

// Jam palsu dalam WIB dengan offset eksplisit, tidak bergantung TZ proses.
const wib = (s: string) => new Date(`${s}+07:00`)
const status = (slots: SlotTampil[], jam: string) => slots.find((s) => s.jam === jam)

test('slot berisi 5 pesanan tampil penuh, 4 pesanan masih tersedia sisa 1', () => {
  const slots = statusSlotHariIni({ '09:00': 5, '09:15': 4 }, 5, wib('2026-12-18T08:05'))
  assert.deepEqual(status(slots, '09:00'), { jam: '09:00', status: 'penuh', sisa: 0 })
  assert.deepEqual(status(slots, '09:15'), { jam: '09:15', status: 'tersedia', sisa: 1 })
  assert.deepEqual(status(slots, '09:30'), { jam: '09:30', status: 'tersedia', sisa: 5 })
})

test('lebih dari kuota (data lama) tetap penuh dengan sisa 0', () => {
  const slots = statusSlotHariIni({ '09:00': 7 }, 5, wib('2026-12-18T07:00'))
  assert.deepEqual(status(slots, '09:00'), { jam: '09:00', status: 'penuh', sisa: 0 })
})

test('pukul 08.05 WIB: slot 08.15 ke bawah lewat, 08.30 tersedia', () => {
  const slots = statusSlotHariIni({}, 5, wib('2026-12-18T08:05'))
  assert.deepEqual(
    slots.filter((s) => s.status === 'lewat').map((s) => s.jam),
    ['07:00', '07:15', '07:30', '07:45', '08:00', '08:15']
  )
  assert.equal(status(slots, '08:30')?.status, 'tersedia')
  assert.equal(slots.length, 16)
})

test('jam palsu dalam UTC: 01.05 UTC = 08.05 WIB', () => {
  const slots = statusSlotHariIni({}, 5, new Date('2026-12-18T01:05:00Z'))
  assert.equal(status(slots, '08:15')?.status, 'lewat')
  assert.equal(status(slots, '08:30')?.status, 'tersedia')
})

test('slot yang sudah lewat dan penuh berlabel lewat', () => {
  const slots = statusSlotHariIni({ '07:30': 5 }, 5, wib('2026-12-18T08:05'))
  assert.equal(status(slots, '07:30')?.status, 'lewat')
})

test('pukul 10.31 WIB semua slot lewat: pre-order tutup', () => {
  const slots = statusSlotHariIni({}, 5, wib('2026-12-18T10:31'))
  assert.ok(slots.every((s) => s.status === 'lewat'))
  assert.equal(preorderTutup(slots), true)
  // 10.29: slot 10.45 masih terbuka.
  assert.equal(preorderTutup(statusSlotHariIni({}, 5, wib('2026-12-18T10:29'))), false)
})

test('malam hari (23.06 WIB) tutup, lewat tengah malam WIB buka lagi', () => {
  assert.equal(preorderTutup(statusSlotHariIni({}, 5, wib('2026-12-18T23:06'))), true)
  // 17.30 UTC = 00.30 WIB tanggal berikutnya: semua slot terbuka.
  const dini = statusSlotHariIni({}, 5, new Date('2026-12-18T17:30:00Z'))
  assert.ok(dini.every((s) => s.status === 'tersedia'))
})

test('semua slot yang belum lewat penuh: pre-order tutup', () => {
  const terisi: Record<string, number> = {}
  for (const jam of ['09:45', '10:00', '10:15', '10:30', '10:45']) terisi[jam] = 5
  const slots = statusSlotHariIni(terisi, 5, wib('2026-12-18T09:30'))
  assert.equal(preorderTutup(slots), true)
  delete terisi['10:45']
  assert.equal(preorderTutup(statusSlotHariIni(terisi, 5, wib('2026-12-18T09:30'))), false)
})

test('pilihanBerlaku: slot tersedia dipertahankan, slot penuh/lewat/tidak dikenal dibuang', () => {
  const slots = statusSlotHariIni({ '09:00': 5 }, 5, wib('2026-12-18T08:05'))
  assert.equal(pilihanBerlaku(slots, '08:30'), '08:30')
  assert.equal(pilihanBerlaku(slots, '09:00'), null)
  assert.equal(pilihanBerlaku(slots, '08:00'), null)
  assert.equal(pilihanBerlaku(slots, '11:00'), null)
  assert.equal(pilihanBerlaku(slots, null), null)
})

test('pilihan jadi tidak berlaku setelah data diperbarui (slot keburu penuh)', () => {
  const sebelum = statusSlotHariIni({ '08:30': 4 }, 5, wib('2026-12-18T08:05'))
  assert.equal(pilihanBerlaku(sebelum, '08:30'), '08:30')
  const sesudah = statusSlotHariIni({ '08:30': 5 }, 5, wib('2026-12-18T08:06'))
  assert.equal(pilihanBerlaku(sesudah, '08:30'), null)
})

test('tandaiDitolak: slot tersedia yang ditolak jadi penuh/lewat, slot lain utuh, input tidak dimutasi', () => {
  const slots = statusSlotHariIni({ '09:00': 4 }, 5, wib('2026-12-18T08:05'))
  const salinan = structuredClone(slots)
  const penuh = tandaiDitolak(slots, '09:00', 'penuh')
  assert.deepEqual(status(penuh, '09:00'), { jam: '09:00', status: 'penuh', sisa: 0 })
  assert.equal(pilihanBerlaku(penuh, '09:00'), null)
  assert.deepEqual(
    penuh.filter((s) => s.jam !== '09:00'),
    slots.filter((s) => s.jam !== '09:00')
  )
  assert.deepEqual(slots, salinan)

  const lewat = tandaiDitolak(slots, '08:30', 'lewat')
  assert.deepEqual(status(lewat, '08:30'), { jam: '08:30', status: 'lewat', sisa: 0 })
})

test('tandaiDitolak: slot yang sudah lewat tidak berubah jadi penuh, slot terakhir ditolak = tutup', () => {
  const slots = statusSlotHariIni({}, 5, wib('2026-12-18T10:20'))
  assert.deepEqual(status(tandaiDitolak(slots, '08:00', 'penuh'), '08:00'), status(slots, '08:00'))
  assert.equal(preorderTutup(slots), false)
  assert.equal(preorderTutup(tandaiDitolak(slots, '10:45', 'penuh')), true)
})
