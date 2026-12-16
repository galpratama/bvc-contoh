import type { Metadata } from "next";
import { Suspense } from "react";
import { ArticleCard } from "@/components/article-card";
import { SearchIcon } from "@/components/icons";
import { ArticleGridSkeleton, LoadingLabel } from "@/components/skeletons";
import { searchArticles } from "@/lib/data";

export const metadata: Metadata = {
  title: "Search",
  description: "Search articles by title and summary.",
};

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-3xl px-5 pt-12 sm:pt-16">
      <h1 className="text-4xl font-bold tracking-tight">Search</h1>
      <p className="mt-2 text-muted">Search articles by title and summary.</p>
      {/* Hasil dari Supabase, skeleton selama dimuat */}
      <Suspense
        fallback={
          <>
            <SearchForm query="" />
            <div className="mt-10">
              <LoadingLabel text="Searching…" />
              <ArticleGridSkeleton count={2} className="" />
            </div>
          </>
        }
      >
        <SearchContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchContent({
  searchParams,
}: Pick<PageProps<"/search">, "searchParams">) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim() ?? "";
  const results = query ? await searchArticles(query) : [];

  return (
    <>
      <SearchForm query={query} />
      {query && (
        <section className="mt-10" aria-live="polite">
          <p className="text-sm text-muted">
            {results.length} {results.length === 1 ? "result" : "results"} for{" "}
            <span className="font-semibold text-ink">&ldquo;{query}&rdquo;</span>
          </p>
          {results.length > 0 ? (
            <div className="mt-6 grid gap-6">
              {results.map((article) => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          ) : (
            <p className="mt-6 rounded-xl border border-dashed border-line p-10 text-center font-serif text-lg text-muted">
              No articles found. Try another keyword.
            </p>
          )}
        </section>
      )}
    </>
  );
}

function SearchForm({ query }: { query: string }) {
  return (
    <form action="/search" role="search" className="mt-8 flex gap-2">
      <label htmlFor="q" className="sr-only">
        Search articles
      </label>
      <div className="relative flex-1">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
          <SearchIcon />
        </span>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="e.g. React, career, specs"
          className="w-full rounded-lg border border-line bg-card py-3 pr-4 pl-10 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
        />
      </div>
      <button
        type="submit"
        className="rounded-lg bg-accent px-5 font-semibold text-ink transition-colors hover:bg-[#ff7f50]"
      >
        Search
      </button>
    </form>
  );
}
