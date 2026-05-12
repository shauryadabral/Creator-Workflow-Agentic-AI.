import { LuaJob, Data, env } from "lua-cli";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord } from "../utils/types";
import { GenerateEmailTool } from "../tools/generate-email.tool";
import { SendEmailTool } from "../tools/send-email.tool";

export const dailyOutreach = new LuaJob({
  name: "daily-outreach",
  description: "Send outreach emails to qualified creators daily.",
  schedule: { type: "cron", expression: "0 10 * * *" },
  execute: async () => {
    const brandName = env("CLIENT_BRAND_NAME") || "Deel";
    const brandContext = env("CLIENT_BRAND_CONTEXT") || "";
    if (!brandContext) return { success: false, error: "CLIENT_BRAND_CONTEXT not configured." };

    const limit = 200;
    const result = await Data.get(COLLECTIONS.creators, { stage: "qualified" }, 1, limit);
    const creators = result.data
      .map((e: any) => e.data as CreatorRecord)
      .filter((c) => !!c.email);

    const generate = new GenerateEmailTool();
    const send = new SendEmailTool();

    let attempted = 0;
    let sent = 0;
    const failures: Array<{ creatorId: string; error: string }> = [];

    for (const c of creators) {
      attempted++;
      try {
        const draft = await generate.execute({
          brandName,
          brandContext,
          creator: {
            displayName: c.displayName,
            handle: c.handle,
            platform: c.platform,
            niche: c.niche,
            followers: c.followers,
            monthlyReach: c.monthlyReach
          }
        });

        const out = await send.execute({
          creatorId: c.creatorId,
          to: c.email!,
          subject: draft.subject,
          body: draft.body,
          type: "initial",
          nextStage: "outreach_sent"
        });

        if (out?.success) sent++;
        else failures.push({ creatorId: c.creatorId, error: String((out as any)?.error ?? "send failed") });
      } catch (e) {
        failures.push({ creatorId: c.creatorId, error: e instanceof Error ? e.message : "unknown error" });
      }

      await sleep(1000);
    }

    return { success: failures.length === 0, attempted, sent, failures };
  }
});

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

