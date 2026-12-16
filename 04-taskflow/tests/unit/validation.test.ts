import { describe, expect, it } from "vitest";

import { containsPattern, matchesSearch } from "../../src/lib/utils/escape-like";
import { taskCreateSchema, taskUpdateSchema } from "../../src/lib/validation/task";

function titleErrors(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return result.error?.issues.filter((i) => i.path[0] === "title").map((i) => i.message) ?? [];
}

describe("taskCreateSchema: judul", () => {
  it.each([
    ["string kosong", { title: "" }],
    ["hanya spasi", { title: "   " }],
    ["tidak dikirim", {}],
    ["null", { title: null }],
  ])("menolak judul %s", (_label, input) => {
    const result = taskCreateSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(titleErrors(result)).toContain("Judul wajib diisi");
  });

  it("menolak judul lebih dari 200 karakter", () => {
    expect(taskCreateSchema.safeParse({ title: "a".repeat(201) }).success).toBe(false);
  });

  it("menerima judul valid dan men-trim spasi", () => {
    const result = taskCreateSchema.safeParse({ title: "  Beli kopi  " });
    expect(result.success).toBe(true);
    expect(result.data?.title).toBe("Beli kopi");
  });
});

describe("taskCreateSchema: field lain", () => {
  it("menolak field asing seperti user_id", () => {
    const result = taskCreateSchema.safeParse({ title: "Tes", user_id: "x" });
    expect(result.success).toBe(false);
  });

  it("menolak prioritas di luar low/medium/high", () => {
    expect(taskCreateSchema.safeParse({ title: "Tes", priority: "urgent" }).success).toBe(false);
  });

  it("menolak tanggal yang bukan YYYY-MM-DD", () => {
    expect(taskCreateSchema.safeParse({ title: "Tes", due_date: "16/12/2026" }).success).toBe(false);
  });

  it('mengubah "" menjadi null untuk field opsional', () => {
    const result = taskCreateSchema.safeParse({
      title: "Tes",
      description: "",
      category: "  ",
      due_date: "",
    });
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ description: null, category: null, due_date: null });
  });
});

describe("taskUpdateSchema", () => {
  it("menolak judul kosong saat update", () => {
    const result = taskUpdateSchema.safeParse({ title: "" });
    expect(result.success).toBe(false);
    expect(titleErrors(result)).toContain("Judul wajib diisi");
  });

  it("menerima update parsial tanpa judul (toggle selesai)", () => {
    expect(taskUpdateSchema.safeParse({ is_done: true }).success).toBe(true);
  });

  it("menolak body kosong", () => {
    expect(taskUpdateSchema.safeParse({}).success).toBe(false);
  });
});

describe("pola pencarian", () => {
  it("escape wildcard LIKE dan ganti * dengan _", () => {
    expect(containsPattern("50%_a\\b*")).toBe("%50\\%\\_a\\\\b_%");
  });

  it("matchesSearch case-insensitive dan persis", () => {
    expect(matchesSearch("Tes API a*b", "A*B")).toBe(true);
    expect(matchesSearch("Tes API axxb", "a*b")).toBe(false);
  });
});
