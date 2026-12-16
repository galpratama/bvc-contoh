"use client";

import { useEffect, useRef, useState } from "react";
import { FiMenu, FiX } from "react-icons/fi";
import { navLinks } from "@/content";
import { Logo } from "./ui";
import { useScrolledPast } from "./use-scrolled";

const hireClass =
  "btn-pop rounded-full bg-accent px-5 py-2 text-sm font-semibold text-fg hover:bg-accent/90 hover:shadow-lg hover:shadow-accent/25";

export function Nav() {
  const scrolled = useScrolledPast(16);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  // Saat laci terbuka: kunci scroll halaman dan tutup dengan Escape.
  useEffect(() => {
    if (!open) return;
    const button = menuButton.current;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      button?.focus();
    };
  }, [open]);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ${
          scrolled || open ? "border-line/60 bg-bg/80 backdrop-blur-md" : "border-transparent bg-transparent"
        }`}
      >
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6" aria-label="Main">
          <Logo />

          {/* Desktop */}
          <div className="hidden items-center gap-8 md:flex">
            <ul className="flex items-center gap-8 text-sm text-muted">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="link-underline hover:text-fg">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
            <a href="#contact" className={hireClass}>
              Hire Me
            </a>
          </div>

          {/* HP: tombol hamburger */}
          <button
            ref={menuButton}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            className="relative z-50 -mr-2 flex h-10 w-10 items-center justify-center rounded-full text-fg transition-colors hover:bg-surface md:hidden"
          >
            {open ? <FiX className="h-5 w-5" /> : <FiMenu className="h-5 w-5" />}
          </button>
        </nav>
      </header>

      {/* HP: latar gelap + laci geser dari kanan. Sengaja di luar <header>: backdrop-blur
          di header membuat elemen fixed di dalamnya terkurung setinggi header. */}
      <div
        aria-hidden
        onClick={close}
        className={`fixed inset-0 z-40 h-dvh bg-black/60 transition-opacity duration-300 md:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        id="mobile-menu"
        inert={!open}
        className={`fixed top-0 right-0 z-40 flex h-dvh w-72 max-w-[85vw] flex-col border-l border-line bg-surface px-6 pt-24 pb-8 shadow-2xl transition-transform duration-300 ease-out motion-reduce:transition-none md:hidden ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <ul className="space-y-1">
          {navLinks.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                onClick={close}
                className="block rounded-xl px-3 py-3 text-lg font-medium text-fg/90 transition-colors hover:bg-accent-soft hover:text-accent"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <a href="#contact" onClick={close} className={`${hireClass} mt-8 py-3 text-center text-base`}>
          Hire Me
        </a>
      </div>
    </>
  );
}
