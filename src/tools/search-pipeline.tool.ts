import { LuaTool, Data } from "lua-cli";
import { z } from "zod";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord, PipelineStage, Platform } from "../utils/types";

export class SearchPipelineTool implements LuaTool {
  name = "search_pipeline";
  description =
    "Search creators pipeline using semantic search and/or structured filters (stage/platform).";

  inputSchema = z.object({
    query: z.string().optional().describe("Semantic query (name, handle, niche, etc.)."),
    stage: z
      .enum([
        "discovered",
        "qualified",
        "outreach_sent",
        "follow_up_1",
        "follow_up_2",
        "replied_interested",
        "replied_not_interested",
        "replied_question",
        "replied_negotiate",
        "meeting_scheduled",
        "meeting_completed",
        "onboarded",
        "offboarded",
        "no_response"
      ])
      .optional(),
    platform: z.enum(["instagram", "tiktok", "youtube", "linkedin"]).optional(),
    limit: z.number().int().min(1).max(100).default(20),
    threshold: z.number().min(0).max(1).default(0.6)
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const stage = input.stage as PipelineStage | undefined;
    const platform = input.platform as Platform | undefined;

    if (input.query && input.query.trim().length > 0) {
      const results = await Data.search(
        COLLECTIONS.creators,
        input.query,
        input.limit,
        input.threshold
      );

      const filtered = results
        .map((r: any) => ({ id: r.id, score: r.score, data: r.data as CreatorRecord }))
        .filter((r) => (stage ? r.data.stage === stage : true))
        .filter((r) => (platform ? r.data.platform === platform : true));

      return { mode: "semantic", query: input.query, results: filtered };
    }

    const filter: Record<string, any> = {};
    if (stage) filter.stage = stage;
    if (platform) filter.platform = platform;

    const result = await Data.get(COLLECTIONS.creators, filter, 1, input.limit);
    return {
      mode: "structured",
      filter,
      results: result.data.map((e: any) => ({ id: e.id, data: e.data as CreatorRecord })),
      pagination: result.pagination
    };
  }
}

