"use client";

import { useCallback, useEffect, useState } from "react";
import type { Task } from "@/types/task";
import { TaskCard } from "./TaskCard";

export function TaskList({ initial }: { initial: Task[] }) {
  const [tasks, setTasks] = useState<Task[]>(initial);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/tasks", { cache: "no-store" });
    if (!res.ok) return;
    const { tasks: next } = (await res.json()) as { tasks: Task[] };
    setTasks(next);
  }, []);

  useEffect(() => {
    const id = setInterval(refresh, 30_000);
    return () => clearInterval(id);
  }, [refresh]);

  if (tasks.length === 0) {
    return (
      <p className="text-sm text-white/50 text-center pt-8">
        No tasks yet. Tap the mic above and speak one.
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      {tasks.map((t) => (
        <TaskCard key={t.id} task={t} onChange={refresh} />
      ))}
    </section>
  );
}
