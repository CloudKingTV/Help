"use client";

import { useState } from "react";
import type { Task } from "@/types/task";

const TYPE_LABELS: Record<string, string> = {
  deep_work: "Deep work",
  errand: "Errand",
  call: "Call",
  admin: "Admin",
  personal: "Personal",
};

function formatWindow(start: string | null, end: string | null): string {
  if (!start) return "Pending schedule";
  const s = new Date(start);
  const e = end ? new Date(end) : null;
  const day = s.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const st = s.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const et = e ? e.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : "";
  return et ? `${day}, ${st} – ${et}` : `${day}, ${st}`;
}

export function TaskCard({ task, onChange }: { task: Task; onChange: () => void }) {
  const [busy, setBusy] = useState(false);

  async function patch(update: Record<string, unknown>) {
    setBusy(true);
    try {
      await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(update),
      });
      onChange();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
      onChange();
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-xl border border-white/10 bg-panel p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{task.title ?? task.raw_text}</h3>
          <p className="text-xs text-white/50 mt-0.5">
            {task.task_type ? TYPE_LABELS[task.task_type] : "Unclassified"}
            {task.estimated_minutes ? ` · ${task.estimated_minutes} min` : ""}
            {task.urgency ? ` · ${task.urgency.replace("_", " ")}` : ""}
          </p>
        </div>
        <StatusBadge status={task.status} />
      </div>
      <div className="text-sm text-white/80">{formatWindow(task.scheduled_start, task.scheduled_end)}</div>
      {task.claude_rationale && (
        <p className="text-xs text-white/60 italic">“{task.claude_rationale}”</p>
      )}
      <div className="flex items-center gap-2 pt-1">
        {task.status === "scheduled" && (
          <button
            onClick={() => patch({ status: "done" })}
            disabled={busy}
            className="text-xs px-2 py-1 rounded bg-white/10 hover:bg-white/20"
          >
            Mark done
          </button>
        )}
        <button
          onClick={remove}
          disabled={busy}
          className="text-xs px-2 py-1 rounded bg-white/5 hover:bg-red-500/30"
        >
          Delete
        </button>
      </div>
    </article>
  );
}

function StatusBadge({ status }: { status: Task["status"] }) {
  const cls: Record<Task["status"], string> = {
    pending: "bg-yellow-500/20 text-yellow-200",
    scheduled: "bg-green-500/20 text-green-200",
    done: "bg-white/10 text-white/60",
    cancelled: "bg-white/5 text-white/40",
    failed: "bg-red-500/20 text-red-200",
  };
  return (
    <span className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded ${cls[status]}`}>
      {status}
    </span>
  );
}
