// Semua akses data blog lewat file ini, membaca dari Supabase.
// Pembaca hanya melihat artikel published = true (juga dijaga RLS).
import { cache } from "react";
import { createClient } from "./supabase/server";
import type { Article, Category } from "./types";

/** Kolom yang dibaca untuk artikel (sesuai supabase/schema.sql). */
const ARTICLE_COLUMNS =
  "id, title, slug, excerpt, content, cover_image, category, tags, published, published_at, created_at, updated_at, author_id, view_count";

const CATEGORY_COLUMNS = "id, name, slug, description, created_at";

function fail(what: string, error: { message: string }): never {
  throw new Error(`Gagal memuat ${what}: ${error.message}`);
}

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Query dasar: hanya artikel terbit, terbaru dulu. Sengaja bukan async:
 * query builder Supabase langsung berjalan begitu di-await, jadi filter
 * tambahan harus dipasang sebelum await.
 */
function publishedQuery(supabase: Client) {
  return supabase
    .from("articles")
    .select(ARTICLE_COLUMNS)
    .eq("published", true)
    .order("published_at", { ascending: false, nullsFirst: false });
}

export const getPublishedArticles = cache(async (): Promise<Article[]> => {
  const supabase = await createClient();
  const { data, error } = await publishedQuery(supabase);
  if (error) fail("artikel", error);
  return data;
});

// cache() supaya generateMetadata dan halaman berbagi satu query per request
export const getArticleBySlug = cache(
  async (slug: string): Promise<Article | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("articles")
      .select(ARTICLE_COLUMNS)
      .eq("slug", slug)
      .eq("published", true)
      .maybeSingle();
    if (error) fail("artikel", error);
    return data;
  },
);

export const getCategories = cache(async (): Promise<Category[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select(CATEGORY_COLUMNS)
    .order("name");
  if (error) fail("kategori", error);
  return data;
});

export const getCategoryBySlug = cache(
  async (slug: string): Promise<Category | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .eq("slug", slug)
      .maybeSingle();
    if (error) fail("kategori", error);
    return data;
  },
);

/** Kolom articles.category menyimpan nama kategori, mis. "Tutorial". */
export async function getArticlesByCategory(
  categoryName: string,
): Promise<Article[]> {
  const supabase = await createClient();
  const { data, error } = await publishedQuery(supabase).eq(
    "category",
    categoryName,
  );
  if (error) fail("artikel kategori", error);
  return data;
}

/**
 * Artikel terkait: dari kategori yang sama dulu. Kalau kurang dari `limit`,
 * sisanya diisi artikel terbaru dari kategori lain.
 */
export async function getRelatedArticles(
  article: Article,
  limit = 3,
): Promise<Article[]> {
  const supabase = await createClient();

  let related: Article[] = [];
  if (article.category) {
    const { data, error } = await publishedQuery(supabase)
      .eq("category", article.category)
      .neq("id", article.id)
      .limit(limit);
    if (error) fail("artikel terkait", error);
    related = data;
  }
  if (related.length >= limit) return related;

  const excludeIds = [article.id, ...related.map((a) => a.id)];
  const others = await publishedQuery(supabase)
    .not("id", "in", `(${excludeIds.join(",")})`)
    .limit(limit - related.length);
  if (others.error) fail("artikel terkait", others.error);

  return [...related, ...others.data];
}

/**
 * Cari di judul dan ringkasan (tidak peka huruf besar/kecil).
 * Karakter yang punya arti khusus di filter PostgREST dibuang dulu.
 */
export async function searchArticles(
  query: string,
  limit?: number,
): Promise<Article[]> {
  const q = query
    .replace(/[%_*,()\\"'.:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  if (!q) return [];

  const supabase = await createClient();
  let request = publishedQuery(supabase).or(
    `title.ilike."%${q}%",excerpt.ilike."%${q}%"`,
  );
  if (limit) request = request.limit(limit);
  const { data, error } = await request;
  if (error) fail("hasil pencarian", error);
  return data;
}
