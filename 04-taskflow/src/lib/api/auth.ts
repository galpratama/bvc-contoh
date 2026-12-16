import { createClient } from "@/lib/supabase/server";
import { unauthorized } from "./responses";

type AuthResult =
  | { ok: true; supabase: Awaited<ReturnType<typeof createClient>>; userId: string }
  | { ok: false; response: Response };

/**
 * Wajib dipanggil di awal setiap route handler /api/tasks.
 * getClaims() memverifikasi JWT dari cookie. Tanpa sesi valid → 401.
 */
export async function requireUser(): Promise<AuthResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || !userId) {
    return { ok: false, response: unauthorized() };
  }

  return { ok: true, supabase, userId };
}
