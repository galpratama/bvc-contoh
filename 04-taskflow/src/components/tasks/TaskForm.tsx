"use client";

import { useId, useState } from "react";
import { z } from "zod";

import { button, input } from "@/components/ui/button";
import { Modal } from "@/components/ui/Modal";
import { ApiError, type FieldErrors, type TaskInput } from "@/lib/api/tasks-client";
import { taskCreateSchema } from "@/lib/validation/task";
import type { Task, TaskPriority } from "@/types/database";

import { PRIORITY_LABEL } from "./labels";

type Props = {
  open: boolean;
  task: Task | null; // null = tambah baru
  categories: string[];
  onClose: () => void;
  onSubmit: (input: TaskInput) => Promise<void>;
};

/** Modal tambah/ubah tugas. Validasi memakai schema Zod yang sama dengan server. */
export function TaskForm({ open, task, categories, onClose, onSubmit }: Props) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? "Ubah tugas" : "Tambah tugas"}
      description={task ? undefined : "Isi detail tugas. Hanya judul yang wajib."}
    >
      {/* Konten modal di-mount ulang setiap dibuka, jadi state form selalu segar. */}
      <TaskFormFields task={task} categories={categories} onCancel={onClose} onSubmit={onSubmit} />
    </Modal>
  );
}

function TaskFormFields({
  task,
  categories,
  onCancel,
  onSubmit,
}: {
  task: Task | null;
  categories: string[];
  onCancel: () => void;
  onSubmit: (input: TaskInput) => Promise<void>;
}) {
  const id = useId();
  const [values, setValues] = useState({
    title: task?.title ?? "",
    description: task?.description ?? "",
    priority: (task?.priority ?? "medium") as TaskPriority,
    due_date: task?.due_date ?? "",
    category: task?.category ?? "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const parsed = taskCreateSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(z.flattenError(parsed.error).fieldErrors);
      return;
    }

    setPending(true);
    try {
      await onSubmit(parsed.data);
    } catch (err) {
      if (err instanceof ApiError && err.fields && Object.keys(err.fields).length > 0) {
        setErrors(err.fields);
      } else {
        setFormError(err instanceof Error ? err.message : "Gagal menyimpan tugas.");
      }
      setPending(false);
    }
  }

  const fieldError = (key: keyof typeof values) => errors[key]?.[0];

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {formError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {formError}
        </p>
      )}

      <Field label="Judul" htmlFor={`${id}-title`} error={fieldError("title")} required>
        <input
          id={`${id}-title`}
          autoFocus
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          maxLength={200}
          placeholder="Contoh: Kirim laporan mingguan"
          aria-invalid={Boolean(fieldError("title"))}
          aria-describedby={fieldError("title") ? `${id}-title-error` : undefined}
          className={input}
        />
      </Field>

      <Field label="Deskripsi" htmlFor={`${id}-description`} error={fieldError("description")}>
        <textarea
          id={`${id}-description`}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder="Catatan tambahan (opsional)"
          aria-invalid={Boolean(fieldError("description"))}
          className={`${input} resize-y`}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Prioritas" htmlFor={`${id}-priority`} error={fieldError("priority")}>
          <select
            id={`${id}-priority`}
            value={values.priority}
            onChange={(e) => set("priority", e.target.value as TaskPriority)}
            className={input}
          >
            {(Object.keys(PRIORITY_LABEL) as TaskPriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Jatuh tempo" htmlFor={`${id}-due`} error={fieldError("due_date")}>
          <input
            id={`${id}-due`}
            type="date"
            value={values.due_date}
            onChange={(e) => set("due_date", e.target.value)}
            aria-invalid={Boolean(fieldError("due_date"))}
            className={input}
          />
        </Field>
      </div>

      <Field label="Kategori" htmlFor={`${id}-category`} error={fieldError("category")}>
        <input
          id={`${id}-category`}
          value={values.category}
          onChange={(e) => set("category", e.target.value)}
          maxLength={50}
          list={`${id}-categories`}
          placeholder="Contoh: Kantor, Rumah"
          aria-invalid={Boolean(fieldError("category"))}
          className={input}
        />
        <datalist id={`${id}-categories`}>
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>

      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={button.secondary} disabled={pending}>
          Batal
        </button>
        <button type="submit" className={button.primary} disabled={pending}>
          {pending ? "Menyimpan…" : task ? "Simpan perubahan" : "Tambah tugas"}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>
      {children}
      {error && (
        <p id={`${htmlFor}-error`} className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
