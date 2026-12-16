import type { Database } from "./database.types";

/** Satu baris tabel `articles` (lihat supabase/schema.sql). */
export type Article = Database["public"]["Tables"]["articles"]["Row"];

/** Satu baris tabel `categories` (lihat supabase/schema.sql). */
export type Category = Database["public"]["Tables"]["categories"]["Row"];
