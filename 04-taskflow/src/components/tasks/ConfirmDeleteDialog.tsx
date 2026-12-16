"use client";

import { button } from "@/components/ui/button";
import { Modal } from "@/components/ui/Modal";
import type { Task } from "@/types/database";

type Props = {
  task: Task | null;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmDeleteDialog({ task, pending, onCancel, onConfirm }: Props) {
  return (
    <Modal open={task !== null} onClose={pending ? () => {} : onCancel} title="Hapus tugas?" size="sm">
      <p className="text-sm text-slate-600">
        Tugas <span className="font-medium text-slate-900">“{task?.title}”</span> akan dihapus permanen
        dan tidak bisa dikembalikan.
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={button.secondary} disabled={pending}>
          Batal
        </button>
        <button type="button" onClick={onConfirm} className={button.danger} disabled={pending} autoFocus>
          {pending ? "Menghapus…" : "Hapus"}
        </button>
      </div>
    </Modal>
  );
}
