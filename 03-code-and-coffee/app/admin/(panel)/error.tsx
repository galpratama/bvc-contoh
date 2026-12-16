"use client";

import { useEffect } from "react";

export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-white p-10 text-center"
    >
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">
        The data couldn&apos;t be loaded. Check your connection and try again.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-5 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-ink hover:bg-[#ff7f50]"
      >
        Try again
      </button>
    </div>
  );
}
