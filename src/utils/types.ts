export type Platform = "instagram" | "tiktok" | "youtube" | "linkedin";

export type PipelineStage =
  | "discovered"
  | "qualified"
  | "outreach_sent"
  | "follow_up_1"
  | "follow_up_2"
  | "replied_interested"
  | "replied_not_interested"
  | "replied_question"
  | "replied_negotiate"
  | "meeting_scheduled"
  | "meeting_completed"
  | "onboarded"
  | "offboarded"
  | "no_response";

export interface RawCreatorProfile {
  platform: Platform;
  handle: string;
  displayName?: string;
  profileUrl?: string;
  email?: string;
  niche?: string;
  followers?: number;
  monthlyReach?: number;
  avgViews?: number;
  avgLikes?: number;
  avgComments?: number;
  recentPosts?: Array<{
    url?: string;
    caption?: string;
    createdAt?: string;
    views?: number;
    likes?: number;
    comments?: number;
  }>;
  source?: {
    provider: string;
    query?: string;
  };
}

export interface CreatorRecord {
  creatorId: string;
  platform: Platform;
  handle: string;
  displayName?: string;
  profileUrl?: string;
  email?: string;
  niche?: string;
  followers: number;
  monthlyReach: number;
  qualification: {
    score: number;
    reasoning: string;
    relevance: {
      score: number;
      summary: string;
    };
  };
  stage: PipelineStage;
  createdAt: string;
  updatedAt: string;
  lastContactedAt?: string;
  nextFollowupAt?: string;
  notes?: string;
}

export type OutreachType = "initial" | "followup_1" | "followup_2" | "reply";

export type OutreachStatus = "queued" | "sent" | "failed";

export interface OutreachLogRecord {
  creatorId: string;
  type: OutreachType;
  to: string;
  from: {
    name?: string;
    email?: string;
  };
  subject: string;
  body: string;
  status: OutreachStatus;
  provider?: string;
  providerMessageId?: string;
  error?: string;
  sentAt?: string;
  createdAt: string;
}

export interface MeetingRecord {
  creatorId: string;
  creatorEmail: string;
  calendarId: string;
  eventId: string;
  start: string;
  end: string;
  meetLink?: string;
  status: "scheduled" | "completed" | "cancelled";
  createdAt: string;
  updatedAt: string;
}

export type ReplyClassification =
  | "interested"
  | "not_interested"
  | "question"
  | "negotiate"
  | "spam";

