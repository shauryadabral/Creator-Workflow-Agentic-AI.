import { LuaSkill } from "lua-cli";
import { GenerateEmailTool } from "../tools/generate-email.tool";
import { SendEmailTool } from "../tools/send-email.tool";
import { SearchPipelineTool } from "../tools/search-pipeline.tool";

export const outreachSkill = new LuaSkill({
  name: "outreach-skill",
  description: "Generate and send personalized cold emails to creators.",
  context: `
This skill handles outbound outreach and follow-ups.

BRAND CONTEXT (already configured — never ask the user for this):
- Brand: Deel — helps companies hire and pay global teams compliantly.
- Sender: Deel Creator Partnerships
- Offer: paid short-form content + optional affiliate deal.
- Tone: practical, credible.
- Goal CTA: 15–25 min intro call.

Tool usage:
- search_pipeline: Find qualified creators to contact.
- generate_email: Draft a personalized email. It auto-loads brand context — do NOT ask the user for brand name or context.
- send_email: Send the email via configured provider and log it.

Rules:
- Never ask for brand name or brand context — the tools load them from environment automatically.
- Only email creators with a valid email address.
- Keep outreach concise and professional.
`,
  tools: [new SearchPipelineTool(), new GenerateEmailTool(), new SendEmailTool()]
});

