import { button } from "@/components/ui/button";
import type { TaskCounts } from "@/lib/api/tasks-client";

type Props = {
  email: string;
  counts: TaskCounts | null;
  onAdd: () => void;
};

export function TasksHeader({ email, counts, onAdd }: Props) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
        <span className="flex items-center gap-2 font-semibold text-slate-900">
          <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-600 text-sm text-white">
            T
          </span>
          TaskFlow
        </span>
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate text-sm text-slate-500" title={email}>
            {email}
          </span>
          <form action="/auth/logout" method="post">
            <button type="submit" className={`${button.secondary} px-3 py-1.5`}>
              Keluar
            </button>
          </form>
        </div>
      </div>

      <div className="mx-auto flex max-w-3xl flex-wrap items-end justify-between gap-4 px-4 pt-4 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Tugas saya</h1>
          <p className="mt-1 flex gap-3 text-sm text-slate-500" aria-live="polite">
            {counts ? (
              <>
                <span>
                  <span className="font-semibold text-slate-900">{counts.active}</span> aktif
                </span>
                <span aria-hidden>·</span>
                <span>
                  <span className="font-semibold text-emerald-700">{counts.done}</span> selesai
                </span>
              </>
            ) : (
              <span className="inline-block h-4 w-32 animate-pulse rounded bg-slate-100" />
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          aria-keyshortcuts="n"
          title="Tambah tugas (N)"
          className={button.primary}
        >
          <span aria-hidden className="text-lg leading-none">
            +
          </span>
          Tambah Tugas
          <kbd
            aria-hidden
            className="ml-1 hidden rounded border border-indigo-400/60 px-1.5 font-sans text-[11px] leading-4 text-indigo-100 sm:inline"
          >
            N
          </kbd>
        </button>
      </div>
    </header>
  );
}
