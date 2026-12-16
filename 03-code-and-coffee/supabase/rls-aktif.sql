-- Langkah 5: aktifkan RLS. Tanpa policy, tidak ada baris yang lolos.
ALTER TABLE articles ENABLE ROW LEVEL SECURITY;

-- Langkah 7: siapa pun boleh membaca artikel yang sudah terbit.
CREATE POLICY "Artikel terbit boleh dibaca semua orang"
  ON articles FOR SELECT
  USING (published = true);

-- Langkah 8: hanya pemilik yang boleh mengubah artikelnya.
CREATE POLICY "Hanya pemilik yang boleh mengubah"
  ON articles FOR UPDATE TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (author_id = auth.uid());
