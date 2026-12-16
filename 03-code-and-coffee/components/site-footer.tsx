import Link from "next/link";
import { site } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-ink">{site.name}</p>
          <p className="mt-1">{site.tagline}</p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <nav aria-label="Footer" className="flex gap-4">
            <Link href="/" className="hover:text-ink">
              Home
            </Link>
            <Link href="/about" className="hover:text-ink">
              About
            </Link>
            <Link href="/search" className="hover:text-ink">
              Search
            </Link>
          </nav>
          <p>Written by {site.author.name}, brewed with coffee.</p>
        </div>
      </div>
    </footer>
  );
}
