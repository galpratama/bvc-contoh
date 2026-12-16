import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCard } from "@/components/article-card";
import { CategoryBadge } from "@/components/article-meta";
import { AuthorByline, AuthorCard } from "@/components/author-card";
import { Markdown } from "@/components/markdown";
import { ShareButtons } from "@/components/share-buttons";
import {
  getArticleBySlug,
  getPublishedArticles,
  getRelatedArticles,
} from "@/lib/data";
import { formatShortDate, readingTime } from "@/lib/format";

export async function generateStaticParams() {
  const articles = await getPublishedArticles();
  return articles.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/article/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) return { title: "Article not found" };
  return {
    title: article.title,
    description: article.excerpt ?? undefined,
    openGraph: {
      type: "article",
      title: article.title,
      description: article.excerpt ?? undefined,
      publishedTime: article.published_at ?? undefined,
    },
  };
}

export default async function ArticlePage({
  params,
}: PageProps<"/article/[slug]">) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) notFound();

  const related = await getRelatedArticles(article);

  return (
    <>
      {/* Kolom baca maksimal 720px */}
      <article className="mx-auto max-w-[720px] px-5 pt-10 sm:px-6 sm:pt-16">
        <Link
          href="/"
          className="text-sm font-medium text-muted hover:text-ink"
        >
          ← All articles
        </Link>

        <header className="mt-10">
          <CategoryBadge name={article.category} />
          <h1 className="mt-5 text-4xl font-bold leading-[1.15] tracking-tight text-balance sm:text-5xl">
            {article.title}
          </h1>
          {article.excerpt && (
            <p className="mt-5 font-serif text-xl leading-relaxed text-muted">
              {article.excerpt}
            </p>
          )}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-y border-line py-5">
            <AuthorByline />
            <p className="text-sm text-muted">
              Published{" "}
              <time dateTime={article.published_at ?? undefined}>
                {formatShortDate(article.published_at)}
              </time>
              <span aria-hidden="true"> · </span>
              {readingTime(article.content)}
            </p>
          </div>
        </header>

        <div className="mt-10">
          <Markdown content={article.content} />
        </div>

        <footer className="mt-14 space-y-10">
          {article.tags && article.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {article.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full bg-[#f1ede6] px-3 py-1 text-sm text-muted"
                >
                  #{tag}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-3 border-t border-line pt-8 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-semibold">Share this article</p>
            <ShareButtons title={article.title} />
          </div>

          <AuthorCard />
        </footer>
      </article>

      {related.length > 0 && (
        <section
          className="mx-auto mt-20 max-w-6xl px-5"
          aria-labelledby="related-heading"
        >
          <h2 id="related-heading" className="text-2xl font-bold tracking-tight">
            Related articles
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
