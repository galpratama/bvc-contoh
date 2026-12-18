// Membuat akun Rina (admin) di Supabase. Pengganti langkah dashboard
// "Authentication > Users > Add user" di setup-guide bagian 3.
// Kredensial dari env, tidak disimpan di repo:
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... SUPABASE_SECRET_KEY=sb_secret_... \
//     node --env-file=.env.local scripts/buat-akun-admin.mjs
//
// Idempoten: kalau user sudah ada, kata sandi tidak diubah, hanya dipastikan
// terdaftar di admin_users.

import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY
const email = process.env.ADMIN_EMAIL
const password = process.env.ADMIN_PASSWORD

if (!url || !secret || !email || !password) {
  console.error('Isi NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, ADMIN_EMAIL, dan ADMIN_PASSWORD.')
  process.exit(1)
}

const supabase = createClient(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function cariUser(email) {
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const user = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
    if (user || data.users.length < 200) return user
  }
}

let user = await cariUser(email)
if (user) {
  console.log(`User ${email} sudah ada (${user.id}), kata sandi tidak diubah.`)
} else {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })
  if (error) {
    console.error('Gagal membuat user:', error.message)
    process.exit(1)
  }
  user = data.user
  console.log(`User ${email} dibuat (${user.id}).`)
}

const { error } = await supabase
  .from('admin_users')
  .upsert({ user_id: user.id }, { onConflict: 'user_id', ignoreDuplicates: true })
if (error) {
  console.error('Gagal mendaftarkan ke admin_users:', error.message)
  process.exit(1)
}
console.log(`${email} terdaftar di admin_users.`)
