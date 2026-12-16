import Link from "next/link";
import type { Article } from "@/lib/types";
import { ArticleMeta, CategoryBadge } from "./article-meta";
import { ArticleCover } from "./article-cover";

/** Kartu artikel. Seluruh kartu bisa diklik lewat link judul yang diperluas. */
export function ArticleCard({ article }: { article: Article }) {
  return (
    <article className="group relative flex flex-col gap-3 rounded-xl border border-line bg-card p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-ink/10 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div>
        <CategoryBadge name={article.category} />
      </div>
      <h3 className="text-xl font-bold leading-snug tracking-tight">
        <Link
          href={`/article/${article.slug}`}
          className="after:absolute after:inset-0 after:rounded-xl group-hover:text-accent-ink"
        >
          {article.title}
        </Link>
      </h3>
      {article.excerpt && (
        <p className="font-serif leading-relaxed text-muted">
          {article.excerpt}
        </p>
      )}
      <div className="mt-auto pt-2">
        <ArticleMeta article={article} />
      </div>
    </article>
  );
}

/** Artikel unggulan: cover besar dengan overlay gradient, teks di atasnya. */
export function FeaturedArticle({ article }: { article: Article }) {
  return (
    <article className="group relative isolate flex min-h-[420px] overflow-hidden rounded-2xl bg-ink shadow-lg sm:min-h-[480px]">
      {/* Cover + overlay di lapisan bawah (-z-10), jadi link judul bisa
          menutupi seluruh kartu */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <ArticleCover article={article} />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-t from-black/85 via-black/45 to-black/5"
        />
      </div>
      <div className="mt-auto w-full p-6 text-white sm:p-10">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold tracking-widest text-white/80 uppercase">
            Featured
          </span>
          <CategoryBadge name={article.category} solid />
        </div>
        <h2 className="mt-4 max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
          <Link
            href={`/article/${article.slug}`}
            className="after:absolute after:inset-0 after:rounded-2xl"
          >
            {article.title}
          </Link>
        </h2>
        {article.excerpt && (
          <p className="mt-4 max-w-2xl font-serif text-lg leading-relaxed text-white/85">
            {article.excerpt}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <ArticleMeta article={article} className="text-white/80" />
          <span className="text-sm font-semibold text-white transition-transform group-hover:translate-x-1">
            Read article →
          </span>
        </div>
      </div>
    </article>
  );
}
