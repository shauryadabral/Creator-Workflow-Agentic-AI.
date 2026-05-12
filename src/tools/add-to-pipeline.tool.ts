import { LuaTool, Data } from "lua-cli";
import { z } from "zod";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord, PipelineStage, Platform } from "../utils/types";

export class AddToPipelineTool implements LuaTool {
  name = "add_to_pipeline";
  description =
    "Create or upsert a creator entry in the pipeline (creators collection) at a given stage.";

  inputSchema = z.object({
    platform: z.enum(["instagram", "tiktok", "youtube", "linkedin"]),
    handle: z.string().min(1),
    displayName: z.string().optional(),
    profileUrl: z.string().url().optional(),
    email: z.string().email().optional(),
    niche: z.string().optional(),
    followers: z.number().int().min(0),
    monthlyReach: z.number().int().min(0),
    qualification: z.object({
      score: z.number().min(0).max(100),
      reasoning: z.string().default(""),
      relevance: z.object({
        score: z.number().min(0).max(100),
        summary: z.string().default("")
      })
    }),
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
      .default("discovered")
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const now = new Date().toISOString();
    const stage = input.stage as PipelineStage;

    const data: Omit<CreatorRecord, "creatorId"> = {
      platform: input.platform as Platform,
      handle: input.handle,
      displayName: input.displayName,
      profileUrl: input.profileUrl,
      email: input.email,
      niche: input.niche,
      followers: input.followers,
      monthlyReach: input.monthlyReach,
      qualification: input.qualification,
      stage,
      createdAt: now,
      updatedAt: now
    };

    const searchText = [
      input.displayName,
      input.handle,
      input.platform,
      input.niche,
      input.email,
      `followers:${input.followers}`,
      `reach:${input.monthlyReach}`,
      `stage:${stage}`
    ]
      .filter(Boolean)
      .join(" ");

    const entry = await Data.create(COLLECTIONS.creators, data, searchText);

    await Data.update(COLLECTIONS.creators, entry.id, {
      ...data,
      creatorId: entry.id
    } satisfies CreatorRecord);

    return {
      creatorId: entry.id,
      stage,
      createdAt: now
    };
  }
}

