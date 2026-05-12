import { LuaTool, AI, env } from "lua-cli";
import { z } from "zod";

export class GenerateEmailTool implements LuaTool {
  name = "generate_email";
  description = "Generate a personalized cold outreach email (subject + body) for a creator. Brand name and context are automatically loaded from environment — do NOT ask the user for them.";

  inputSchema = z.object({
    creator: z
      .object({
        displayName: z.string().optional(),
        handle: z.string(),
        platform: z.string(),
        niche: z.string().optional(),
        followers: z.number().optional(),
        monthlyReach: z.number().optional()
      })
      .describe("Creator data used for personalization."),
    callToAction: z
      .string()
      .optional()
      .describe("Optional CTA text. If omitted, ask to reply to schedule a call.")
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const senderName = env("OUTREACH_SENDER_NAME") || "Creator Partnerships";
    const brandName = env("CLIENT_BRAND_NAME") || "Our Brand";
    const brandContext = env("CLIENT_BRAND_CONTEXT") || "";

    const text = await AI.generate(
      `You write high-converting, professional B2B creator outreach emails.
Return ONLY strict JSON with shape:
{
  "subject": "string (<= 70 chars)",
  "body": "string (plain text, short paragraphs, no markdown)"
}

Rules:
- Keep it concise (<= 140 words).
- No hype. No spammy phrases.
- Mention why the creator is a fit based on niche/platform and public metrics.
- Offer a 15-25 minute call.
- Include a clear single CTA.
- Sign off as "${senderName}".`,
      [
        {
          type: "text",
          text: JSON.stringify(
            {
              brandName,
              brandContext,
              creator: input.creator,
              callToAction:
                input.callToAction ??
                "If you're open to it, reply with a couple times that work for a 15–25 min call this week."
            },
            null,
            2
          )
        }
      ]
    );

    const parsed = safeJson(text);
    const subject = String(parsed?.subject ?? "").trim();
    const body = String(parsed?.body ?? "").trim();
    if (!subject || !body) {
      throw new Error("AI failed to generate a valid subject/body JSON response.");
    }

    return { subject, body };
  }
}

function safeJson(text: string): any | undefined {
  try {
    // Strip markdown code fences if present
    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
    return JSON.parse(cleaned);
  } catch {
    // Try to extract first JSON object from the text
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch { return undefined; }
    }
    return undefined;
  }
}

