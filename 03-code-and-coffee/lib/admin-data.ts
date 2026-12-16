// Query untuk admin panel. Selalu dibatasi ke artikel milik user yang login
// (author_id = user.id); RLS di database juga menegakkan aturan yang sama.
import { requireAdmin } from "./auth";
import type { Article } from "./types";

/** Kolom untuk tabel admin (tanpa content agar ringan). */
const LIST_COLUMNS =
  "id, title, slug, category, published, published_at, created_at, updated_at, view_count";

export type AdminArticleRow = Pick<
  Article,
  | "id"
  | "title"
  | "slug"
  | "category"
  | "published"
  | "published_at"
  | "created_at"
  | "updated_at"
  | "view_count"
>;

function fail(what: string, error: { message: string }): never {
  throw new Error(`Gagal memuat ${what}: ${error.message}`);
}

/** Semua artikel milik admin (published + draft), terbaru dulu. */
export async function getMyArticles(): Promise<AdminArticleRow[]> {
  const { user, supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("articles")
    .select(LIST_COLUMNS)
    .eq("author_id", user.id)
    .order("created_at", { ascending: false });
  if (error) fail("artikel", error);
  return data;
}

export type DashboardStats = {
  total: number;
  published: number;
  drafts: number;
  views: number;
};

export function computeStats(rows: AdminArticleRow[]): DashboardStats {
  const published = rows.filter((a) => a.published).length;
  return {
    total: rows.length,
    published,
    drafts: rows.length - published,
    views: rows.reduce((sum, a) => sum + (a.view_count ?? 0), 0),
  };
}

/** Satu artikel milik admin untuk diedit; null kalau tidak ada / bukan miliknya. */
export async function getMyArticle(id: string): Promise<Article | null> {
  const { user, supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("articles")
    .select("*")
    .eq("id", id)
    .eq("author_id", user.id)
    .maybeSingle();
  // id yang bukan UUID valid membuat Postgres error 22P02: anggap tidak ada
  if (error?.code === "22P02") return null;
  if (error) fail("artikel", error);
  return data;
}
