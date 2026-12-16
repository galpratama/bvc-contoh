import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";

/**
 * Wajib login sebagai admin. Mengembalikan user (id dari klaim JWT) dan
 * Supabase client-nya; kalau belum login, redirect ke /admin/login.
 * Dipakai di setiap halaman dan Server Action admin, jangan hanya
 * mengandalkan proxy.ts.
 *
 * Memakai getClaims(): tanda tangan JWT diverifikasi, bukan sekadar dibaca
 * dari cookie seperti getSession() yang tidak aman dipakai di server.
 */
export const requireAdmin = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) redirect("/admin/login");

  return {
    user: { id: claims.sub, email: claims.email ?? "" },
    supabase,
  };
});
