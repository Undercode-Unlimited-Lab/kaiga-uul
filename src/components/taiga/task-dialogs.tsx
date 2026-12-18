"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { CustomAttrFields } from "./custom-attr-fields";
import { apiFetch, SessionExpiredError, type ProjectInfo, type TaskItem } from "./types";

interface EditTaskDialogProps {
  task: TaskItem | null;
  project: ProjectInfo | null;
  onClose: () => void;
  onSaved: (message: string) => void;
  onSessionExpired: (msg: string) => void;
}

function EditTaskFormBody({
  task,
  project,
  onClose,
  onSaved,
  onSessionExpired,
}: {
  task: TaskItem;
  project: ProjectInfo | null;
  onClose: () => void;
  onSaved: (message: string) => void;
  onSessionExpired: (msg: string) => void;
}) {
  const [subject, setSubject] = useState(task.subject);
  const [statusId, setStatusId] = useState<number>(task.status);
  const [attrs, setAttrs] = useState<Record<string, string | number | boolean>>({});
  const [attrsVersion, setAttrsVersion] = useState<number | undefined>(undefined);
  const [loadingAttrs, setLoadingAttrs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ attributes_values: Record<string, string | number | boolean>; version: number }>(
      `/api/taiga/tasks/${task.id}/custom-attributes`
    )
      .then((res) => {
        if (cancelled) return;
        setAttrs(res.attributes_values || {});
        setAttrsVersion(res.version ?? 1);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof SessionExpiredError) {
          onSessionExpired(err.message);
        } else {
          setError(`Gagal memuat custom attributes: ${err.message}`);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAttrs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [task.id, onSessionExpired]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) {
      setError("Judul task tidak boleh kosong.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/taiga/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          version: task.version,
          subject: subject.trim(),
          status: statusId,
          attributes_values: attrsVersion !== undefined ? attrs : undefined,
          attributes_version: attrsVersion,
        }),
      });
      onSaved(`Task #${task.ref} berhasil diperbarui.`);
      onClose();
    } catch (err) {
      if (err instanceof SessionExpiredError) {
        onSessionExpired(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Gagal menyimpan perubahan.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogDescription className="tabular-nums">
        Task #{task.ref} (ID {task.id}, versi {task.version})
      </DialogDescription>

      {error ? (
        <div
          role="alert"
          className="mt-3 rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-2 text-sm text-[var(--err-ink)]"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSave} className="mt-4 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="edit-task-subject" className="block text-sm font-semibold">
            Judul Task
          </label>
          <Input
            id="edit-task-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="edit-task-status" className="block text-sm font-semibold">
            Status
          </label>
          <Select
            id="edit-task-status"
            value={String(statusId)}
            onChange={(e) => setStatusId(Number(e.target.value))}
          >
            {(project?.task_statuses || []).map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </Select>
        </div>

        {loadingAttrs ? (
          <p className="rounded-sm bg-[var(--surface-alt)] px-3 py-2 text-sm text-[var(--muted)]">
            Memuat custom attributes...
          </p>
        ) : (
          <CustomAttrFields
            defs={project?.task_custom_attributes || []}
            values={attrs}
            prefix="edit"
            onChange={(id, val) => setAttrs((prev) => ({ ...prev, [id]: val }))}
          />
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" disabled={saving || loadingAttrs}>
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </Button>
        </div>
      </form>
    </>
  );
}

export function EditTaskDialog({
  task,
  project,
  onClose,
  onSaved,
  onSessionExpired,
}: EditTaskDialogProps) {
  return (
    <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Edit Task</DialogTitle>
        {task ? (
          <EditTaskFormBody
            key={`${task.id}-${task.version}`}
            task={task}
            project={project}
            onClose={onClose}
            onSaved={onSaved}
            onSessionExpired={onSessionExpired}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

interface DeleteTaskDialogProps {
  task: TaskItem | null;
  onClose: () => void;
  onDeleted: (message: string) => void;
}

function DeleteTaskBody({
  task,
  onClose,
  onDeleted,
}: {
  task: TaskItem;
  onClose: () => void;
  onDeleted: (message: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/api/taiga/tasks/${task.id}`, { method: "DELETE" });
      onDeleted(`Task #${task.ref} berhasil dihapus.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus task.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <DialogDescription>
        Hapus permanen task #{task.ref} &quot;{task.subject}&quot;?
      </DialogDescription>

      {error ? (
        <div
          role="alert"
          className="mt-3 rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-2 text-sm text-[var(--err-ink)]"
        >
          {error}
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button type="button" onClick={onClose}>
          Batal
        </Button>
        <Button type="button" variant="danger" onClick={handleDelete} disabled={deleting}>
          {deleting ? "Menghapus..." : "Hapus Permanen"}
        </Button>
      </div>
    </>
  );
}

export function DeleteTaskDialog({ task, onClose, onDeleted }: DeleteTaskDialogProps) {
  return (
    <Dialog open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Hapus Task</DialogTitle>
        {task ? (
          <DeleteTaskBody
            key={task.id}
            task={task}
            onClose={onClose}
            onDeleted={onDeleted}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
