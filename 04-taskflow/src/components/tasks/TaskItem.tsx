"use client";

import { button } from "@/components/ui/button";
import { dueStatus, formatDate } from "@/lib/utils/dates";
import type { Task } from "@/types/database";

import { PRIORITY_BADGE, PRIORITY_LABEL } from "./labels";

type Props = {
  task: Task;
  busy?: boolean;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
};

function DueDate({ date, done }: { date: string; done: boolean }) {
  const status = dueStatus(date);
  const formatted = formatDate(date);

  if (done) {
    return <span className="text-slate-400">Jatuh tempo {formatted}</span>;
  }
  if (status === "overdue") {
    return (
      <span className="rounded-md bg-red-50 px-1.5 py-0.5 font-medium text-red-700 ring-1 ring-red-200">
        Lewat tempo · {formatted}
      </span>
    );
  }
  if (status === "today") return <span className="font-medium text-amber-700">Jatuh tempo hari ini</span>;
  if (status === "tomorrow") return <span className="text-slate-600">Jatuh tempo besok</span>;
  return <span className="text-slate-500">Jatuh tempo {formatted}</span>;
}

export function TaskItem({ task, busy, onToggle, onEdit, onDelete }: Props) {
  const overdue = !task.is_done && task.due_date !== null && dueStatus(task.due_date) === "overdue";

  return (
    <li
      className={`animate-item-in group flex gap-3 rounded-xl border bg-white p-4 shadow-sm transition ${
        overdue ? "border-red-200" : "border-slate-200"
      } ${busy ? "opacity-60" : ""}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={task.is_done}
        aria-label={task.is_done ? `Tandai "${task.title}" belum selesai` : `Tandai "${task.title}" selesai`}
        disabled={busy}
        onClick={() => onToggle(task)}
        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
          task.is_done
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-slate-300 hover:border-emerald-500"
        }`}
      >
        {task.is_done && (
          <svg aria-hidden viewBox="0 0 20 20" fill="currentColor" className="size-3.5">
            <path
              fillRule="evenodd"
              d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.58l7.3-7.3a1 1 0 0 1 1.4 0Z"
              clipRule="evenodd"
            />
          </svg>
        )}
      </button>

      {/* HP: tombol di bawah konten. Layar lebar (sm+): tombol di kanan. */}
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:gap-3">
        <div className="min-w-0 flex-1">
          <p
            className={`font-medium break-words ${
              task.is_done ? "text-slate-400 line-through" : "text-slate-900"
            }`}
          >
            {task.title}
          </p>
          {task.description && (
            <p className="mt-1 line-clamp-2 text-sm break-words whitespace-pre-line text-slate-500">
              {task.description}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-md px-1.5 py-0.5 font-medium ring-1 ${PRIORITY_BADGE[task.priority]}`}>
              {PRIORITY_LABEL[task.priority]}
            </span>
            {task.category && (
              <span className="max-w-full truncate rounded-md bg-indigo-50 px-1.5 py-0.5 text-indigo-700 ring-1 ring-indigo-100">
                {task.category}
              </span>
            )}
            {task.due_date && <DueDate date={task.due_date} done={task.is_done} />}
          </div>
        </div>

        <div className="-ml-2 flex gap-1 sm:ml-0 sm:shrink-0 sm:items-start">
          <button type="button" onClick={() => onEdit(task)} disabled={busy} className={button.ghost}>
            Ubah
          </button>
          <button
            type="button"
            onClick={() => onDelete(task)}
            disabled={busy}
            className={`${button.ghost} hover:bg-red-50 hover:text-red-700`}
          >
            Hapus
          </button>
        </div>
      </div>
    </li>
  );
}
