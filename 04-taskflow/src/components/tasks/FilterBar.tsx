"use client";

import { input } from "@/components/ui/button";
import type { TaskStatus } from "@/lib/api/tasks-client";
import type { TaskPriority } from "@/types/database";

import { PRIORITY_LABEL } from "./labels";

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "active", label: "Aktif" },
  { value: "done", label: "Selesai" },
];

type Props = {
  status: TaskStatus;
  priority: TaskPriority | "";
  onStatusChange: (status: TaskStatus) => void;
  onPriorityChange: (priority: TaskPriority | "") => void;
  category: string;
  categories: string[];
  onCategoryChange: (category: string) => void;
};

export function FilterBar({
  status,
  priority,
  onStatusChange,
  onPriorityChange,
  category,
  categories,
  onCategoryChange,
}: Props) {
  // Kategori terpilih tetap jadi opsi walau sudah tidak ada di daftar (mis. tugasnya dihapus).
  const categoryOptions =
    category && !categories.includes(category) ? [category, ...categories] : categories;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Filter status" className="inline-flex rounded-lg bg-slate-100 p-1">
        {STATUS_OPTIONS.map((option) => {
          const active = status === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onStatusChange(option.value)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <select
        aria-label="Filter prioritas"
        value={priority}
        onChange={(e) => onPriorityChange(e.target.value as TaskPriority | "")}
        className={`${input} w-auto py-2`}
      >
        <option value="">Semua prioritas</option>
        {(Object.keys(PRIORITY_LABEL) as TaskPriority[]).map((p) => (
          <option key={p} value={p}>
            Prioritas {PRIORITY_LABEL[p].toLowerCase()}
          </option>
        ))}
      </select>

      {categoryOptions.length > 0 && (
        <select
          aria-label="Filter kategori"
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          className={`${input} w-auto max-w-48 py-2`}
        >
          <option value="">Semua kategori</option>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
