import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { saveArticle } from "@/app/admin/actions";
import { ArticleForm } from "@/components/admin/article-form";
import { getMyArticle } from "@/lib/admin-data";
import { getCategories } from "@/lib/data";

export const metadata: Metadata = { title: "Edit Article" };

export default async function EditArticlePage({
  params,
}: PageProps<"/admin/articles/edit/[id]">) {
  const { id } = await params;
  const [article, categories] = await Promise.all([
    getMyArticle(id),
    getCategories(),
  ]);
  if (!article) notFound();

  return (
    <>
      <Link
        href="/admin/articles"
        className="text-sm text-muted hover:text-ink"
      >
        ← Articles
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Edit Article</h1>
        {article.published && (
          <Link
            href={`/article/${article.slug}`}
            target="_blank"
            className="text-sm font-semibold text-accent-ink hover:underline"
          >
            View on blog ↗
          </Link>
        )}
      </div>
      <div className="mt-6">
        <ArticleForm
          action={saveArticle.bind(null, article.id)}
          categories={categories}
          article={article}
        />
      </div>
    </>
  );
}
