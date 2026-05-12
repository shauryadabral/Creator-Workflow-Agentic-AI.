import { LuaTool, Data, env } from "lua-cli";
import { z } from "zod";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord, OutreachLogRecord, OutreachType, PipelineStage } from "../utils/types";

export class SendEmailTool implements LuaTool {
  name = "send_email";
  description =
    "Send an outreach email via configured provider and log it to outreach-log; updates creator pipeline stage.";

  inputSchema = z.object({
    creatorId: z.string().min(1),
    to: z.string().email(),
    subject: z.string().min(1),
    body: z.string().min(1),
    type: z.enum(["initial", "followup_1", "followup_2", "reply"]).default("initial"),
    nextStage: z
      .enum(["outreach_sent", "follow_up_1", "follow_up_2"])
      .optional()
      .describe("If provided, moves creator to this stage after send.")
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const provider = (env("OUTREACH_PROVIDER") || "sendgrid").toLowerCase();
    const fromName = env("OUTREACH_SENDER_NAME") || undefined;
    const fromEmail = env("OUTREACH_SENDER_EMAIL") || undefined;
    if (!fromEmail) {
      throw new Error("OUTREACH_SENDER_EMAIL must be configured.");
    }

    const createdAt = new Date().toISOString();
    const logData: OutreachLogRecord = {
      creatorId: input.creatorId,
      type: input.type as OutreachType,
      to: input.to,
      from: { name: fromName, email: fromEmail },
      subject: input.subject,
      body: input.body,
      status: "queued",
      provider,
      createdAt
    };

    const searchText = `${input.to} ${input.subject} ${input.creatorId} ${input.type}`;
    const logEntry = await Data.create(COLLECTIONS.outreachLog, logData, searchText);

    try {
      const sendResult =
        provider === "sendgrid"
          ? await sendWithSendGrid(fromEmail, fromName, input.to, input.subject, input.body)
          : await sendWithSendGrid(fromEmail, fromName, input.to, input.subject, input.body);

      const sentAt = new Date().toISOString();
      await Data.update(COLLECTIONS.outreachLog, logEntry.id, {
        ...logData,
        status: "sent",
        providerMessageId: sendResult.messageId,
        sentAt
      } satisfies OutreachLogRecord);

      if (input.nextStage) {
        await moveCreatorStage(input.creatorId, input.nextStage as PipelineStage, sentAt);
      } else if (input.type === "initial") {
        await moveCreatorStage(input.creatorId, "outreach_sent", sentAt);
      }

      return {
        success: true,
        provider,
        logId: logEntry.id,
        messageId: sendResult.messageId,
        sentAt
      };
    } catch (err) {
      const error = err instanceof Error ? err.message : "Unknown send error";
      await Data.update(COLLECTIONS.outreachLog, logEntry.id, {
        ...logData,
        status: "failed",
        error
      } satisfies OutreachLogRecord);
      return { success: false, provider, logId: logEntry.id, error };
    }
  }
}

async function sendWithSendGrid(
  fromEmail: string,
  fromName: string | undefined,
  to: string,
  subject: string,
  body: string
): Promise<{ messageId?: string }> {
  const apiKey = env("SENDGRID_API_KEY");
  if (!apiKey) throw new Error("SENDGRID_API_KEY must be configured for outbound email.");

  const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: { email: fromEmail, name: fromName },
      subject,
      content: [{ type: "text/plain", value: body }]
    })
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`SendGrid error (${res.status}): ${res.statusText}${text ? ` - ${text}` : ""}`);
  }

  const messageId = res.headers.get("x-message-id") || undefined;
  return { messageId };
}

async function moveCreatorStage(creatorId: string, stage: PipelineStage, at: string) {
  const entry = await Data.getEntry(COLLECTIONS.creators, creatorId);
  const current = entry.data as CreatorRecord;
  await Data.update(COLLECTIONS.creators, creatorId, {
    ...current,
    stage,
    updatedAt: at,
    lastContactedAt: at
  } satisfies CreatorRecord);
}

