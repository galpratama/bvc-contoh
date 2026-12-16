import { navLinks, profile } from "@/content";

export function Nav() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line/60 bg-bg/70 backdrop-blur-md">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <a href="#top" className="font-bold tracking-tight">
          {profile.name.split(" ")[0]}
          <span className="text-accent">.</span>
        </a>
        <ul className="flex items-center gap-4 text-sm text-muted sm:gap-8">
          {navLinks.map((link) => (
            <li key={link.href} className={link.href === "#contact" ? "" : "hidden sm:block"}>
              <a
                href={link.href}
                className={
                  link.href === "#contact"
                    ? "rounded-full border border-line px-4 py-2 text-fg transition-colors hover:border-accent hover:text-accent"
                    : "transition-colors hover:text-fg"
                }
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
