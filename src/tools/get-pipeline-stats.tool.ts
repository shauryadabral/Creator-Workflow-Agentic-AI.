import { LuaTool, Data } from "lua-cli";
import { z } from "zod";
import { COLLECTIONS, PIPELINE_STAGES } from "../utils/constants";
import type { CreatorRecord, PipelineStage } from "../utils/types";

export class GetPipelineStatsTool implements LuaTool {
  name = "get_pipeline_stats";
  description = "Aggregate pipeline counts and basic conversion metrics across stages.";

  inputSchema = z.object({
    limit: z.number().int().min(1).max(5000).default(1000)
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const result = await Data.get(COLLECTIONS.creators, {}, 1, input.limit);
    const creators = result.data.map((e: any) => e.data as CreatorRecord);

    const counts: Record<PipelineStage, number> = Object.fromEntries(
      PIPELINE_STAGES.map((s) => [s, 0])
    ) as any;

    for (const c of creators) {
      counts[c.stage] = (counts[c.stage] ?? 0) + 1;
    }

    const total = creators.length;
    const qualified = counts.qualified ?? 0;
    const outreached = counts.outreach_sent + counts.follow_up_1 + counts.follow_up_2;
    const replied =
      (counts.replied_interested ?? 0) +
      (counts.replied_question ?? 0) +
      (counts.replied_negotiate ?? 0) +
      (counts.replied_not_interested ?? 0);
    const meetings = (counts.meeting_scheduled ?? 0) + (counts.meeting_completed ?? 0);
    const onboarded = counts.onboarded ?? 0;

    return {
      totals: {
        totalCreators: total,
        qualified,
        outreached,
        replied,
        meetings,
        onboarded
      },
      countsByStage: counts,
      rates: {
        qualifyRate: rate(qualified, total),
        replyRate: rate(replied, Math.max(outreached, 1)),
        meetingRate: rate(meetings, Math.max(replied, 1)),
        onboardRate: rate(onboarded, Math.max(meetings, 1))
      }
    };
  }
}

function rate(n: number, d: number) {
  if (d <= 0) return 0;
  return Math.round((n / d) * 10_000) / 10_000;
}

