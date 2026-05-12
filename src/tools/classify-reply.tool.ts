import { LuaTool, AI } from "lua-cli";
import { z } from "zod";
import type { ReplyClassification } from "../utils/types";

export class ClassifyReplyTool implements LuaTool {
  name = "classify_reply";
  description =
    "Classify an inbound creator reply into intent categories and extract structured intent.";

  inputSchema = z.object({
    subject: z.string().optional(),
    body: z.string().min(1),
    threadContext: z.string().optional().describe("Optional previous email thread context.")
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const text = await AI.generate(
      `You are an email reply classifier for creator outreach.
Return ONLY strict JSON with shape:
{
  "classification": "interested|not_interested|question|negotiate|spam",
  "confidence": 0-1,
  "summary": "short 1 sentence",
  "requestedNextStep": "meeting|more_info|negotiate|close|unknown",
  "keyQuestions": ["..."],
  "proposedTimes": ["ISO8601 or natural language snippets if present"],
  "tone": "friendly|neutral|hostile|unknown"
}`,
      [
        {
          type: "text",
          text: JSON.stringify(
            {
              subject: input.subject,
              threadContext: input.threadContext,
              body: input.body
            },
            null,
            2
          )
        }
      ]
    );

    const parsed = safeJson(text);
    const classification = String(parsed?.classification ?? "question") as ReplyClassification;
    const confidence = clampNumber(parsed?.confidence, 0, 1, 0);

    return {
      classification,
      confidence,
      summary: String(parsed?.summary ?? ""),
      requestedNextStep: String(parsed?.requestedNextStep ?? "unknown"),
      keyQuestions: Array.isArray(parsed?.keyQuestions) ? parsed.keyQuestions : [],
      proposedTimes: Array.isArray(parsed?.proposedTimes) ? parsed.proposedTimes : [],
      tone: String(parsed?.tone ?? "unknown")
    };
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

function clampNumber(v: any, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

