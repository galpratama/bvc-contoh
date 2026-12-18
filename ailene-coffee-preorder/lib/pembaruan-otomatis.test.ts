import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  JEDA_POLLING_MS,
  LABEL_KONEKSI,
  buatPenunda,
  dariStatusChannel,
  filterTanggal,
  jedaPolling,
  perluRefreshSaatKoneksi,
  type StatusKoneksi,
} from './pembaruan-otomatis.ts'

test('dariStatusChannel memetakan status subscribe Supabase', () => {
  assert.equal(dariStatusChannel('SUBSCRIBED'), 'tersambung')
  assert.equal(dariStatusChannel('CHANNEL_ERROR'), 'terputus')
  assert.equal(dariStatusChannel('TIMED_OUT'), 'terputus')
  assert.equal(dariStatusChannel('CLOSED'), 'terputus')
  assert.equal(dariStatusChannel('JOINING'), 'menyambung')
})

test('refresh setiap kali (kembali) tersambung, termasuk yang pertama', () => {
  assert.equal(perluRefreshSaatKoneksi('menyambung', 'tersambung'), true)
  assert.equal(perluRefreshSaatKoneksi('terputus', 'tersambung'), true)
  assert.equal(perluRefreshSaatKoneksi('tersambung', 'tersambung'), false)
  assert.equal(perluRefreshSaatKoneksi('tersambung', 'terputus'), false)
  assert.equal(perluRefreshSaatKoneksi('menyambung', 'terputus'), false)
})

test('polling cadangan hanya saat Realtime tidak tersambung', () => {
  assert.equal(jedaPolling('tersambung'), null)
  assert.equal(jedaPolling('terputus'), JEDA_POLLING_MS)
  assert.equal(jedaPolling('menyambung'), JEDA_POLLING_MS)
  assert.ok(JEDA_POLLING_MS >= 10_000 && JEDA_POLLING_MS <= 60_000)
})

test('label koneksi tersedia untuk semua status', () => {
  for (const k of ['menyambung', 'tersambung', 'terputus'] as StatusKoneksi[]) assert.ok(LABEL_KONEKSI[k])
})

test('filterTanggal hanya menerima YYYY-MM-DD', () => {
  assert.equal(filterTanggal('2026-12-19'), 'tanggal_ambil=eq.2026-12-19')
  assert.equal(filterTanggal(''), null)
  assert.equal(filterTanggal('2026-12-19,status=eq.baru'), null)
  assert.equal(filterTanggal('19-12-2026'), null)
})

test('buatPenunda: event beruntun -> satu panggilan; segera() langsung', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let n = 0
  const p = buatPenunda(() => n++, 300)
  p.jalankan()
  p.jalankan()
  t.mock.timers.tick(200)
  p.jalankan()
  t.mock.timers.tick(299)
  assert.equal(n, 0)
  t.mock.timers.tick(1)
  assert.equal(n, 1)

  p.jalankan()
  p.segera()
  assert.equal(n, 2)
  t.mock.timers.tick(1000)
  assert.equal(n, 2, 'yang tertunda dibatalkan oleh segera()')

  p.jalankan()
  p.batal()
  t.mock.timers.tick(1000)
  assert.equal(n, 2)
})
