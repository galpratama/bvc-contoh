import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import type { Database } from "@/types/database";
import { getSupabaseEnv } from "./env";

/**
 * Supabase client untuk Server Component, Route Handler, dan Server Action.
 * Membawa sesi user dari cookie, jadi semua query tunduk pada RLS.
 * Buat baru di setiap request, jangan disimpan di variabel global.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, publishableKey } = getSupabaseEnv();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Dipanggil dari Server Component (cookie read-only).
          // Aman diabaikan karena proxy yang me-refresh sesi.
        }
      },
    },
  });
}
