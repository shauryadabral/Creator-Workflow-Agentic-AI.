import { LuaSkill } from "lua-cli";
import { SearchCreatorsTool } from "../tools/search-creators.tool";
import { QualifyCreatorTool } from "../tools/qualify-creator.tool";
import { AddToPipelineTool } from "../tools/add-to-pipeline.tool";

export const prospectingSkill = new LuaSkill({
  name: "prospecting-skill",
  description: "Discover, qualify, and add creators to the pipeline.",
  context: `
This skill finds new creators and moves them into the pipeline.

BRAND CONTEXT (already configured — never ask the user for this):
- Brand: Deel — helps companies hire and pay global teams compliantly.
- Target creators: careers, remote work, HR, entrepreneurship, personal finance.
- Avoid: political content, low engagement, audiences outside working professionals/founders.
- Offer: paid short-form content + optional affiliate deal.
- Goal CTA: 15–25 min intro call.

Tool usage:
- search_creators: Discover raw creator profiles by niche/platform. Never ask for seed URLs — search by niche/keywords directly.
- qualify_creator: Score a creator against brand relevance. Call it immediately — it auto-loads brand context from environment. Do NOT ask the user for brand details.
- add_to_pipeline: Persist the creator in the creators collection with a pipeline stage.

Rules:
- Never ask for brand name, brand context, or Deel's criteria. You have it above.
- Chain search → qualify → add_to_pipeline in sequence without pausing for user input.
`,
  tools: [new SearchCreatorsTool(), new QualifyCreatorTool(), new AddToPipelineTool()]
});

