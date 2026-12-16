import type { NextRequest } from "next/server";

import { requireUser } from "@/lib/api/auth";
import {
  dbError,
  json,
  noContent,
  notFound,
  readJson,
  validationError,
} from "@/lib/api/responses";
import { taskIdSchema, taskUpdateSchema } from "@/lib/validation/task";

type Ctx = RouteContext<"/api/tasks/[id]">;

async function parseId(ctx: Ctx) {
  const { id } = await ctx.params;
  return taskIdSchema.safeParse(id);
}

// Tugas milik user lain disembunyikan RLS, jadi hasilnya null → 404 (keberadaannya tidak bocor).

// GET /api/tasks/[id]
export async function GET(_request: NextRequest, ctx: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const id = await parseId(ctx);
  if (!id.success) return validationError(id.error);

  const { data, error } = await auth.supabase
    .from("tasks")
    .select("*")
    .eq("id", id.data)
    .maybeSingle();
  if (error) return dbError(error);
  if (!data) return notFound();

  return json({ task: data });
}

// PATCH /api/tasks/[id]. Tandai selesai/belum: { "is_done": true|false }
export async function PATCH(request: NextRequest, ctx: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const id = await parseId(ctx);
  if (!id.success) return validationError(id.error);

  const body = await readJson(request);
  if (body instanceof Response) return body;

  const parsed = taskUpdateSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const { data, error } = await auth.supabase
    .from("tasks")
    .update(parsed.data)
    .eq("id", id.data)
    .select()
    .maybeSingle();
  if (error) return dbError(error);
  if (!data) return notFound();

  return json({ task: data });
}

// DELETE /api/tasks/[id]
export async function DELETE(_request: NextRequest, ctx: Ctx) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const id = await parseId(ctx);
  if (!id.success) return validationError(id.error);

  const { data, error } = await auth.supabase
    .from("tasks")
    .delete()
    .eq("id", id.data)
    .select("id")
    .maybeSingle();
  if (error) return dbError(error);
  if (!data) return notFound();

  return noContent();
}
