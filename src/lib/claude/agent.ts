import { query } from "@anthropic-ai/claude-agent-sdk";
import { SCHEDULER_SYSTEM_PROMPT } from "./systemPrompt";
import {
  buildSchedulerMcpServer,
  scheduleSubmissionSchema,
  type ScheduleSubmission,
} from "./tools";

export type ScheduleContext = {
  userId: string;
  timezone: string;
  rawText: string;
  preferences: Record<string, unknown>;
  nowIso: string;
};

export type ScheduleAgentResult = {
  submission: ScheduleSubmission;
  durationMs: number;
};

/**
 * Runs the Claude Agent SDK with the scheduler system prompt and tools.
 *
 * Auth: relies on `CLAUDE_CODE_OAUTH_TOKEN` (Max-plan OAuth token) being
 * present in the process env — the SDK picks it up automatically.
 */
export async function runSchedulerAgent(
  ctx: ScheduleContext,
): Promise<ScheduleAgentResult> {
  if (!process.env.CLAUDE_CODE_OAUTH_TOKEN) {
    throw new Error(
      "CLAUDE_CODE_OAUTH_TOKEN is not set. Generate one with `claude setup-token`.",
    );
  }

  let captured: ScheduleSubmission | null = null;
  const mcp = buildSchedulerMcpServer({
    userId: ctx.userId,
    timezone: ctx.timezone,
    onSubmit: (payload) => {
      captured = payload;
    },
  });

  const started = Date.now();
  const userMessage = [
    `Task (spoken): "${ctx.rawText}"`,
    "",
    "Context:",
    "```json",
    JSON.stringify(
      {
        now_iso: ctx.nowIso,
        timezone: ctx.timezone,
        preferences: ctx.preferences,
      },
      null,
      2,
    ),
    "```",
    "",
    "Schedule this task. Call submit_schedule exactly once when done.",
  ].join("\n");

  const iterator = query({
    prompt: userMessage,
    options: {
      systemPrompt: SCHEDULER_SYSTEM_PROMPT,
      mcpServers: { scheduler: mcp },
      allowedTools: [
        "mcp__scheduler__get_current_time",
        "mcp__scheduler__get_free_busy",
        "mcp__scheduler__submit_schedule",
      ],
      maxTurns: 6,
      permissionMode: "bypassPermissions",
    },
  });

  // Drain the stream. We stop early once submit_schedule has been called.
  for await (const _message of iterator) {
    if (captured) break;
  }

  if (!captured) {
    throw new Error("Claude finished without calling submit_schedule");
  }

  // Re-validate defensively (also guards against any shape drift).
  const final = scheduleSubmissionSchema.parse(captured);

  return { submission: final, durationMs: Date.now() - started };
}
