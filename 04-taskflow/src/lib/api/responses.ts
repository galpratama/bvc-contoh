import { z } from "zod";

const NO_STORE = { "Cache-Control": "no-store" };

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: NO_STORE });
}

export function noContent() {
  return new Response(null, { status: 204, headers: NO_STORE });
}

export function badRequest(error: string, fields?: Record<string, string[] | undefined>) {
  return json(fields ? { error, fields } : { error }, 400);
}

export function validationError(err: z.ZodError) {
  const { formErrors, fieldErrors } = z.flattenError(err);
  const firstFieldError = Object.values(fieldErrors).flat()[0];
  return badRequest(formErrors[0] ?? firstFieldError ?? "Input tidak valid", fieldErrors);
}

export function unauthorized() {
  return json({ error: "Unauthorized" }, 401);
}

export function notFound() {
  return json({ error: "Tugas tidak ditemukan" }, 404);
}

/** Error dari Postgres/PostgREST. Pelanggaran constraint jadi 400, sisanya 500. */
export function dbError(error: { code?: string; message: string }) {
  // 23514 check_violation, 22P02 invalid_text_representation,
  // 22007/22008 format tanggal, 23502 not_null_violation
  if (error.code && ["23514", "22P02", "22007", "22008", "23502"].includes(error.code)) {
    return badRequest("Input tidak valid");
  }
  console.error("[api/tasks] database error:", error);
  return json({ error: "Terjadi kesalahan di server" }, 500);
}

/** Membaca body JSON. Body kosong atau rusak dikembalikan sebagai Response 400. */
export async function readJson(request: Request): Promise<unknown | Response> {
  try {
    return await request.json();
  } catch {
    return badRequest("Body harus JSON yang valid");
  }
}
