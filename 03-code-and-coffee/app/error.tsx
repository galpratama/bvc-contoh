"use client"; // Error boundary wajib Client Component

import Link from "next/link";
import { useEffect } from "react";

/**
 * Ditampilkan kalau data gagal dimuat (mis. Supabase tidak bisa dihubungi).
 * Header dan footer tetap tampil karena berada di root layout.
 */
export default function Error({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Di production pesan asli disembunyikan Next.js; digest dipakai untuk
  // mencocokkan dengan log server.
  const digest =
    error instanceof Error && "digest" in error
      ? String((error as Error & { digest?: string }).digest ?? "")
      : "";

  return (
    <div role="alert" className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="text-sm font-semibold tracking-widest text-accent-ink uppercase">
        Something went wrong
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        We couldn&apos;t load this page
      </h1>
      <p className="mt-4 font-serif text-lg text-muted">
        The articles couldn&apos;t be fetched right now. Please check your
        connection and try again in a moment.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-lg bg-accent px-5 py-3 font-semibold text-ink transition-colors hover:bg-[#ff7f50]"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-lg border border-line bg-card px-5 py-3 font-semibold hover:border-accent"
        >
          Back to home
        </Link>
      </div>
      {digest && (
        <p className="mt-8 text-xs text-muted">Error reference: {digest}</p>
      )}
    </div>
  );
}
