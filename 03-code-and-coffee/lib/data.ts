// Semua akses data lewat file ini. Saat pindah ke Supabase, cukup ganti
// isi fungsi-fungsi di bawah; halaman tidak perlu diubah.
import { articles, categories } from "./dummy-data";
import type { Article, Category } from "./types";

function byNewest(a: Article, b: Article) {
  return (b.published_at ?? "").localeCompare(a.published_at ?? "");
}

export async function getPublishedArticles(): Promise<Article[]> {
  return articles.filter((a) => a.published).sort(byNewest);
}

export async function getArticleBySlug(slug: string): Promise<Article | null> {
  return articles.find((a) => a.slug === slug && a.published) ?? null;
}

export async function getCategories(): Promise<Category[]> {
  return categories;
}

export async function getCategoryBySlug(
  slug: string,
): Promise<Category | null> {
  return categories.find((c) => c.slug === slug) ?? null;
}

export async function getArticlesByCategory(
  categoryName: string,
): Promise<Article[]> {
  const all = await getPublishedArticles();
  return all.filter((a) => a.category === categoryName);
}

/**
 * Artikel terkait: dari kategori yang sama dulu. Kalau kurang dari `limit`,
 * sisanya diisi artikel terbaru dari kategori lain.
 */
export async function getRelatedArticles(
  article: Article,
  limit = 3,
): Promise<Article[]> {
  const others = (await getPublishedArticles()).filter(
    (a) => a.id !== article.id,
  );
  const sameCategory = others.filter((a) => a.category === article.category);
  const rest = others.filter((a) => a.category !== article.category);
  return [...sameCategory, ...rest].slice(0, limit);
}

/** Cari di judul dan ringkasan (tidak peka huruf besar/kecil). */
export async function searchArticles(query: string): Promise<Article[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const all = await getPublishedArticles();
  return all.filter(
    (a) =>
      a.title.toLowerCase().includes(q) ||
      (a.excerpt ?? "").toLowerCase().includes(q),
  );
}
