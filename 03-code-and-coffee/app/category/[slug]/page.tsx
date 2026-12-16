import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCard } from "@/components/article-card";
import {
  getArticlesByCategory,
  getCategories,
  getCategoryBySlug,
} from "@/lib/data";

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category not found" };
  return {
    title: category.name,
    description: category.description ?? undefined,
  };
}

export default async function CategoryPage({
  params,
}: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  const articles = await getArticlesByCategory(category.name);

  return (
    <div className="mx-auto max-w-5xl px-5">
      <header className="border-b border-line py-12 sm:py-16">
        <p className="text-sm font-semibold tracking-widest text-accent-ink uppercase">
          Category
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">
          {category.name}
        </h1>
        {category.description && (
          <p className="mt-3 font-serif text-lg text-muted">
            {category.description}
          </p>
        )}
        <p className="mt-4 text-sm text-muted">
          {articles.length} {articles.length === 1 ? "article" : "articles"}
        </p>
      </header>

      {articles.length > 0 ? (
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {articles.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      ) : (
        <div className="mt-10 rounded-xl border border-dashed border-line p-10 text-center">
          <p className="font-serif text-lg text-muted">
            No articles in this category yet. Fresh coffee is brewing.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block text-sm font-semibold text-accent-ink hover:underline"
          >
            Browse all articles →
          </Link>
        </div>
      )}
    </div>
  );
}
