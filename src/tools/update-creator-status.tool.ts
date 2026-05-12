import { LuaTool, Data } from "lua-cli";
import { z } from "zod";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord, PipelineStage } from "../utils/types";

export class UpdateCreatorStatusTool implements LuaTool {
  name = "update_creator_status";
  description = "Move a creator to a new pipeline stage and persist timestamps/notes.";

  inputSchema = z.object({
    creatorId: z.string().min(1),
    stage: z.enum([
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
    ]),
    notes: z.string().optional()
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const entry = await Data.getEntry(COLLECTIONS.creators, input.creatorId);
    const creator = entry.data as CreatorRecord;
    const now = new Date().toISOString();

    const updated: CreatorRecord = {
      ...creator,
      stage: input.stage as PipelineStage,
      notes: input.notes ?? creator.notes,
      updatedAt: now
    };

    await Data.update(COLLECTIONS.creators, input.creatorId, updated);

    return { success: true, creatorId: input.creatorId, stage: updated.stage, updatedAt: now };
  }
}

