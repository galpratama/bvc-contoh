import type { Metadata } from "next";
import Link from "next/link";
import { ArticlesTable, EmptyArticles } from "@/components/admin/articles-table";
import { buttonPrimary } from "@/components/admin/ui";
import { getMyArticles } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Articles" };

const notices: Record<string, string> = {
  created: "Article created.",
  updated: "Article saved.",
  deleted: "Article deleted.",
};

export default async function ArticlesPage({
  searchParams,
}: PageProps<"/admin/articles">) {
  const { status } = await searchParams;
  const notice = typeof status === "string" ? notices[status] : undefined;
  const articles = await getMyArticles();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Articles</h1>
          <p className="mt-1 text-sm text-muted">
            {articles.length} {articles.length === 1 ? "article" : "articles"},
            including drafts.
          </p>
        </div>
        <Link href="/admin/articles/new" className={buttonPrimary}>
          <span aria-hidden="true">+</span> New Article
        </Link>
      </div>

      {notice && (
        <p
          role="status"
          className="mt-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800"
        >
          {notice}
        </p>
      )}

      <div className="mt-6">
        {articles.length > 0 ? (
          <ArticlesTable articles={articles} />
        ) : (
          <EmptyArticles />
        )}
      </div>
    </>
  );
}
