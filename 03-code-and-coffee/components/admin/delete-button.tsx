"use client";

import { useRef, useState, useTransition } from "react";
import { deleteArticle } from "@/app/admin/actions";
import { buttonDanger, buttonSecondary } from "./ui";

/** Tombol Delete dengan dialog konfirmasi sebelum menghapus. */
export function DeleteButton({ id, title }: { id: string; title: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirmDelete() {
    setError(null);
    startTransition(async () => {
      // Kalau berhasil, action melakukan redirect; yang kembali hanya error
      const result = await deleteArticle(id);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          dialogRef.current?.showModal();
        }}
        className="rounded-md px-2 py-1 text-sm font-medium text-red-700 hover:bg-red-50"
      >
        Delete
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`delete-title-${id}`}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-white p-6 text-left shadow-xl backdrop:bg-ink/40 backdrop:backdrop-blur-sm"
      >
        <h2 id={`delete-title-${id}`} className="text-lg font-bold">
          Delete this article?
        </h2>
        <p className="mt-2 text-sm text-muted">
          &ldquo;<span className="font-medium text-ink">{title}</span>&rdquo;
          will be permanently deleted. This can&apos;t be undone.
        </p>
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            disabled={pending}
            className={buttonSecondary}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={pending}
            className={buttonDanger}
          >
            {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      </dialog>
    </>
  );
}
