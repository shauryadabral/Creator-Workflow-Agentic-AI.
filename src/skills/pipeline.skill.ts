import { LuaSkill } from "lua-cli";
import { GetPipelineStatsTool } from "../tools/get-pipeline-stats.tool";
import { UpdateCreatorStatusTool } from "../tools/update-creator-status.tool";
import { ExportToExcelTool } from "../tools/export-to-excel.tool";
import { SearchPipelineTool } from "../tools/search-pipeline.tool";

export const pipelineSkill = new LuaSkill({
  name: "pipeline-skill",
  description: "Track pipeline stages, report stats, and export/search pipeline data.",
  context: `
This skill manages the pipeline state and reporting.

Tool usage:
- get_pipeline_stats: Aggregate counts + rates across all stages.
- update_creator_status: Move a creator to a different pipeline stage.
- export_to_excel: Export ALL pipeline creators to CSV. Call this immediately when user asks to export. Returns CSV data with filename.
- search_pipeline: Find creators by name, handle, niche, or stage.

Rules:
- When user says "export to excel", "export pipeline", or "download CSV" — call export_to_excel immediately. You have this tool.
- When user says "pipeline stats" — call get_pipeline_stats immediately.
`,
  tools: [
    new GetPipelineStatsTool(),
    new UpdateCreatorStatusTool(),
    new ExportToExcelTool(),
    new SearchPipelineTool()
  ]
});

