"use client";

import { useEffect, useState } from "react";

import { button, input } from "@/components/ui/button";

/** Form login: POST biasa ke /auth/login (route handler yang memasang cookie sesi). */
export function LoginForm({ error }: { error?: React.ReactNode }) {
  const [pending, setPending] = useState(false);

  // Kalau user kembali lewat tombol Back (bfcache), aktifkan lagi tombolnya.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => e.persisted && setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  return (
    <form action="/auth/login" method="post" onSubmit={() => setPending(true)} className="flex flex-col gap-4">
      {error}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm font-medium text-slate-700">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          autoFocus
          placeholder="nama@contoh.com"
          className={input}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-sm font-medium text-slate-700">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          className={input}
        />
      </div>

      <button type="submit" disabled={pending} className={`${button.primary} mt-2 w-full py-2.5`}>
        {pending ? "Memproses…" : "Masuk"}
      </button>
    </form>
  );
}
