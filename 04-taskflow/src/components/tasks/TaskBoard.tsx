"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { useToast } from "@/components/toast/ToastProvider";
import {
  ApiError,
  createTask,
  deleteTask,
  listCategories,
  listTasks,
  setTaskDone,
  updateTask,
  type TaskCounts,
  type TaskFilters,
  type TaskInput,
  type TaskStatus,
} from "@/lib/api/tasks-client";
import type { Task, TaskPriority } from "@/types/database";

import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { FilterBar } from "./FilterBar";
import { SearchBar } from "./SearchBar";
import { TaskForm } from "./TaskForm";
import { TaskList } from "./TaskList";
import { TasksHeader } from "./TasksHeader";

const EMPTY_FILTERS: TaskFilters = { q: "", status: "all", priority: "" };

function readFilters(params: URLSearchParams): TaskFilters {
  const status = params.get("status");
  const priority = params.get("priority");
  return {
    q: params.get("q") ?? "",
    status: status === "active" || status === "done" ? status : "all",
    priority: priority === "low" || priority === "medium" || priority === "high" ? priority : "",
  };
}

function filtersToQuery(filters: TaskFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : "Terjadi kesalahan.";
}

export function TaskBoard({ email }: { email: string }) {
  const toast = useToast();
  const searchParams = useSearchParams();

  const [filters, setFilters] = useState<TaskFilters>(() => readFilters(searchParams));
  const [tasks, setTasks] = useState<Task[]>([]);
  const [counts, setCounts] = useState<TaskCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [categories, setCategories] = useState<string[]>([]);
  const [categoriesKey, setCategoriesKey] = useState(0);

  const [form, setForm] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  const [toDelete, setToDelete] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());

  // --- Data ---------------------------------------------------------------

  useEffect(() => {
    const controller = new AbortController();
    listTasks(filters, controller.signal)
      .then((res) => {
        setTasks(res.tasks);
        setCounts(res.counts);
        setLoadError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(errorMessage(err));
        if (!(err instanceof ApiError && err.status === 401)) toast.error(errorMessage(err));
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => controller.abort();
  }, [filters, reloadKey, toast]);

  useEffect(() => {
    listCategories()
      .then((res) => setCategories(res.categories))
      .catch(() => {}); // saran kategori bersifat opsional
  }, [categoriesKey]);

  // Simpan filter di URL supaya bertahan saat halaman dimuat ulang.
  useEffect(() => {
    const url = `${window.location.pathname}${filtersToQuery(filters)}`;
    window.history.replaceState(null, "", url);
  }, [filters]);

  // Toast "Berhasil masuk" sekali setelah login (?welcome=1 dari /auth/login).
  const welcomed = useRef(false);
  useEffect(() => {
    if (welcomed.current || searchParams.get("welcome") !== "1") return;
    welcomed.current = true;
    toast.success("Berhasil masuk. Selamat datang!");
  }, [searchParams, toast]);

  // Pintasan keyboard: N = tugas baru (Escape menutup modal, ditangani <dialog>).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "n" || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) {
        return; // sedang mengetik
      }
      if (document.querySelector("dialog[open]")) return; // modal lain sedang terbuka
      e.preventDefault();
      setForm({ open: true, task: null });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const reload = useCallback(() => {
    setRefreshing(true);
    setReloadKey((k) => k + 1);
  }, []);

  const updateFilters = useCallback(
    (patch: Partial<TaskFilters>) => {
      const next = { ...filters, ...patch };
      if (next.q === filters.q && next.status === filters.status && next.priority === filters.priority) {
        return;
      }
      setRefreshing(true);
      setFilters(next);
    },
    [filters],
  );

  const handleSearch = useCallback((q: string) => updateFilters({ q }), [updateFilters]);

  const setBusy = (id: string, busy: boolean) =>
    setBusyIds((current) => {
      const next = new Set(current);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });

  // --- Aksi ---------------------------------------------------------------

  async function handleSubmit(input: TaskInput) {
    try {
      if (form.task) {
        await updateTask(form.task.id, input);
        toast.success("Tugas diperbarui");
      } else {
        await createTask(input);
        toast.success("Tugas ditambahkan");
      }
    } catch (err) {
      toast.error(errorMessage(err));
      throw err; // TaskForm menampilkan error per field
    }
    setForm((f) => ({ ...f, open: false }));
    setCategoriesKey((k) => k + 1);
    reload();
  }

  async function handleToggle(task: Task) {
    const nextDone = !task.is_done;
    const previousTasks = tasks;
    const previousCounts = counts;

    // Optimistik: langsung ubah tampilan, rollback kalau gagal.
    setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, is_done: nextDone } : t)));
    setCounts((c) =>
      c ? { active: c.active + (nextDone ? -1 : 1), done: c.done + (nextDone ? 1 : -1) } : c,
    );
    setBusy(task.id, true);

    try {
      await setTaskDone(task.id, nextDone);
      toast.success(nextDone ? "Tugas ditandai selesai" : "Tugas ditandai belum selesai");
      reload();
    } catch (err) {
      setTasks(previousTasks);
      setCounts(previousCounts);
      toast.error(errorMessage(err));
    } finally {
      setBusy(task.id, false);
    }
  }

  async function handleDelete() {
    if (!toDelete) return;
    const target = toDelete;
    setDeleting(true);
    try {
      await deleteTask(target.id);
      setTasks((list) => list.filter((t) => t.id !== target.id));
      toast.success("Tugas dihapus");
      setToDelete(null);
      setCategoriesKey((k) => k + 1);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
      if (err instanceof ApiError && err.status === 404) {
        setToDelete(null);
        reload();
      }
    } finally {
      setDeleting(false);
    }
  }

  const openCreate = () => setForm({ open: true, task: null });
  const hasFilters = Boolean(filters.q || filters.status !== "all" || filters.priority);

  return (
    <>
      <TasksHeader email={email} counts={counts} onAdd={openCreate} />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchBar value={filters.q} onSearch={handleSearch} />
          <FilterBar
            status={filters.status}
            priority={filters.priority}
            onStatusChange={(status: TaskStatus) => updateFilters({ status })}
            onPriorityChange={(priority: TaskPriority | "") => updateFilters({ priority })}
          />
        </div>

        <TaskList
          tasks={tasks}
          loading={loading}
          refreshing={refreshing}
          error={loadError}
          hasFilters={hasFilters}
          busyIds={busyIds}
          onRetry={reload}
          onResetFilters={() => updateFilters(EMPTY_FILTERS)}
          onAdd={openCreate}
          onToggle={handleToggle}
          onEdit={(task) => setForm({ open: true, task })}
          onDelete={setToDelete}
        />
      </main>

      <TaskForm
        open={form.open}
        task={form.task}
        categories={categories}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
        onSubmit={handleSubmit}
      />

      <ConfirmDeleteDialog
        task={toDelete}
        pending={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={handleDelete}
      />
    </>
  );
}
