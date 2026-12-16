import { z } from "zod";

export const PRIORITIES = ["low", "medium", "high"] as const;

/** String opsional: di-trim, "" dianggap null (mengosongkan field). */
const optionalText = (max: number, label: string) =>
  z
    .string({ error: `${label} harus berupa teks` })
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v));

const title = z
  .string({ error: "Judul wajib diisi" })
  .trim()
  .min(1, "Judul wajib diisi")
  .max(200, "Judul maksimal 200 karakter");

const fields = {
  title,
  description: optionalText(5000, "Deskripsi"),
  priority: z.enum(PRIORITIES, { error: "Prioritas harus low, medium, atau high" }).optional(),
  due_date: z
    .union([z.iso.date({ error: "Tanggal jatuh tempo harus format YYYY-MM-DD" }), z.literal("")])
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  category: optionalText(50, "Kategori"),
};

/** POST /api/tasks. Field asing (user_id, id, dll.) ditolak. */
export const taskCreateSchema = z.strictObject(fields);

/** PATCH /api/tasks/[id]. Semua field opsional, minimal satu diisi. */
export const taskUpdateSchema = z
  .strictObject({
    ...fields,
    title: title.optional(),
    is_done: z.boolean({ error: "is_done harus boolean" }).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "Tidak ada field yang diubah",
  });

/** Query string GET /api/tasks. */
export const taskListQuerySchema = z.strictObject({
  q: z.string().trim().max(100, "Pencarian maksimal 100 karakter").optional(),
  status: z.enum(["all", "active", "done"]).default("all"),
  priority: z.enum(PRIORITIES).optional(),
  category: z.string().trim().min(1).max(50).optional(),
  sort: z.enum(["default", "due", "priority", "created"]).default("default"),
});

export const taskIdSchema = z.uuid({ error: "ID tugas tidak valid" });

export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema>;
