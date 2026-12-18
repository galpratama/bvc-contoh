import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";

/**
 * Client Supabase untuk Server Components, Server Functions, dan Route Handlers.
 * Memakai publishable key + sesi user dari cookie, jadi tunduk pada RLS.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, publishableKey } = publicEnv();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Dipanggil dari Server Component (tidak boleh set cookie).
          // Aman diabaikan: proxy.ts sudah me-refresh sesi.
        }
      },
    },
  });
}
