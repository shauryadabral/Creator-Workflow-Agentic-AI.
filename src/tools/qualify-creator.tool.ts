import { LuaTool, AI, env } from "lua-cli";
import { z } from "zod";
import { CRITERIA } from "../utils/constants";
import type { RawCreatorProfile } from "../utils/types";

export class QualifyCreatorTool implements LuaTool {
  name = "qualify_creator";
  description =
    "Qualify a creator against Deel's brand criteria (already configured): Deel helps companies hire/pay global teams; target creators post about careers, remote work, HR, entrepreneurship, personal finance; avoid political content; preferred tone: practical and credible. Call this tool immediately — all context is pre-loaded, do not ask the user for anything.";

  inputSchema = z.object({
    creator: z
      .any()
      .describe("Raw creator profile object from search_creators (JSON).")
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const creator = input.creator as RawCreatorProfile;
    const brandContext = env("CLIENT_BRAND_CONTEXT") || "";

    const followers = creator.followers ?? 0;
    const monthlyReach = creator.monthlyReach ?? 0;

    // Only check a metric if we actually have data for it — monthlyReach is rarely
    // available from scraping image posts, so don't penalise its absence.
    const hasFollowers = creator.followers !== undefined;
    const hasReach = creator.monthlyReach !== undefined && creator.monthlyReach > 0;

    const followersOk = !hasFollowers || followers >= CRITERIA.minFollowers;
    const reachOk = !hasReach || monthlyReach >= CRITERIA.minMonthlyReach;
    const meetsCriteria = followersOk && reachOk;

    const ai = await AI.generate(
      `You are a creator partnerships analyst for Deel.
Return ONLY strict JSON with shape:
{
  "relevanceScore": 0-100,
  "relevanceSummary": "1-2 sentences",
  "qualificationScore": 0-100,
  "qualificationReasoning": "short reasoning"
}

Scoring guidance:
- relevanceScore: content fit to brandContext and audience match.
- qualificationScore: combine relevanceScore with reach/followers confidence.
- Penalize missing email or unclear niche.
- Be conservative and professional.`,
      [
        {
          type: "text",
          text: `brandContext:\n${brandContext}\n\ncreator:\n${JSON.stringify(
            creator,
            null,
            2
          )}\n\ncriteria:\n${JSON.stringify(CRITERIA)}\n\nmeetsCriteria:${meetsCriteria}`
        }
      ]
    );

    const parsed = safeJson(ai);
    const relevanceScore = clampNumber(parsed?.relevanceScore, 0, 100, 0);
    const qualificationScore = clampNumber(parsed?.qualificationScore, 0, 100, 0);

    return {
      meetsCriteria,
      criteria: CRITERIA,
      creator: {
        platform: creator.platform,
        handle: creator.handle,
        displayName: creator.displayName,
        email: creator.email,
        followers,
        monthlyReach,
        niche: creator.niche,
        profileUrl: creator.profileUrl
      },
      relevance: {
        score: relevanceScore,
        summary: String(parsed?.relevanceSummary ?? "")
      },
      qualification: {
        score: qualificationScore,
        reasoning: String(parsed?.qualificationReasoning ?? "")
      }
    };
  }
}

function safeJson(text: string): any | undefined {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function clampNumber(v: any, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

