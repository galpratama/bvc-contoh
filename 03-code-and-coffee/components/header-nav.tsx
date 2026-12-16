"use client";

import Form from "next/form";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CloseIcon, SearchIcon } from "./icons";

const nav = [
  { href: "/", label: "Home" },
  { href: "/#categories", label: "Categories" },
  { href: "/about", label: "About" },
];

const iconButton =
  "rounded-full p-2 text-muted transition-colors hover:bg-accent-soft hover:text-accent-ink";

/**
 * Link navigasi + tombol search. Tombol search membuka kolom input yang
 * menutupi header; submit membawa ke /search?q=...
 * Dipakai di dalam kontainer header yang `relative` dan `flex-wrap`.
 */
export function HeaderNav() {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else if (wasOpen.current) {
      // Kembalikan fokus ke tombol search setelah ditutup
      buttonRef.current?.focus();
    }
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
        className={iconButton}
      >
        <SearchIcon />
      </button>

      {open && (
        <Form
          action="/search"
          role="search"
          onSubmit={() => setOpen(false)}
          className="absolute inset-0 z-10 flex items-center gap-2 bg-paper px-5"
        >
          <label htmlFor="header-search" className="sr-only">
            Search articles
          </label>
          <div className="relative mx-auto w-full max-w-xl">
            <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted">
              <SearchIcon className="h-4 w-4" />
            </span>
            <input
              ref={inputRef}
              id="header-search"
              name="q"
              type="search"
              required
              placeholder="Search articles..."
              onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
              className="w-full rounded-full border border-line bg-card py-2.5 pr-4 pl-10 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close search"
            className={iconButton}
          >
            <CloseIcon />
          </button>
        </Form>
      )}
    </>
  );
}
