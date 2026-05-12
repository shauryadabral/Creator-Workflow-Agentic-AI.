import { LuaSkill } from "lua-cli";
import { CheckAvailabilityTool } from "../tools/check-availability.tool";
import { ScheduleMeetingTool } from "../tools/schedule-meeting.tool";
import { SearchPipelineTool } from "../tools/search-pipeline.tool";

export const meetingSkill = new LuaSkill({
  name: "meeting-skill",
  description: "Check calendar availability and schedule creator meetings.",
  context: `
This skill schedules 15-25 minute intro calls via Google Calendar. Google Calendar is fully configured — call schedule_meeting directly.

Tool usage:
- search_pipeline: Lookup the creator's ID from the pipeline.
- check_availability: Get free slots on the calendar.
- schedule_meeting: Create the Google Calendar event and send invite. Use the user-supplied email if no email is found in pipeline.

Rules:
- You CAN schedule Google Calendar events directly — use the schedule_meeting tool immediately.
- Default duration: 20 minutes. Default timezone: Asia/Kolkata.
- If the creator has no email in the pipeline, ask the user for their email once, then call schedule_meeting.
- Do not say you cannot access Google Calendar — you can.
`,
  tools: [new SearchPipelineTool(), new CheckAvailabilityTool(), new ScheduleMeetingTool()]
});

