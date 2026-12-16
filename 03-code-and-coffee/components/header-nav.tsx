"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { HeaderSearch } from "./header-search";
import { SearchIcon } from "./icons";

const nav = [
  { href: "/", label: "Home" },
  { href: "/#categories", label: "Categories" },
  { href: "/about", label: "About" },
];

/**
 * Link navigasi + tombol search. Tombol search membuka kolom pencarian
 * realtime yang menutupi header (lihat HeaderSearch).
 * Dipakai di dalam kontainer header yang `relative` dan `flex-wrap`.
 */
export function HeaderNav() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    // Kembalikan fokus ke tombol search setelah pencarian ditutup
    if (!open && wasOpen.current) buttonRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  return (
    <>
      {/* Di HP link pindah ke baris kedua, di layar lebar sejajar logo */}
      <nav
        aria-label="Main"
        className="order-last -ml-2 flex w-full items-center gap-1 sm:order-none sm:ml-auto sm:w-auto"
      >
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-md px-2 py-1.5 text-sm font-medium text-muted transition-colors hover:text-ink sm:px-3"
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open search"
        aria-expanded={open}
        className="rounded-full p-2 text-muted transition-colors hover:bg-accent-soft hover:text-accent-ink"
      >
        <SearchIcon />
      </button>

      {open && <HeaderSearch onClose={close} />}
    </>
  );
}
