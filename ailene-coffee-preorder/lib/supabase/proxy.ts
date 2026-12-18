import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Halaman yang wajib login. Halaman pemesanan pelanggan tetap publik (PRD bagian 4).
export function butuhLogin(pathname: string) {
  return pathname === '/admin' || pathname.startsWith('/admin/')
}

// Menyegarkan sesi Supabase di setiap request (dipanggil dari proxy.ts).
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
          // Header anti-cache supaya respons yang membawa cookie sesi
          // tidak di-cache CDN dan terkirim ke orang lain.
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          )
        },
      },
    }
  )

  // JANGAN taruh kode apa pun di antara createServerClient dan getClaims().
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims

  if (!user && butuhLogin(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    const redirect = NextResponse.redirect(url)
    // Salin cookie (misalnya sesi kedaluwarsa yang dibersihkan) dan header
    // cache dari supabaseResponse supaya tidak hilang di respons redirect.
    supabaseResponse.cookies.getAll().forEach((cookie) =>
      redirect.cookies.set(cookie)
    )
    for (const key of ['cache-control', 'expires', 'pragma']) {
      const value = supabaseResponse.headers.get(key)
      if (value) redirect.headers.set(key, value)
    }
    return redirect
  }

  // Kembalikan supabaseResponse apa adanya.
  return supabaseResponse
}
