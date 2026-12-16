-- Tabel untuk artikel blog
CREATE TABLE articles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  excerpt TEXT,
  content TEXT NOT NULL,
  cover_image TEXT,
  category TEXT,
  tags TEXT[],
  published BOOLEAN DEFAULT false,
  published_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  author_id UUID REFERENCES auth.users(id),
  view_count INTEGER DEFAULT 0
);

-- Tabel untuk kategori
CREATE TABLE categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index untuk performa
CREATE INDEX idx_articles_published ON articles(published);
CREATE INDEX idx_articles_category ON articles(category);
CREATE INDEX idx_articles_slug ON articles(slug);

-- Enable Row Level Security
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

-- Izin dasar per peran. RLS di bawah tetap menyaring barisnya.
GRANT SELECT ON articles, categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON articles TO authenticated;
GRANT SELECT ON categories TO authenticated;

-- Policy: Semua orang bisa baca artikel yang published
CREATE POLICY "Public articles are viewable by everyone"
  ON articles FOR SELECT
  USING (published = true);

-- Policy: Penulis bisa melihat semua artikelnya sendiri (termasuk draft)
CREATE POLICY "Authors can view own articles"
  ON articles FOR SELECT TO authenticated
  USING (author_id = auth.uid());

-- Policy: Penulis hanya bisa menulis, mengubah, dan menghapus artikel miliknya
CREATE POLICY "Authors can insert own articles"
  ON articles FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid());

CREATE POLICY "Authors can update own articles"
  ON articles FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());

CREATE POLICY "Authors can delete own articles"
  ON articles FOR DELETE TO authenticated
  USING (author_id = auth.uid());

-- Hitung view tanpa memberi izin UPDATE ke pengunjung
CREATE OR REPLACE FUNCTION public.increment_view(article_id UUID)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.articles
  SET view_count = view_count + 1
  WHERE id = article_id AND published = true;
$$;
REVOKE EXECUTE ON FUNCTION public.increment_view(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_view(UUID) TO anon, authenticated;

-- Policy: Semua orang bisa baca kategori
CREATE POLICY "Categories are viewable by everyone"
  ON categories FOR SELECT
  USING (true);
