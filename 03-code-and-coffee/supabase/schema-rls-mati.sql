-- Latihan lesson "RLS dan Kunci Supabase": tabel articles SENGAJA tanpa RLS.
-- Jalankan hanya di project latihan, jangan di project yang dipakai orang.
DROP TABLE IF EXISTS articles CASCADE;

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

GRANT SELECT, INSERT, UPDATE, DELETE ON articles TO anon, authenticated;

-- 3 artikel: 2 terbit, 1 draft. Ganti email kalau akun admin-mu beda.
INSERT INTO articles (title, slug, excerpt, content, category, tags, published, published_at, author_id) VALUES
  (
    'Getting Started with React',
    'getting-started-react',
    'A practical guide for beginners who want to learn React.',
    '# Getting Started with React

React is still one of the most popular frontend libraries...',
    'Tutorial',
    ARRAY['react', 'javascript', 'frontend', 'beginner'],
    true,
    NOW() - INTERVAL '2 days',
    (SELECT id FROM auth.users WHERE email = 'ayu@example.com')
  ),
  (
    'Why I Write Specs Before Code',
    'specs-before-code',
    'Ten minutes of writing saves me hours of rework with AI tools.',
    '# Why I Write Specs Before Code

I used to open the editor and start typing right away...',
    'Opinion',
    ARRAY['tools', 'productivity', 'ai', 'workflow'],
    true,
    NOW() - INTERVAL '5 days',
    (SELECT id FROM auth.users WHERE email = 'ayu@example.com')
  ),
  (
    'Draft: Gaji Pertama Saya sebagai Tech Writer',
    'draft-gaji-pertama',
    'Draft, belum boleh dibaca siapa pun.',
    '# Gaji Pertama Saya

Angka persisnya: (belum diisi)...',
    'Career',
    ARRAY['career', 'draft'],
    false,
    NULL,
    (SELECT id FROM auth.users WHERE email = 'ayu@example.com')
  );
