export type TaskType = "deep_work" | "errand" | "call" | "admin" | "personal";
export type TaskUrgency = "today" | "this_week" | "this_weekend" | "whenever";
export type TaskStatus = "pending" | "scheduled" | "done" | "cancelled" | "failed";

export interface Task {
  id: string;
  user_id: string;
  raw_text: string;
  title: string | null;
  task_type: TaskType | null;
  estimated_minutes: number | null;
  priority: number | null;
  urgency: TaskUrgency | null;
  constraints_json: Record<string, unknown> | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  google_event_id: string | null;
  status: TaskStatus;
  claude_rationale: string | null;
  created_at: string;
  updated_at: string;
}
