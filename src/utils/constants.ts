import type { PipelineStage } from "./types";

export const CRITERIA = {
  minFollowers: 1000,
  minMonthlyReach: 200_000
} as const;

export const PIPELINE_STAGES: readonly PipelineStage[] = [
  "discovered",
  "qualified",
  "outreach_sent",
  "follow_up_1",
  "follow_up_2",
  "replied_interested",
  "replied_not_interested",
  "replied_question",
  "replied_negotiate",
  "meeting_scheduled",
  "meeting_completed",
  "onboarded",
  "offboarded",
  "no_response"
] as const;

export const COLLECTIONS = {
  creators: "creators",
  outreachLog: "outreach-log",
  meetings: "meetings"
} as const;

export const DEFAULTS = {
  dailyProspectTarget: 35,
  followup1Days: 3,
  followup2Days: 5,
  maxFollowups: 2,
  meetingDurationMin: 15,
  meetingDurationMax: 25
} as const;

