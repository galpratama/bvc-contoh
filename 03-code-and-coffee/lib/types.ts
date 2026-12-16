// Mengikuti kolom tabel di supabase/schema.sql
export type Article = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  cover_image: string | null;
  category: string | null; // nama kategori, mis. "Tutorial"
  tags: string[] | null;
  published: boolean;
  published_at: string | null; // ISO timestamp
  view_count: number;
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
};
