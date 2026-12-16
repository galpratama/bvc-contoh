import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { supabaseEnv } from "./env";

const LOGIN_PATH = "/admin/login";

/**
 * Dipanggil dari proxy.ts untuk setiap request /admin:
 * 1. Refresh session Supabase dan tulis cookie barunya ke response.
 * 2. Belum login -> /admin/login. Sudah login tapi buka /admin/login -> /admin.
 *
 * Ini lapisan pertama. Halaman dan Server Action admin tetap memeriksa
 * sendiri lewat requireAdmin() (lib/auth.ts), dan RLS tetap berlaku.
 */
export async function updateSession(request: NextRequest) {
  const { url, key } = supabaseEnv();
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        // Header anti-cache dari Supabase agar response ber-cookie tidak di-cache CDN
        Object.entries(headers ?? {}).forEach(([name, value]) =>
          supabaseResponse.headers.set(name, value),
        );
      },
    },
  });

  // Jangan taruh kode apa pun di antara createServerClient dan getClaims():
  // getClaims() yang me-refresh token kalau sudah kedaluwarsa.
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims);

  const { pathname } = request.nextUrl;
  const isLoginPage = pathname === LOGIN_PATH;

  if (!loggedIn && !isLoginPage) {
    return redirectKeepingCookies(request, supabaseResponse, LOGIN_PATH, pathname);
  }
  if (loggedIn && isLoginPage) {
    return redirectKeepingCookies(request, supabaseResponse, "/admin");
  }

  // Wajib mengembalikan supabaseResponse apa adanya (berisi cookie session).
  return supabaseResponse;
}

/** Redirect sambil membawa cookie session yang mungkin baru di-refresh. */
function redirectKeepingCookies(
  request: NextRequest,
  from: NextResponse,
  to: string,
  next?: string,
) {
  const target = request.nextUrl.clone();
  target.pathname = to;
  target.search = "";
  if (next && next !== "/admin") target.searchParams.set("next", next);

  const redirect = NextResponse.redirect(target);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
