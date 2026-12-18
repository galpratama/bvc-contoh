// Uji konkuren item 4: kirim N pesanan paralel ke satu slot lewat REST API.
// Hasil yang benar: tepat 5 tersimpan, sisanya ditolak `slot_penuh`.
//
// Sejak item 16 create_order hanya bisa dipanggil service_role, jadi script
// ini memakai SUPABASE_SECRET_KEY (dari .env.local). Tiap request memakai
// nomor WA dan p_sumber berbeda supaya yang diuji hanya kuota slot, bukan
// batas anti-spam.
//
// Jalankan pada slot yang masih kosong (misalnya setelah `supabase db reset`):
//   node --env-file=.env.local scripts/uji-konkuren-slot.mjs [jam_slot] [jumlah]
//   contoh: node --env-file=.env.local scripts/uji-konkuren-slot.mjs 07:30 10

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY belum diset')
  process.exit(2)
}

const jamSlot = process.argv[2] ?? '07:30'
const jumlah = Number(process.argv[3] ?? 10)
const KUOTA = 5

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }

async function kirim(i) {
  const res = await fetch(`${url}/rest/v1/rpc/create_order`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      p_jam_slot: jamSlot,
      p_nama: `Uji Konkuren ${i}`,
      p_nomor_whatsapp: `0812990${String(i).padStart(5, '0')}`,
      // menu_item_id 1 = Kopi Susu (seed). Harga palsu sengaja dikirim.
      p_items: [{ menu_item_id: 1, jumlah: 1, harga: 1 }],
      p_sumber: `uji-konkuren-${i}`,
    }),
  })
  const body = await res.json()
  return { i, status: res.status, body }
}

const hasil = await Promise.all(Array.from({ length: jumlah }, (_, i) => kirim(i + 1)))

const sukses = hasil.filter((h) => h.status === 200)
const penuh = hasil.filter((h) => h.status !== 200 && h.body?.message === 'slot_penuh')
const lain = hasil.filter((h) => h.status !== 200 && h.body?.message !== 'slot_penuh')

for (const h of hasil) {
  const ringkas = h.status === 200
    ? `${h.body.nomor_pesanan} total=${h.body.total_harga}`
    : `${h.body?.message} (${h.body?.code})`
  console.log(`#${String(h.i).padStart(2)} HTTP ${h.status} ${ringkas}`)
}
console.log(`\nSlot ${jamSlot}: ${sukses.length} tersimpan, ${penuh.length} slot_penuh, ${lain.length} error lain`)

const harapan = Math.min(KUOTA, jumlah)
if (sukses.length !== harapan || lain.length > 0) {
  console.error(`GAGAL: diharapkan ${harapan} tersimpan dan sisanya slot_penuh`)
  process.exit(1)
}
console.log('LOLOS')
