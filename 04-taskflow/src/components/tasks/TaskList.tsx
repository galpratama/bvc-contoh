"use client";

import { button } from "@/components/ui/button";
import type { Task } from "@/types/database";

import { TaskItem } from "./TaskItem";

type Props = {
  tasks: Task[];
  loading: boolean;
  refreshing?: boolean;
  error: string | null;
  hasFilters: boolean;
  busyIds: ReadonlySet<string>;
  onRetry: () => void;
  onResetFilters: () => void;
  onAdd: () => void;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
};

export function TaskListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul aria-hidden className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="size-5 animate-pulse rounded-full bg-slate-200" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
            <div className="flex gap-2 pt-1">
              <div className="h-4 w-12 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-500">
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="size-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
        </svg>
      </div>
      <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
      <div className="mt-5">{action}</div>
    </div>
  );
}

export function TaskList({
  tasks,
  loading,
  refreshing,
  error,
  hasFilters,
  busyIds,
  onRetry,
  onResetFilters,
  onAdd,
  onToggle,
  onEdit,
  onDelete,
}: Props) {
  if (loading) {
    return (
      <div role="status" aria-label="Memuat tugas">
        <TaskListSkeleton />
      </div>
    );
  }

  if (error && tasks.length === 0) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <p className="text-sm text-red-700">{error}</p>
        <button type="button" onClick={onRetry} className={`${button.secondary} mt-4`}>
          Coba lagi
        </button>
      </div>
    );
  }

  if (tasks.length === 0) {
    return hasFilters ? (
      <EmptyState
        title="Tidak ada tugas yang cocok dengan filter"
        description="Coba ubah kata kunci pencarian atau filter."
        action={
          <button type="button" onClick={onResetFilters} className={button.secondary}>
            Reset filter
          </button>
        }
      />
    ) : (
      <EmptyState
        title="Belum ada tugas. Tambah yang pertama!"
        description="Tekan N atau tombol di bawah untuk membuat tugas."
        action={
          <button type="button" onClick={onAdd} className={button.primary}>
            Tambah Tugas
          </button>
        }
      />
    );
  }

  return (
    <ul
      aria-busy={refreshing}
      className={`flex flex-col gap-3 transition-opacity ${refreshing ? "opacity-70" : ""}`}
    >
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          busy={busyIds.has(task.id)}
          onToggle={onToggle}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}
