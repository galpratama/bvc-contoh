import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { FormLogin } from './form-login'

export const metadata: Metadata = {
  title: 'Masuk — Ailene Coffee',
  robots: { index: false },
}

export default async function LoginPage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (data?.claims) redirect('/admin')

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-12">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Masuk</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Halaman pesanan Ailene Coffee.</p>
      </div>
      <FormLogin />
    </main>
  )
}
