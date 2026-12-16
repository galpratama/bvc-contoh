// Baca/tulis filter daftar tugas dari/ke query string URL halaman /tasks.
import type { TaskFilters } from "@/lib/api/tasks-client";

export const EMPTY_FILTERS: TaskFilters = { q: "", status: "all", priority: "", category: "" };

/** Batas panjang kategori, sama dengan CHECK constraint dan schema Zod. */
const CATEGORY_MAX = 50;

export function readFilters(params: URLSearchParams): TaskFilters {
  const status = params.get("status");
  const priority = params.get("priority");
  const category = (params.get("category") ?? "").trim();
  return {
    q: params.get("q") ?? "",
    status: status === "active" || status === "done" ? status : "all",
    priority: priority === "low" || priority === "medium" || priority === "high" ? priority : "",
    // Nilai di luar batas diabaikan supaya API tidak membalas 400.
    category: category.length <= CATEGORY_MAX ? category : "",
  };
}

export function filtersToQuery(filters: TaskFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.category) params.set("category", filters.category);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
