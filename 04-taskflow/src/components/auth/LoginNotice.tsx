"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { useToast } from "@/components/toast/ToastProvider";

const ERRORS: Record<string, string> = {
  missing: "Email dan password wajib diisi.",
  invalid: "Email atau password salah.",
};

/** Pesan error login (inline) dan toast setelah logout. */
export function LoginNotice() {
  const params = useSearchParams();
  const toast = useToast();
  const shown = useRef(false);

  const loggedOut = params.get("logout") === "1";
  const error = ERRORS[params.get("error") ?? ""];

  useEffect(() => {
    if (!loggedOut || shown.current) return;
    shown.current = true;
    toast.info("Kamu sudah keluar.");
    window.history.replaceState(null, "", "/login");
  }, [loggedOut, toast]);

  if (!error) return null;

  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
      {error}
    </p>
  );
}
