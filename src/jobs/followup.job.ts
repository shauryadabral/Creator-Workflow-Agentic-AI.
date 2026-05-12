import { LuaJob, Data, env } from "lua-cli";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord } from "../utils/types";
import { GenerateEmailTool } from "../tools/generate-email.tool";
import { SendEmailTool } from "../tools/send-email.tool";

export const followupJob = new LuaJob({
  name: "followup-job",
  description: "Send follow-ups to non-responders and mark no_response.",
  schedule: { type: "cron", expression: "0 14 * * *" },
  execute: async () => {
    const brandName = env("CLIENT_BRAND_NAME") || "Deel";
    const brandContext = env("CLIENT_BRAND_CONTEXT") || "";
    if (!brandContext) return { success: false, error: "CLIENT_BRAND_CONTEXT not configured." };

    const f1Days = Number(env("FOLLOWUP_1_DAYS") || "3");
    const f2Days = Number(env("FOLLOWUP_2_DAYS") || "5");
    const maxFollowups = Number(env("MAX_FOLLOWUPS") || "2");

    const generate = new GenerateEmailTool();
    const send = new SendEmailTool();

    const actions: Array<{ creatorId: string; action: string; success: boolean; error?: string }> = [];

    const stagesToCheck = ["outreach_sent", "follow_up_1", "follow_up_2"] as const;
    for (const stage of stagesToCheck) {
      const page = await Data.get(COLLECTIONS.creators, { stage }, 1, 1000);
      const creators = page.data.map((e: any) => e.data as CreatorRecord).filter((c) => !!c.email);

      for (const c of creators) {
        const last = c.lastContactedAt ? new Date(c.lastContactedAt) : undefined;
        if (!last) continue;

        const daysSince = (Date.now() - last.getTime()) / 86_400_000;
        const shouldF1 = stage === "outreach_sent" && daysSince >= f1Days;
        const shouldF2 = stage === "follow_up_1" && daysSince >= f2Days;

        if (shouldF1 && maxFollowups >= 1) {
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
            },
            callToAction:
              "If you’re open, just reply with 2–3 times that work for a quick 15–25 min call."
          });

          const out = await send.execute({
            creatorId: c.creatorId,
            to: c.email!,
            subject: `Re: ${draft.subject}`,
            body: draft.body,
            type: "followup_1",
            nextStage: "follow_up_1"
          });

          actions.push({ creatorId: c.creatorId, action: "followup_1", success: !!(out as any)?.success, error: (out as any)?.error });
          await sleep(1000);
          continue;
        }

        if (shouldF2 && maxFollowups >= 2) {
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
            },
            callToAction:
              "Quick follow-up — if this isn’t a fit right now, no worries. If you are open, reply with your availability for a 15–25 min call."
          });

          const out = await send.execute({
            creatorId: c.creatorId,
            to: c.email!,
            subject: `Re: ${draft.subject}`,
            body: draft.body,
            type: "followup_2",
            nextStage: "follow_up_2"
          });

          actions.push({ creatorId: c.creatorId, action: "followup_2", success: !!(out as any)?.success, error: (out as any)?.error });
          await sleep(1000);
          continue;
        }

        if (stage === "follow_up_2" && daysSince >= Math.max(f2Days, 7)) {
          await Data.update(COLLECTIONS.creators, c.creatorId, {
            ...c,
            stage: "no_response",
            updatedAt: new Date().toISOString()
          } satisfies CreatorRecord);
          actions.push({ creatorId: c.creatorId, action: "mark_no_response", success: true });
        }
      }
    }

    return { success: true, actions, count: actions.length };
  }
});

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

