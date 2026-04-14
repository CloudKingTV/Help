import { z } from "zod";
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { getFreeBusy } from "@/lib/google/calendar";

/**
 * Schema for the final scheduling decision that Claude must submit.
 * Kept in sync with lib/claude/agent.ts validation.
 */
export const scheduleSubmissionSchema = z.object({
  title: z.string().min(1).max(200),
  task_type: z.enum(["deep_work", "errand", "call", "admin", "personal"]),
  estimated_minutes: z.number().int().min(5).max(480),
  urgency: z.enum(["today", "this_week", "this_weekend", "whenever"]),
  scheduled_start: z.string().datetime({ offset: true }),
  scheduled_end: z.string().datetime({ offset: true }),
  rationale: z.string().min(1).max(400),
});
export type ScheduleSubmission = z.infer<typeof scheduleSubmissionSchema>;

export type ToolContext = {
  userId: string;
  timezone: string;
  onSubmit: (payload: ScheduleSubmission) => void;
};

/**
 * Creates an in-process MCP server exposing the scheduling tools to Claude.
 * The `submit_schedule` tool stores the agent's final output via `ctx.onSubmit`.
 */
export function buildSchedulerMcpServer(ctx: ToolContext) {
  return createSdkMcpServer({
    name: "scheduler",
    version: "1.0.0",
    tools: [
      tool(
        "get_current_time",
        "Returns the current time and the user's IANA timezone.",
        {},
        async () => ({
          content: [
            {
              type: "text",
              text: JSON.stringify({
                now_iso: new Date().toISOString(),
                timezone: ctx.timezone,
              }),
            },
          ],
        }),
      ),

      tool(
        "get_free_busy",
        "Returns the user's busy intervals between the given ISO timestamps.",
        {
          start_iso: z.string().datetime({ offset: true }),
          end_iso: z.string().datetime({ offset: true }),
        },
        async ({ start_iso, end_iso }) => {
          const intervals = await getFreeBusy(ctx.userId, start_iso, end_iso);
          return {
            content: [
              { type: "text", text: JSON.stringify({ busy: intervals }) },
            ],
          };
        },
      ),

      tool(
        "submit_schedule",
        "Submit the final scheduling decision for this task. Call this exactly once.",
        scheduleSubmissionSchema.shape,
        async (args) => {
          const parsed = scheduleSubmissionSchema.parse(args);
          ctx.onSubmit(parsed);
          return {
            content: [
              { type: "text", text: "Scheduled. You may now end the turn." },
            ],
          };
        },
      ),
    ],
  });
}
