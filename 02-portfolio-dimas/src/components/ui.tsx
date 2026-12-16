import type { ReactNode } from "react";
import { isPlaceholder } from "@/content";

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
      <p className="text-sm font-semibold tracking-widest text-accent uppercase">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
      <div className="mt-12">{children}</div>
    </section>
  );
}

// Menampilkan teks biasa, atau gaya placeholder mencolok kalau datanya belum diisi.
export function Text({ value, className }: { value: string; className?: string }) {
  if (isPlaceholder(value)) {
    return <span className={`placeholder ${className ?? ""}`}>{value}</span>;
  }
  return <span className={className}>{value}</span>;
}

// Link eksternal; kalau URL masih placeholder, dirender non-aktif.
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
  if (isPlaceholder(href)) {
    return (
      <span className={`${className ?? ""} cursor-not-allowed opacity-70`} title={href} aria-label={label}>
        {children}
        <span className="sr-only"> {href}</span>
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} aria-label={label}>
      {children}
    </a>
  );
}
