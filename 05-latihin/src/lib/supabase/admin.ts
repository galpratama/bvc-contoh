import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv, supabaseSecretKey } from "@/lib/env";

/**
 * Client Supabase dengan secret key (role service_role, bypass RLS).
 * HANYA dipakai di server, dan hanya setelah user diverifikasi lewat
 * createClient() dari "./server" (auth.getUser / getClaims).
 */
export function createAdminClient() {
  return createClient(publicEnv().url, supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
