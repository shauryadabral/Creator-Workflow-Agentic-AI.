import { LuaTool, AI, env } from "lua-cli";
import { z } from "zod";
import type { ReplyClassification, PipelineStage } from "../utils/types";

export class GenerateFollowupTool implements LuaTool {
  name = "generate_followup";
  description =
    "Generate an appropriate reply email based on an inbound creator reply classification.";

  inputSchema = z.object({
    classification: z.enum(["interested", "not_interested", "question", "negotiate", "spam"]),
    creator: z.object({
      displayName: z.string().optional(),
      handle: z.string(),
      platform: z.string().optional()
    }),
    inboundEmail: z.object({
      subject: z.string().optional(),
      body: z.string().min(1)
    }),
    availableSlots: z
      .array(z.string())
      .optional()
      .describe("Optional meeting time slots to propose (ISO strings).")
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const senderName = env("OUTREACH_SENDER_NAME") || "Creator Partnerships";
    const brandName = env("CLIENT_BRAND_NAME") || "Our Brand";
    const brandContext = env("CLIENT_BRAND_CONTEXT") || "";

    const text = await AI.generate(
      `You are a professional partnerships manager replying to creators.
Return ONLY strict JSON with shape:
{
  "subject": "string",
  "body": "plain text",
  "recommendedStage": "replied_interested|replied_not_interested|replied_question|replied_negotiate|offboarded"
}

Rules:
- Stay concise and polite.
- For interested: propose 2-4 concrete time options if availableSlots provided; otherwise ask for availability.
- For question: answer clearly, then re-offer a short call.
- For negotiate: acknowledge and ask for their rate card + deliverables; keep it moving toward a call.
- For not_interested: thank them and close; set recommendedStage=offboarded.
- For spam: short close; set recommendedStage=offboarded.
- Sign off as "${senderName}".`,
      [
        {
          type: "text",
          text: JSON.stringify(
            {
              classification: input.classification,
              creator: input.creator,
              brandName,
              brandContext,
              inbound: input.inboundEmail,
              availableSlots: input.availableSlots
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
    const recommendedStage = String(parsed?.recommendedStage ?? "") as PipelineStage;
    if (!subject || !body || !recommendedStage) {
      throw new Error("AI failed to generate a valid follow-up JSON response.");
    }

    return { subject, body, recommendedStage };
  }
}

function safeJson(text: string): any | undefined {
  try {
    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
    return JSON.parse(cleaned);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try { return JSON.parse(match[0]); } catch { return undefined; }
    }
    return undefined;
  }
}

