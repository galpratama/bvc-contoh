"use client";

import { FiArrowUp } from "react-icons/fi";
import { useScrolledPast } from "./use-scrolled";

// Tombol mengambang di pojok kanan bawah, muncul setelah melewati hero.
export function BackToTop() {
  const visible = useScrolledPast(600);

  return (
    <button
      type="button"
      aria-label="Back to top"
      tabIndex={visible ? 0 : -1}
      // Mengikuti scroll-behavior di CSS: halus, kecuali pengunjung memilih reduced motion.
      onClick={() => window.scrollTo({ top: 0 })}
      className={`fixed right-4 bottom-4 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface/90 text-fg shadow-lg shadow-black/40 backdrop-blur transition duration-300 hover:scale-110 hover:border-accent active:scale-95 hover:text-accent sm:right-6 sm:bottom-6 ${
        visible ? "opacity-100" : "pointer-events-none translate-y-4 opacity-0"
      }`}
    >
      <FiArrowUp aria-hidden className="h-5 w-5" />
    </button>
  );
}
