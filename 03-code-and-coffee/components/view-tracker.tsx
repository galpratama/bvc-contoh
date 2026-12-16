"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Menambah view_count lewat fungsi increment_view (supabase/schema.sql).
 * Pengunjung tidak punya izin UPDATE; fungsi SECURITY DEFINER itu yang
 * menambah angkanya, dan hanya untuk artikel yang published.
 *
 * - Dipanggil di browser setelah halaman tampil, jadi prefetch dan bot
 *   tanpa JavaScript tidak ikut terhitung.
 * - Satu artikel dihitung sekali per sesi browser (sessionStorage), jadi
 *   reload berulang tidak menggelembungkan angka.
 */
export function ViewTracker({ articleId }: { articleId: string }) {
  // Cegah panggilan ganda (mis. efek dijalankan dua kali di dev mode).
  // Disimpan per artikel karena komponen bisa dipakai ulang saat pindah
  // dari satu artikel ke artikel lain.
  const sentFor = useRef<string | null>(null);

  useEffect(() => {
    if (sentFor.current === articleId) return;
    sentFor.current = articleId;

    const key = `viewed:${articleId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // sessionStorage tidak tersedia (mis. mode privat ketat): tetap hitung
    }

    createClient()
      .rpc("increment_view", { article_id: articleId })
      .then(({ error }) => {
        if (error) console.warn("Couldn't record view:", error.message);
      });
  }, [articleId]);

  return null;
}
