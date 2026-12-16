import type { NextRequest } from "next/server";

import { requireUser } from "@/lib/api/auth";
import { dbError, json, readJson, validationError } from "@/lib/api/responses";
import { containsPattern, matchesSearch } from "@/lib/utils/escape-like";
import { taskCreateSchema, taskListQuerySchema } from "@/lib/validation/task";

// GET /api/tasks?q=&status=all|active|done&priority=&category=&sort=default|due|priority|created
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const parsed = taskListQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!parsed.success) return validationError(parsed.error);
  const { q, status, priority, category, sort } = parsed.data;

  // RLS sudah membatasi ke baris milik user. Tidak perlu filter user_id manual.
  let query = auth.supabase.from("tasks").select("*");

  if (q) query = query.ilike("title", containsPattern(q));
  if (status === "active") query = query.eq("is_done", false);
  if (status === "done") query = query.eq("is_done", true);
  if (priority) query = query.eq("priority", priority);
  if (category) query = query.eq("category", category);

  switch (sort) {
    case "due":
      query = query.order("due_date", { ascending: true, nullsFirst: false });
      break;
    case "priority":
      query = query.order("priority", { ascending: false });
      break;
    case "created":
      break;
    default:
      query = query
        .order("is_done", { ascending: true })
        .order("due_date", { ascending: true, nullsFirst: false });
  }
  query = query.order("created_at", { ascending: false });

  const { data, error } = await query;
  if (error) return dbError(error);

  // `*` dicari lewat wildcard `_`, jadi hasilnya disaring ulang supaya persis.
  const tasks = q?.includes("*") ? data.filter((t) => matchesSearch(t.title, q)) : data;

  return json({ tasks });
}

// POST /api/tasks
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const body = await readJson(request);
  if (body instanceof Response) return body;

  const parsed = taskCreateSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  // user_id tidak diambil dari body. Diisi default auth.uid() dan dijaga policy RLS.
  const { data, error } = await auth.supabase
    .from("tasks")
    .insert(parsed.data)
    .select()
    .single();
  if (error) return dbError(error);

  return json({ task: data }, 201);
}
