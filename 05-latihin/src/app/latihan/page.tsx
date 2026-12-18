import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/app/login/actions";

// Placeholder: alur interview (pilih posisi, tanya-jawab) dibuat di tahap route AI.
export default function LatihanPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Latihan</h1>
        <form action={logout}>
          <button type="submit" className="text-sm underline">
            Keluar
          </button>
        </form>
      </header>
      <Suspense fallback={<p className="opacity-60">Memuat akun…</p>}>
        <InfoAkun />
      </Suspense>
      <p className="opacity-70">Fitur latihan interview segera hadir.</p>
    </main>
  );
}

async function InfoAkun() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login?next=/latihan");

  return (
    <p>
      Masuk sebagai <strong>{String(claims.email ?? "")}</strong>.
    </p>
  );
}
