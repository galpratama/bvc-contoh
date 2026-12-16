import Link from "next/link";
import type { Article } from "@/lib/types";
import { categorySlug, formatDate, readingTime } from "@/lib/format";

export function CategoryBadge({
  name,
  solid = false,
}: {
  name: string | null;
  /** Versi oranye solid, untuk dipakai di atas gambar/latar gelap */
  solid?: boolean;
}) {
  if (!name) return null;
  const colors = solid
    ? "bg-accent text-ink hover:bg-white"
    : "bg-accent-soft text-accent-ink hover:bg-accent hover:text-ink";
  return (
    <Link
      href={`/category/${categorySlug(name)}`}
      className={`relative z-[1] inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide uppercase transition-colors ${colors}`}
    >
      {name}
    </Link>
  );
}

export function ArticleMeta({
  article,
  className = "text-muted",
}: {
  article: Article;
  className?: string;
}) {
  return (
    <p className={`text-sm ${className}`}>
      <time dateTime={article.published_at ?? undefined}>
        {formatDate(article.published_at)}
      </time>
      <span aria-hidden="true"> · </span>
      {readingTime(article.content)}
    </p>
  );
}
