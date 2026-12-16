"use client";

import { useEffect, useState } from "react";

import { input } from "@/components/ui/button";

const DEBOUNCE_MS = 300;

type Props = {
  value: string;
  onSearch: (q: string) => void;
};

/** Kolom pencarian judul. onSearch dipanggil 300ms setelah berhenti mengetik. */
export function SearchBar({ value, onSearch }: Props) {
  const [text, setText] = useState(value);

  // Ikuti perubahan dari luar (misal tombol "Reset filter").
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    setText(value);
  }

  // Kirim ke parent 300ms setelah berhenti mengetik, kalau berbeda dari filter aktif.
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onSearch(text), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, value, onSearch]);

  return (
    <div className="relative flex-1">
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        fill="currentColor"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
      >
        <path
          fillRule="evenodd"
          d="M9 3.5a5.5 5.5 0 1 0 3.47 9.77l3.13 3.13a.75.75 0 1 0 1.06-1.06l-3.13-3.13A5.5 5.5 0 0 0 9 3.5ZM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
          clipRule="evenodd"
        />
      </svg>
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Cari judul tugas…"
        aria-label="Cari judul tugas"
        maxLength={100}
        className={`${input} pl-9`}
      />
    </div>
  );
}
