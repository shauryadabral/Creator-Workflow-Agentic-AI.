import { LuaJob, AI, User, env } from "lua-cli";
import { GetPipelineStatsTool } from "../tools/get-pipeline-stats.tool";

export const weeklyReport = new LuaJob({
  name: "weekly-report",
  description: "Weekly pipeline stats summary (sent to an admin user).",
  schedule: { type: "cron", expression: "0 9 * * 1" },
  execute: async () => {
    const userId = env("PIPELINE_REPORT_USER_ID");
    if (!userId) return { success: false, error: "PIPELINE_REPORT_USER_ID not configured." };

    const stats = await new GetPipelineStatsTool().execute({ limit: 5000 });
    const summary = await AI.generate(
      `You are an operations analyst.
Write a concise weekly pipeline report in plain text.
Include: totals by stage, key rates, and 3 actionable recommendations.
Do not include markdown.`,
      [{ type: "text", text: JSON.stringify(stats, null, 2) }]
    );

    const user = await User.get(userId);
    if (!user) return { success: false, error: `User not found: ${userId}` };
    await user.send([{ type: "text", text: summary }]);

    return { success: true, sentTo: userId };
  }
});

