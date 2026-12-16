import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/LoginForm";
import { LoginNotice } from "@/components/auth/LoginNotice";

export const metadata: Metadata = { title: "Masuk · TaskFlow" };

// Tidak ada pendaftaran publik: akun dibuat oleh admin.
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-gradient-to-b from-indigo-50 to-slate-50 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-indigo-600 text-lg font-semibold text-white shadow-sm">
            T
          </span>
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">Masuk ke TaskFlow</h1>
          <p className="mt-1 text-sm text-slate-500">Kelola tugas harianmu di satu tempat.</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <LoginForm
            error={
              <Suspense fallback={null}>
                <LoginNotice />
              </Suspense>
            }
          />
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          Belum punya akun? Hubungi admin untuk dibuatkan.
        </p>
      </div>
    </main>
  );
}
