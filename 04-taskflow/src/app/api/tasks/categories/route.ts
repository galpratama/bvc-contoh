import { requireUser } from "@/lib/api/auth";
import { dbError, json } from "@/lib/api/responses";

// GET /api/tasks/categories: daftar kategori unik milik user (untuk filter & form)
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("tasks")
    .select("category")
    .not("category", "is", null);
  if (error) return dbError(error);

  const categories = [...new Set(data.map((row) => row.category as string))].sort((a, b) =>
    a.localeCompare(b, "id"),
  );

  return json({ categories });
}
