import { LuaSkill } from "lua-cli";
import { ClassifyReplyTool } from "../tools/classify-reply.tool";
import { GenerateFollowupTool } from "../tools/generate-followup.tool";
import { UpdateCreatorStatusTool } from "../tools/update-creator-status.tool";
import { SendEmailTool } from "../tools/send-email.tool";

export const replyHandlerSkill = new LuaSkill({
  name: "reply-handler-skill",
  description: "Classify inbound replies and generate/send appropriate responses.",
  context: `
This skill processes inbound creator replies.

Tool usage:
- classify_reply: Classify reply intent + extract signals.
- generate_followup: Draft a reply email and suggest next pipeline stage.
- update_creator_status: Persist stage transitions and notes.
- send_email: Optionally send the drafted reply (provider-based).

Guidelines:
- For interested replies: move to replied_interested then schedule a meeting.
- For not interested/spam: close politely and mark offboarded.
`,
  tools: [
    new ClassifyReplyTool(),
    new GenerateFollowupTool(),
    new UpdateCreatorStatusTool(),
    new SendEmailTool()
  ]
});

