import type { Metadata } from "next";
import Link from "next/link";
import { saveArticle } from "@/app/admin/actions";
import { ArticleForm } from "@/components/admin/article-form";
import { getCategories } from "@/lib/data";

export const metadata: Metadata = { title: "New Article" };

export default async function NewArticlePage() {
  const categories = await getCategories();

  return (
    <>
      <Link
        href="/admin/articles"
        className="text-sm text-muted hover:text-ink"
      >
        ← Articles
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">New Article</h1>
      <div className="mt-6">
        <ArticleForm
          action={saveArticle.bind(null, null)}
          categories={categories}
        />
      </div>
    </>
  );
}
