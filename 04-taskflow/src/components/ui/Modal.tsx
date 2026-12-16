"use client";

import { useEffect, useId, useRef } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "sm" | "md";
  children: React.ReactNode;
};

/** Modal berbasis <dialog> native: fokus terjebak di dalam, Esc menutup. */
export function Modal({ open, onClose, title, description, size = "md", children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Escape: tutup lewat state React.
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        // Browser kadang menutup dialog langsung (misal Esc beruntun) tanpa event cancel.
        if (open) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose(); // klik di luar panel
      }}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white p-0 shadow-xl ${
        size === "sm" ? "max-w-sm" : "max-w-lg"
      }`}
    >
      {open && (
        <div className="p-6">
          <h2 id={titleId} className="text-lg font-semibold text-slate-900">
            {title}
          </h2>
          {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          <div className="mt-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
