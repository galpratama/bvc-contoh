import { Suspense } from "react";
import { ArticleCard, FeaturedArticle } from "@/components/article-card";
import { CategoryList } from "@/components/category-list";
import { AuthorAvatar } from "@/components/author-card";
import { HomeArticlesSkeleton } from "@/components/skeletons";
import { getCategories, getPublishedArticles } from "@/lib/data";
import { site } from "@/lib/site";

export default function HomePage() {
  return (
    <>
      {/* HERO: tanpa data, langsung tampil */}
      <section className="relative overflow-hidden border-b border-line bg-linear-to-br from-accent-soft via-paper to-[#fdf3e7]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -right-24 h-96 w-96 rounded-full bg-accent/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -left-24 h-80 w-80 rounded-full bg-[#ffc078]/25 blur-3xl"
        />
        <div className="relative mx-auto max-w-6xl px-5 py-20 sm:py-28">
          <h1 className="max-w-4xl text-4xl font-bold leading-[1.1] tracking-tight sm:text-6xl">
            Thoughts on code, tech, and everything{" "}
            <span className="relative whitespace-nowrap">
              <span className="relative z-[1]">in between</span>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-1 h-3 rounded-sm bg-accent/35 sm:bottom-2 sm:h-4"
              />
            </span>
          </h1>
          <p className="mt-8 flex items-center gap-3 text-lg text-muted">
            <AuthorAvatar size="h-10 w-10 text-base" />
            <span>
              by <span className="font-semibold text-ink">{site.author.name}</span>
              <span aria-hidden="true"> · </span>
              {site.author.role}
            </span>
          </p>
        </div>
      </section>

      {/* Artikel & kategori dari Supabase, skeleton selama dimuat */}
      <Suspense fallback={<HomeArticlesSkeleton />}>
        <HomeArticles />
      </Suspense>
    </>
  );
}

async function HomeArticles() {
  const [articles, categories] = await Promise.all([
    getPublishedArticles(),
    getCategories(),
  ]);
  // Artikel terbit paling baru jadi unggulan, sisanya di grid.
  const [featured, ...recent] = articles;

  return (
    <div className="mx-auto max-w-6xl px-5">
      {featured ? (
        <section aria-label="Featured article" className="mt-12 sm:mt-16">
          <FeaturedArticle article={featured} />
        </section>
      ) : (
        <p className="mt-12 rounded-xl border border-dashed border-line p-10 text-center font-serif text-lg text-muted sm:mt-16">
          No articles published yet. The coffee is still brewing.
        </p>
      )}

      {recent.length > 0 && (
        <section className="mt-16" aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="text-2xl font-bold tracking-tight">
            Recent articles
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        </section>
      )}

      {categories.length > 0 && (
        <section
          id="categories"
          className="mt-16 scroll-mt-28"
          aria-labelledby="categories-heading"
        >
          <h2
            id="categories-heading"
            className="text-2xl font-bold tracking-tight"
          >
            Categories
          </h2>
          <div className="mt-6">
            <CategoryList categories={categories} articles={articles} />
          </div>
        </section>
      )}
    </div>
  );
}
