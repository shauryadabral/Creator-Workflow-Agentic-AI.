import { LuaJob, env } from "lua-cli";
import { SearchCreatorsTool } from "../tools/search-creators.tool";
import { QualifyCreatorTool } from "../tools/qualify-creator.tool";
import { AddToPipelineTool } from "../tools/add-to-pipeline.tool";

export const dailyProspecting = new LuaJob({
  name: "daily-prospecting",
  description: "Batch discover and qualify new creators daily.",
  schedule: { type: "cron", expression: "0 8 * * *" },
  execute: async () => {
    const brandName = env("CLIENT_BRAND_NAME") || "Deel";
    const brandContext = env("CLIENT_BRAND_CONTEXT") || "";
    if (!brandContext) {
      return { success: false, error: "CLIENT_BRAND_CONTEXT not configured." };
    }

    const platforms = (env("PROSPECT_PLATFORMS") || "instagram,tiktok,youtube")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const niches = (env("PROSPECT_NICHES") || "fitness")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const target = Number(env("DAILY_PROSPECT_TARGET") || "35");
    const perBatch = Math.max(5, Math.min(50, Math.ceil(target / Math.max(niches.length, 1))));

    const searchTool = new SearchCreatorsTool();
    const qualifyTool = new QualifyCreatorTool();
    const addTool = new AddToPipelineTool();
    let discovered = 0;
    let added = 0;
    let qualified = 0;
    const errors: string[] = [];

    for (const platform of platforms) {
      for (const niche of niches) {
        if (discovered >= target) break;
        try {
          const seedProfileUrls =
            platform === "instagram"
              ? getSeedUrlsForInstagramNiche(niche).slice(0, perBatch)
              : undefined;

          const search = await searchTool.execute({
            platform: platform as any,
            niche,
            limit: perBatch,
            seedProfileUrls
          });

          for (const creator of search.creators ?? []) {
            if (discovered >= target) break;
            discovered++;

            const q = await qualifyTool.execute({ creator, brandContext });
            if (!q.meetsCriteria) continue;

            const stage = q.qualification.score >= 60 ? "qualified" : "discovered";
            const res = await addTool.execute({
              platform: q.creator.platform,
              handle: q.creator.handle,
              displayName: q.creator.displayName,
              profileUrl: q.creator.profileUrl,
              email: q.creator.email,
              niche: q.creator.niche,
              followers: q.creator.followers,
              monthlyReach: q.creator.monthlyReach,
              qualification: {
                score: q.qualification.score,
                reasoning: q.qualification.reasoning,
                relevance: q.relevance
              },
              stage
            });

            added++;
            if (stage === "qualified") qualified++;

            if (!res?.creatorId) break;
          }
        } catch (e) {
          errors.push(e instanceof Error ? e.message : "Unknown error");
        }
      }
    }

    return {
      success: errors.length === 0,
      brandName,
      target,
      discovered,
      added,
      qualified,
      errors
    };
  }
});

function getSeedUrlsForInstagramNiche(niche: string): string[] {
  const global = env("PROSPECT_INSTAGRAM_SEED_URLS") || "";
  const slug = niche
    .toLowerCase()
    .replaceAll("&", "and")
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replaceAll(/^_+|_+$/g, "");
  const perNiche = env(`PROSPECT_INSTAGRAM_SEED_URLS_${slug.toUpperCase()}`) || "";

  const merged = [perNiche, global]
    .join(",")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return Array.from(new Set(merged));
}

