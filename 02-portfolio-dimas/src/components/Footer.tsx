import { cacheLife } from "next/cache";
import { FiArrowUp } from "react-icons/fi";
import { profile } from "@/content";

// cacheComponents aktif: tahun dibaca lewat cache supaya halaman tetap bisa di-prerender.
async function getCurrentYear() {
  "use cache";
  cacheLife("max");
  return new Date().getFullYear();
}

export async function Footer() {
  const year = await getCurrentYear();
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:px-6">
        <p>
          © {year} {profile.name}. All rights reserved.
        </p>
        <a
          href="#top"
          aria-label="Back to top"
          className="group inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 transition-colors hover:border-accent hover:text-accent"
        >
          <span className="hidden sm:inline">Back to top</span>
          <FiArrowUp aria-hidden className="transition-transform group-hover:-translate-y-0.5" />
        </a>
      </div>
    </footer>
  );
}
