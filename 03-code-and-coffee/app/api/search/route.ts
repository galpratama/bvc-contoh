import { searchArticles } from "@/lib/data";

/** Hasil ringkas untuk dropdown pencarian di header. */
export type SearchHit = {
  slug: string;
  title: string;
  excerpt: string | null;
  category: string | null;
};

const MAX_RESULTS = 6;

/**
 * GET /api/search?q=react
 * Cari di judul dan excerpt artikel yang sudah terbit (lihat searchArticles).
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";

  if (q.trim().length < 2) {
    return Response.json({ results: [] satisfies SearchHit[] });
  }

  try {
    const articles = await searchArticles(q, MAX_RESULTS);
    const results: SearchHit[] = articles.map((a) => ({
      slug: a.slug,
      title: a.title,
      excerpt: a.excerpt,
      category: a.category,
    }));
    return Response.json(
      { results },
      // Hasil harus selalu baru (artikel bisa baru terbit)
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: "Search is unavailable right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
