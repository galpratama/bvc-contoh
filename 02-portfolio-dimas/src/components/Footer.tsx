import { cacheLife } from "next/cache";
import { getActiveSocials, navLinks, profile } from "@/content";
import { BackToTop } from "./BackToTop";
import { Logo, SocialLinks } from "./ui";

// cacheComponents aktif: tahun dibaca lewat cache supaya halaman tetap bisa di-prerender.
// Tahun diambil saat build dan dibuat ulang otomatis sesuai cacheLife("max") (revalidate 30 hari),
// jadi tahun berganti sendiri tanpa edit kode; paling lambat ikut berganti saat deploy berikutnya.
async function getCurrentYear() {
  "use cache";
  cacheLife("max");
  return new Date().getFullYear();
}

export async function Footer() {
  const year = await getCurrentYear();

  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-muted">{profile.tagline}.</p>
        </div>

        <nav aria-label="Quick links">
          <h2 className="text-sm font-semibold">Quick Links</h2>
          <ul className="mt-4 space-y-2 text-sm text-muted">
            {navLinks.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="link-underline hover:text-accent">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* Email selalu ada, jadi kolom ini tidak pernah kosong walau belum ada ikon sosial. */}
        <div>
          <h2 className="text-sm font-semibold">Connect</h2>
          <a
            href={`mailto:${profile.email}`}
            className="link-underline mt-4 inline-block text-sm text-muted hover:text-accent"
          >
            {profile.email}
          </a>
          <SocialLinks items={getActiveSocials()} size="sm" className="mt-4" />
        </div>
      </div>

      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted sm:px-6">
          © {year} {profile.name}
        </p>
      </div>

      <BackToTop />
    </footer>
  );
}
