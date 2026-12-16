import Link from "next/link";
import { site } from "@/lib/site";

/** Foto penulis, atau inisial kalau belum ada foto. */
export function AuthorAvatar({ size = "h-14 w-14 text-xl" }: { size?: string }) {
  if (site.author.avatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={site.author.avatar}
        alt=""
        className={`shrink-0 rounded-full object-cover ${size}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-accent font-bold text-ink ${size}`}
    >
      {site.author.name.charAt(0)}
    </span>
  );
}

/** Foto kecil + nama penulis, untuk header artikel. */
export function AuthorByline() {
  return (
    <Link href="/about" className="group flex items-center gap-3">
      <AuthorAvatar size="h-10 w-10 text-base" />
      <span className="flex flex-col leading-tight">
        <span className="font-semibold group-hover:text-accent-ink">
          {site.author.name}
        </span>
        <span className="text-sm text-muted">{site.author.role}</span>
      </span>
    </Link>
  );
}

export function AuthorCard() {
  return (
    <aside className="flex flex-col gap-5 rounded-2xl border border-line bg-card p-6 sm:flex-row sm:p-8">
      <AuthorAvatar size="h-20 w-20 text-3xl" />
      <div>
        <p className="text-xs font-semibold tracking-widest text-muted uppercase">
          Written by
        </p>
        <p className="mt-1 text-xl font-bold">
          {site.author.name}{" "}
          <span className="text-sm font-normal text-muted">
            · {site.author.role}
          </span>
        </p>
        <p className="mt-3 font-serif text-lg leading-relaxed text-muted">
          {site.author.bio}
        </p>
        <Link
          href="/about"
          className="mt-4 inline-block text-sm font-semibold text-accent-ink hover:underline"
        >
          More about {site.author.name} →
        </Link>
      </div>
    </aside>
  );
}
