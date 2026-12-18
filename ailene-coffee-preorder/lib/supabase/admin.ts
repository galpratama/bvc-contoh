import 'server-only'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

// Client dengan secret key (role service_role, melewati RLS). Hanya untuk
// Server Action kirimPesanan: create_order tidak lagi bisa dipanggil anon
// (item 16), supaya batas anti-spam per IP tidak bisa dilewati lewat REST.
// Jangan dipakai untuk membaca data atas nama pengguna.
// SUPABASE_SECRET_KEY tanpa prefix NEXT_PUBLIC_, jadi tidak ikut ke browser.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SECRET_KEY belum diisi')
  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
