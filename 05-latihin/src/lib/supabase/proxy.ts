import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";

const HALAMAN_TERLINDUNG = ["/latihan", "/beli"];

/** Refresh sesi Supabase di setiap request dan lindungi halaman yang butuh login. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = publicEnv();

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers ?? {})) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Jangan taruh kode apa pun di antara createServerClient dan getClaims().
  const { data } = await supabase.auth.getClaims();
  const sudahLogin = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;

  if (!sudahLogin && HALAMAN_TERLINDUNG.some((p) => path === p || path.startsWith(`${p}/`))) {
    const tujuan = request.nextUrl.clone();
    tujuan.pathname = "/login";
    tujuan.search = `?next=${encodeURIComponent(path)}`;
    return salinCookie(response, NextResponse.redirect(tujuan));
  }

  if (sudahLogin && path === "/login") {
    const tujuan = request.nextUrl.clone();
    tujuan.pathname = "/latihan";
    tujuan.search = "";
    return salinCookie(response, NextResponse.redirect(tujuan));
  }

  return response;
}

function salinCookie(dari: NextResponse, ke: NextResponse) {
  for (const c of dari.cookies.getAll()) ke.cookies.set(c);
  const cc = dari.headers.get("cache-control");
  if (cc) ke.headers.set("cache-control", cc);
  return ke;
}
