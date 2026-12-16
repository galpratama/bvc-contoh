import type { ReactNode } from "react";
import { type ActiveSocial, profile } from "@/content";
import { Reveal } from "./Reveal";
import { socialIcons } from "./social-icons";

export function Logo() {
  return (
    <a href="#top" className="text-xl font-extrabold tracking-tight">
      {profile.name.split(" ")[0]}
      <span className="text-accent">.</span>
    </a>
  );
}

export function Section({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-4 py-24 sm:px-6 md:py-32">
      <Reveal>
        <p className="text-sm font-semibold tracking-widest text-accent uppercase">{eyebrow}</p>
        <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
      </Reveal>
      <div className="mt-12">{children}</div>
    </section>
  );
}

// Titik hijau berdenyut untuk status "available".
export function StatusDot() {
  return (
    <span className="relative flex h-2.5 w-2.5">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60 motion-reduce:hidden" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-400" />
    </span>
  );
}

// Link eksternal: buka di tab baru. Pemanggil wajib memastikan href asli (lihat hasValue).
export function ExternalLink({
  href,
  children,
  className,
  label,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} aria-label={label}>
      {children}
    </a>
  );
}

// Deretan ikon media sosial. Hanya menerima yang sudah punya URL asli (getActiveSocials());
// kalau kosong, tidak merender apa pun.
export function SocialLinks({
  items,
  size = "md",
  className = "",
}: {
  items: readonly ActiveSocial[];
  size?: "sm" | "md";
  className?: string;
}) {
  if (items.length === 0) return null;
  const box = size === "sm" ? "h-10 w-10" : "h-11 w-11";
  const icon = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <ul className={`flex flex-wrap items-center gap-3 ${className}`}>
      {items.map((s) => {
        const Icon = socialIcons[s.icon];
        return (
          <li key={s.name}>
            <ExternalLink
              href={s.href}
              label={s.name}
              className={`btn-pop flex ${box} items-center justify-center rounded-full border border-line text-muted hover:border-accent hover:text-accent`}
            >
              <Icon aria-hidden className={icon} />
            </ExternalLink>
          </li>
        );
      })}
    </ul>
  );
}
