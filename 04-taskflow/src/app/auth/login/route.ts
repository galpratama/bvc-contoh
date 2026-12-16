import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

// POST /auth/login (form: email, password). Dipakai form /login dan curl.
// Sukses → 303 ke /tasks dengan cookie sesi. Gagal → 303 ke /login?error=...
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const email = form?.get("email");
  const password = form?.get("password");

  const redirectTo = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);

  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return redirectTo("/login?error=missing");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Pesan generik, tidak membocorkan apakah email terdaftar.
    return redirectTo("/login?error=invalid");
  }

  return redirectTo("/tasks?welcome=1");
}
