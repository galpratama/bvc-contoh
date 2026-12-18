import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  LABEL_TOMBOL,
  PESAN_STATUS,
  dariFormDataStatus,
  statusBerikutnya,
  tafsirHasilUpdate,
  type PermintaanStatus,
} from './status-pesanan.ts'

const ID = '0f6b1c2a-3d4e-4f50-8a1b-2c3d4e5f6a7b'

function form(isi: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(isi)) f.append(k, v)
  return f
}

test('statusBerikutnya: baru -> disiapkan -> selesai -> null', () => {
  assert.equal(statusBerikutnya('baru'), 'disiapkan')
  assert.equal(statusBerikutnya('disiapkan'), 'selesai')
  assert.equal(statusBerikutnya('selesai'), null)
})

test('LABEL_TOMBOL hanya untuk status yang masih bisa maju', () => {
  assert.deepEqual(Object.keys(LABEL_TOMBOL).sort(), ['baru', 'disiapkan'])
})

test('dariFormDataStatus: tujuan dihitung server, bukan dari klien', () => {
  assert.deepEqual(dariFormDataStatus(form({ id: ID, dari: 'baru' })), { id: ID, dari: 'baru', ke: 'disiapkan' })
  assert.deepEqual(dariFormDataStatus(form({ id: ID, dari: 'disiapkan' })), { id: ID, dari: 'disiapkan', ke: 'selesai' })
  // Field `ke` palsu diabaikan.
  assert.deepEqual(dariFormDataStatus(form({ id: ID, dari: 'baru', ke: 'selesai', status: 'selesai' })), {
    id: ID,
    dari: 'baru',
    ke: 'disiapkan',
  })
  // id huruf besar dinormalisasi.
  assert.equal(dariFormDataStatus(form({ id: ID.toUpperCase(), dari: 'baru' }))?.id, ID)
})

test('dariFormDataStatus: bentuk tidak sah ditolak', () => {
  const buruk: unknown[] = [
    undefined,
    null,
    { id: ID, dari: 'baru' }, // bukan FormData
    form({ dari: 'baru' }),
    form({ id: ID }),
    form({ id: 'bukan-uuid', dari: 'baru' }),
    form({ id: `${ID}x`, dari: 'baru' }),
    form({ id: `'; drop table orders; --`, dari: 'baru' }),
    form({ id: ID, dari: 'selesai' }), // sudah di ujung
    form({ id: ID, dari: 'dibatalkan' }),
    form({ id: ID, dari: 'Baru' }),
    form({ id: ID, dari: '' }),
  ]
  for (const b of buruk) assert.equal(dariFormDataStatus(b), null, String(b))
  const berkas = new FormData()
  berkas.append('id', new Blob([ID]))
  berkas.append('dari', 'baru')
  assert.equal(dariFormDataStatus(berkas), null)
})

test('tafsirHasilUpdate', () => {
  const p: PermintaanStatus = { id: ID, dari: 'baru', ke: 'disiapkan' }
  assert.deepEqual(tafsirHasilUpdate(p, [{ id: ID, status: 'disiapkan' }], null), { ok: true, id: ID, status: 'disiapkan' })
  // 0 baris: sudah berubah / bukan admin.
  assert.deepEqual(tafsirHasilUpdate(p, [], null), { ok: false, id: ID, pesan: PESAN_STATUS.sudahBerubah })
  assert.deepEqual(tafsirHasilUpdate(p, null, null), { ok: false, id: ID, pesan: PESAN_STATUS.sudahBerubah })
  // Ditolak trigger.
  assert.deepEqual(tafsirHasilUpdate(p, null, { code: 'P0001', message: 'transisi_status_tidak_valid' }), {
    ok: false,
    id: ID,
    pesan: PESAN_STATUS.sudahBerubah,
  })
  // Error lain (RLS/grant, jaringan) dan hasil aneh.
  assert.equal(tafsirHasilUpdate(p, null, { code: '42501', message: 'permission denied' }).ok, false)
  assert.deepEqual(tafsirHasilUpdate(p, null, { code: '42501', message: 'x' }), { ok: false, id: ID, pesan: PESAN_STATUS.gagal })
  assert.deepEqual(tafsirHasilUpdate(p, [{ id: ID, status: 'selesai' }], null), { ok: false, id: ID, pesan: PESAN_STATUS.gagal })
  assert.deepEqual(
    tafsirHasilUpdate(p, [{ id: ID, status: 'disiapkan' }, { id: ID, status: 'disiapkan' }], null),
    { ok: false, id: ID, pesan: PESAN_STATUS.gagal }
  )
})
