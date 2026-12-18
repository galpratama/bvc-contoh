// Uji item 5 (RLS) lewat REST API, sama seperti klien sungguhan.
// Memakai publishable key, kecuali satu panggilan create_order dengan
// SUPABASE_SECRET_KEY (sejak item 16 create_order hanya untuk service_role,
// yaitu Server Action). Kredensial admin dari env, tidak disimpan di repo:
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... node --env-file=.env.local scripts/uji-rls.mjs
//
// Akun admin harus sudah ada di auth.users dan terdaftar di public.admin_users
// (lihat komentar di migration 20261218170000_rls_policy.sql).
// Efek samping: membuat 1 pesanan di slot UJI_SLOT (default 10:45) lalu
// mengubah statusnya ke `disiapkan`.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const email = process.env.ADMIN_EMAIL
const password = process.env.ADMIN_PASSWORD
const slot = process.env.UJI_SLOT ?? '10:45'
if (!url || !key || !email || !password) {
  console.error('Perlu NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD')
  process.exit(2)
}

let gagal = 0
function cek(lolos, pesan, detail) {
  console.log(`${lolos ? 'ok    ' : 'GAGAL '} ${pesan}${detail ? `  (${detail})` : ''}`)
  if (!lolos) gagal++
}

async function req(path, { token = key, method = 'GET', body, prefer } = {}) {
  const headers = { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  if (prefer) headers.Prefer = prefer
  const res = await fetch(`${url}${path}`, { method, headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  let json
  try { json = text ? JSON.parse(text) : null } catch { json = text }
  return { status: res.status, json }
}

// --- Tanpa login (anon) -----------------------------------------------------
const menu = await req('/rest/v1/menu_items?select=id,nama,tersedia&order=urutan_tampil')
cek(menu.status === 200 && menu.json.length > 0 && menu.json.every((m) => m.tersedia),
  'anon: menu_items terbaca, hanya yang tersedia', `HTTP ${menu.status}, ${menu.json?.length} baris`)

const kopiSusu = menu.json?.find((m) => m.nama === 'Kopi Susu')
const bodyPesanan = {
  p_jam_slot: slot, p_nama: 'Uji RLS',
  p_nomor_whatsapp: `0812880${String(Date.now() % 100000).padStart(5, '0')}`,
  p_items: [{ menu_item_id: kopiSusu?.id, jumlah: 1 }],
}
const buatAnon = await req('/rest/v1/rpc/create_order', { method: 'POST', body: bodyPesanan })
cek(buatAnon.status >= 400 && buatAnon.json?.code === '42501', 'anon: create_order langsung ditolak (item 16)',
  `HTTP ${buatAnon.status} ${buatAnon.json?.code ?? ''}`)

// Pesanan untuk bagian admin dibuat lewat jalur Server Action (service_role).
const secret = process.env.SUPABASE_SECRET_KEY
const buatRes = await fetch(`${url}/rest/v1/rpc/create_order`, {
  method: 'POST',
  headers: { apikey: secret ?? '', 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...bodyPesanan, p_sumber: 'uji-rls' }),
})
const buat = { status: buatRes.status, json: await buatRes.json().catch(() => null) }
cek(buat.status === 200 && !!buat.json?.id, 'service_role: create_order berhasil',
  `HTTP ${buat.status} ${buat.json?.nomor_pesanan ?? buat.json?.message}`)
const orderId = buat.json?.id

const selAnon = await req('/rest/v1/orders?select=*')
cek(selAnon.status === 200 && Array.isArray(selAnon.json) && selAnon.json.length === 0,
  'anon: select orders = 0 baris', `HTTP ${selAnon.status}, ${JSON.stringify(selAnon.json).slice(0, 60)}`)

const selItemAnon = await req('/rest/v1/order_items?select=*')
cek(selItemAnon.status === 200 && selItemAnon.json?.length === 0, 'anon: select order_items = 0 baris',
  `HTTP ${selItemAnon.status}`)

const updAnon = await req(`/rest/v1/orders?id=eq.${orderId}`, {
  method: 'PATCH', body: { status: 'selesai' }, prefer: 'return=representation' })
cek(updAnon.status >= 400, 'anon: update orders gagal', `HTTP ${updAnon.status} ${updAnon.json?.code ?? ''}`)

const delAnon = await req(`/rest/v1/orders?id=eq.${orderId}`, { method: 'DELETE', prefer: 'return=representation' })
cek(delAnon.status >= 400, 'anon: delete orders gagal', `HTTP ${delAnon.status} ${delAnon.json?.code ?? ''}`)

const insAnon = await req('/rest/v1/orders', { method: 'POST', body: {
  nomor_pesanan: 'X-999', jam_slot: slot, nama_pelanggan: 'Palsu', nomor_whatsapp: '081234567890', total_harga: 0 } })
cek(insAnon.status >= 400, 'anon: insert langsung ke orders gagal', `HTTP ${insAnon.status} ${insAnon.json?.code ?? ''}`)

const adminAnon = await req('/rest/v1/admin_users?select=*')
cek(adminAnon.status >= 400, 'anon: admin_users tertutup', `HTTP ${adminAnon.status} ${adminAnon.json?.code ?? ''}`)

// --- Login sebagai Rina -----------------------------------------------------
const login = await fetch(`${url}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: key, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
})
const sesi = await login.json()
cek(login.status === 200 && !!sesi.access_token, 'login admin berhasil', `HTTP ${login.status}`)
const token = sesi.access_token

const selAdmin = await req('/rest/v1/orders?select=id,nomor_pesanan,status,order_items(jumlah,menu_items(nama))', { token })
const milikUji = selAdmin.json?.find?.((o) => o.id === orderId)
cek(selAdmin.status === 200 && selAdmin.json.length > 0 && !!milikUji,
  'admin: select orders mengembalikan data', `HTTP ${selAdmin.status}, ${selAdmin.json?.length} baris`)
cek(milikUji?.order_items?.[0]?.menu_items?.nama === 'Kopi Susu', 'admin: order_items + nama menu terbaca')

const updAdmin = await req(`/rest/v1/orders?id=eq.${orderId}`, {
  token, method: 'PATCH', body: { status: 'disiapkan' }, prefer: 'return=representation' })
cek(updAdmin.status === 200 && updAdmin.json?.[0]?.status === 'disiapkan', 'admin: update status berhasil',
  `HTTP ${updAdmin.status}`)

const updHarga = await req(`/rest/v1/orders?id=eq.${orderId}`, {
  token, method: 'PATCH', body: { total_harga: 1 }, prefer: 'return=representation' })
cek(updHarga.status >= 400, 'admin: update total_harga ditolak', `HTTP ${updHarga.status} ${updHarga.json?.code ?? ''}`)

const delAdmin = await req(`/rest/v1/orders?id=eq.${orderId}`, { token, method: 'DELETE' })
cek(delAdmin.status >= 400, 'admin: delete orders ditolak', `HTTP ${delAdmin.status} ${delAdmin.json?.code ?? ''}`)

console.log(gagal === 0 ? '\nLOLOS' : `\nGAGAL: ${gagal} cek`)
process.exit(gagal === 0 ? 0 : 1)
