import type { SupabaseClient } from '@supabase/supabase-js'

export type MenuItem = { id: number; nama: string; harga: number }

// Menu yang tampil ke pelanggan (PRD P-1).
// Filter `tersedia` ditulis eksplisit: policy RLS menu_items mengizinkan admin
// membaca semua menu, jadi kalau Rina membuka `/` sambil login, menu yang habis
// akan ikut tampil kalau hanya mengandalkan RLS.
export async function ambilMenuTersedia(
  supabase: SupabaseClient
): Promise<{ menu: MenuItem[]; error: null } | { menu: null; error: string }> {
  const { data, error } = await supabase
    .from('menu_items')
    .select('id, nama, harga')
    .eq('tersedia', true)
    .order('urutan_tampil', { ascending: true })
    .order('id', { ascending: true })

  if (error) return { menu: null, error: error.message }
  return { menu: data as MenuItem[], error: null }
}
