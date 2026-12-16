// Service di browser untuk /api/tasks. Semua akses data dari frontend lewat sini.
import type { Task, TaskPriority } from "@/types/database";

export type TaskStatus = "all" | "active" | "done";

export type TaskFilters = {
  q: string;
  status: TaskStatus;
  priority: TaskPriority | "";
  category: string;
};

export type TaskCounts = { active: number; done: number };

export type TaskInput = {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  due_date?: string | null;
  category?: string | null;
};

export type FieldErrors = Partial<Record<string, string[]>>;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields?: FieldErrors,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: init.body ? { "Content-Type": "application/json", ...init.headers } : init.headers,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError("Tidak bisa terhubung ke server. Periksa koneksi internet.", 0);
  }

  if (response.status === 401) {
    // Navigasi penuh disengaja: service ini bukan komponen (tidak punya router),
    // dan reload membersihkan state halaman serta menjalankan proxy lagi.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
    throw new ApiError("Sesi berakhir. Silakan masuk lagi.", 401);
  }

  if (response.status === 204) return undefined as T;

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      body && typeof body.error === "string" ? body.error : `Permintaan gagal (${response.status})`;
    throw new ApiError(message, response.status, body?.fields);
  }

  return body as T;
}

export function listTasks(filters: TaskFilters, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.category) params.set("category", filters.category);
  const qs = params.toString();

  return request<{ tasks: Task[]; counts: TaskCounts }>(`/api/tasks${qs ? `?${qs}` : ""}`, {
    signal,
  });
}

export function listCategories() {
  return request<{ categories: string[] }>("/api/tasks/categories");
}

export async function createTask(input: TaskInput) {
  const { task } = await request<{ task: Task }>("/api/tasks", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return task;
}

export async function updateTask(id: string, input: Partial<TaskInput> & { is_done?: boolean }) {
  const { task } = await request<{ task: Task }>(`/api/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return task;
}

export function setTaskDone(id: string, isDone: boolean) {
  return updateTask(id, { is_done: isDone });
}

export function deleteTask(id: string) {
  return request<void>(`/api/tasks/${id}`, { method: "DELETE" });
}
