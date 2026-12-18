'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type LoginState = { error?: string; email?: string } | undefined

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    return { error: 'Email dan kata sandi wajib diisi.', email }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    const pesan =
      error.code === 'invalid_credentials'
        ? 'Email atau kata sandi salah.'
        : 'Gagal masuk. Coba lagi sebentar lagi.'
    return { error: pesan, email }
  }

  // redirect() melempar error, jadi dipanggil di luar blok penanganan error.
  redirect('/admin')
}
