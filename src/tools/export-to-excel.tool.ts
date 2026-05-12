import { LuaTool, Data, CDN } from "lua-cli";
import { z } from "zod";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord } from "../utils/types";

export class ExportToExcelTool implements LuaTool {
  name = "export_to_excel";
  description = "Export creators pipeline data as CSV (Excel-compatible).";

  inputSchema = z.object({
    limit: z.number().int().min(1).max(5000).default(2000)
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const result = await Data.get(COLLECTIONS.creators, {}, 1, input.limit);
    const creators = result.data.map((e: any) => e.data as CreatorRecord);

    const headers = [
      "creatorId",
      "platform",
      "handle",
      "displayName",
      "email",
      "niche",
      "followers",
      "monthlyReach",
      "stage",
      "qualificationScore",
      "relevanceScore",
      "createdAt",
      "updatedAt",
      "lastContactedAt",
      "nextFollowupAt"
    ];

    const rows = creators.map((c) => [
      c.creatorId,
      c.platform,
      c.handle,
      c.displayName ?? "",
      c.email ?? "",
      c.niche ?? "",
      String(c.followers ?? ""),
      String(c.monthlyReach ?? ""),
      c.stage,
      String(c.qualification?.score ?? ""),
      String(c.qualification?.relevance?.score ?? ""),
      c.createdAt,
      c.updatedAt,
      c.lastContactedAt ?? "",
      c.nextFollowupAt ?? ""
    ]);

    const csv = [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
    const filename = `creatorflow-pipeline-${new Date().toISOString().slice(0, 10)}.csv`;

    const file = new File([csv], filename, { type: "text/csv" });
    const fileId = await CDN.upload(file);
    const downloadUrl = `https://cdn.heylua.ai/${fileId}`;

    return { filename, count: creators.length, downloadUrl };
  }
}

function csvCell(v: string) {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

