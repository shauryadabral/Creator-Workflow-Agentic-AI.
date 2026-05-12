import { LuaWebhook, Data, env } from "lua-cli";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord, PipelineStage } from "../utils/types";
import { ClassifyReplyTool } from "../tools/classify-reply.tool";
import { GenerateFollowupTool } from "../tools/generate-followup.tool";
import { SendEmailTool } from "../tools/send-email.tool";
import { UpdateCreatorStatusTool } from "../tools/update-creator-status.tool";
import { CheckAvailabilityTool } from "../tools/check-availability.tool";

export const emailReplyWebhook = new LuaWebhook({
  name: "email-reply-webhook",
  description: "Process inbound creator email replies and advance the pipeline.",
  execute: async (event) => {
    try {
      const fromEmail = String(event.body?.from ?? event.body?.fromEmail ?? "").trim();
      const subject = event.body?.subject ? String(event.body.subject) : undefined;
      const body = String(event.body?.text ?? event.body?.body ?? event.body?.html ?? "").trim();

      if (!fromEmail || !body) {
        return { success: false, error: "Missing fromEmail/body in webhook payload." };
      }

      const match = await Data.get(COLLECTIONS.creators, { email: fromEmail }, 1, 1);
      const creatorEntry = match.data?.[0];
      if (!creatorEntry) return { success: true, skipped: true, reason: "Creator not found." };

      const creator = creatorEntry.data as CreatorRecord;
      const brandName = env("CLIENT_BRAND_NAME") || "Deel";
      const brandContext = env("CLIENT_BRAND_CONTEXT") || "";
      if (!brandContext) return { success: false, error: "CLIENT_BRAND_CONTEXT not configured." };

      const classify = await new ClassifyReplyTool().execute({ subject, body });

      const slots =
        classify.classification === "interested"
          ? (
              await new CheckAvailabilityTool().execute({
                daysAhead: 5,
                timezone: "UTC",
                workdayStartHour: 9,
                workdayEndHour: 17,
                slotMinutes: 30
              })
            ).slots?.slice(0, 4)
          : undefined;

      const followup = await new GenerateFollowupTool().execute({
        classification: classify.classification,
        creator: {
          displayName: creator.displayName,
          handle: creator.handle,
          platform: creator.platform
        },
        brandName,
        brandContext,
        inboundEmail: { subject, body },
        availableSlots: slots
      });

      const updatedStage = followup.recommendedStage as PipelineStage;
      await new UpdateCreatorStatusTool().execute({
        creatorId: creator.creatorId,
        stage: updatedStage,
        notes: `Inbound reply classified as ${classify.classification} (confidence ${classify.confidence}).`
      });

      const send = await new SendEmailTool().execute({
        creatorId: creator.creatorId,
        to: fromEmail,
        subject: followup.subject,
        body: followup.body,
        type: "reply"
      });

      return { success: true, creatorId: creator.creatorId, classification: classify, followupSent: send };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : "Unknown webhook error" };
    }
  }
});

